from collections import defaultdict
from datetime import date, datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.alert_rule import AlertRule
from app.models.attendance import (
    Attendance,
    AttendanceSession,
    StudentAttendance,
    Subject,
)
from app.models.student import Student
from app.models.user import User
from app.schemas.attendance import (
    AttendanceOptionsResponse,
    AttendanceSessionDetailResponse,
    AttendanceSessionResponse,
    AttendanceSessionUpdate,
    BulkAttendanceCreate,
    BulkAttendanceResponse,
    StudentAttendanceRecordResponse,
    StudentSessionHistoryItem,
)
from app.services.alert_service import get_or_create_active_rule
from app.services.attendance_service import (
    calculate_attendance_percentage,
    compute_student_attendance_metrics,
)
from app.services.rule_engine import evaluate_student_alerts


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def get_attendance_options(db: Session) -> AttendanceOptionsResponse:
    """Build department, semester, section, and subject dropdown options from DB."""
    student_classes = (
        db.query(Student.department, Student.semester, Student.section)
        .distinct()
        .all()
    )
    subject_rows = db.query(Subject.department, Subject.name).distinct().all()
    attendance_subjects = (
        db.query(Student.department, Attendance.subject)
        .join(Attendance, Attendance.student_id == Student.id)
        .distinct()
        .all()
    )
    session_subjects = (
        db.query(AttendanceSession.department, AttendanceSession.subject)
        .distinct()
        .all()
    )

    departments_set: set[str] = set()
    semesters_set: set[int] = set()
    sections_set: set[str] = set()
    subjects_set: set[str] = set()

    semesters_by_dept: dict[str, set[int]] = defaultdict(set)
    sections_by_class: dict[str, set[str]] = defaultdict(set)
    subjects_by_dept: dict[str, set[str]] = defaultdict(set)

    for dept, sem, sec in student_classes:
        clean_dept = dept.strip()
        clean_sec = sec.strip().upper()
        departments_set.add(clean_dept)
        semesters_set.add(int(sem))
        sections_set.add(clean_sec)
        semesters_by_dept[clean_dept].add(int(sem))
        sections_by_class[f"{clean_dept}|{int(sem)}"].add(clean_sec)

    for dept, subj_name in [*subject_rows, *attendance_subjects, *session_subjects]:
        clean_dept = dept.strip()
        clean_subj = subj_name.strip()
        if clean_dept and clean_subj:
            departments_set.add(clean_dept)
            subjects_set.add(clean_subj)
            subjects_by_dept[clean_dept].add(clean_subj)

    return AttendanceOptionsResponse(
        departments=sorted(departments_set),
        semesters=sorted(semesters_set),
        sections=sorted(sections_set),
        subjects=sorted(subjects_set),
        subjects_by_department={
            dept: sorted(vals) for dept, vals in sorted(subjects_by_dept.items())
        },
        semesters_by_department={
            dept: sorted(vals) for dept, vals in sorted(semesters_by_dept.items())
        },
        sections_by_class={
            key: sorted(vals) for key, vals in sorted(sections_by_class.items())
        },
    )


def _find_subject_attendance_row(
    db: Session,
    student_id: int,
    subject: str,
) -> Attendance | None:
    return (
        db.query(Attendance)
        .filter(
            Attendance.student_id == student_id,
            func.lower(Attendance.subject) == subject.strip().lower(),
        )
        .order_by(Attendance.id.desc())
        .first()
    )


def _ensure_subject_catalog_entry(db: Session, department: str, subject: str) -> None:
    exists = (
        db.query(Subject.id)
        .filter(
            func.lower(Subject.department) == department.strip().lower(),
            func.lower(Subject.name) == subject.strip().lower(),
        )
        .first()
    )
    if exists is None:
        db.add(Subject(department=department.strip(), name=subject.strip()))


def _serialize_session(session_obj: AttendanceSession) -> AttendanceSessionResponse:
    records = session_obj.records or []
    total_students = len(records)
    present_count = sum(1 for r in records if r.status == "PRESENT")
    absent_count = total_students - present_count
    faculty_name = session_obj.faculty.full_name if session_obj.faculty else "Faculty"
    return AttendanceSessionResponse(
        id=session_obj.id,
        department=session_obj.department,
        semester=session_obj.semester,
        section=session_obj.section,
        subject=session_obj.subject,
        attendance_date=session_obj.attendance_date,
        faculty_id=session_obj.faculty_id,
        faculty_name=faculty_name,
        total_students=total_students,
        present_count=present_count,
        absent_count=absent_count,
        attendance_rate=calculate_attendance_percentage(present_count, total_students),
        created_at=session_obj.created_at,
        updated_at=session_obj.updated_at,
    )


def _serialize_session_record(
    record: StudentAttendance,
    rule: AlertRule,
) -> StudentAttendanceRecordResponse:
    student = record.student
    metrics = compute_student_attendance_metrics(student, rule)
    return StudentAttendanceRecordResponse(
        id=record.id,
        session_id=record.session_id,
        student_id=record.student_id,
        student_name=student.name,
        student_usn=student.usn,
        department=student.department,
        semester=student.semester,
        section=student.section,
        status=record.status,  # type: ignore[arg-type]
        classes_attended=metrics["classes_attended"],
        total_classes=metrics["total_classes"],
        attendance_percentage=metrics["attendance_percentage"],
        severity=metrics["severity"],
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def _evaluate_affected_students(
    db: Session,
    student_ids: list[int],
    rule: AlertRule,
) -> dict[str, int]:
    alerts_created = 0
    alerts_transitioned = 0
    alerts_resolved = 0
    for sid in student_ids:
        res = evaluate_student_alerts(db, sid, rule=rule, commit=False)
        if res.action == "created":
            alerts_created += 1
        elif res.action == "transitioned":
            alerts_transitioned += 1
        elif res.action == "resolved":
            alerts_resolved += 1
    return {
        "evaluated": len(student_ids),
        "created": alerts_created,
        "transitioned": alerts_transitioned,
        "resolved": alerts_resolved,
    }


def submit_bulk_attendance(
    db: Session,
    payload: BulkAttendanceCreate,
    faculty_user: User,
) -> BulkAttendanceResponse:
    """Atomically persist a class-wise attendance session, update summaries, and run alerts."""
    department = payload.department.strip()
    section = payload.section.strip().upper()
    subject = payload.subject.strip()

    duplicate = (
        db.query(AttendanceSession)
        .filter(
            func.lower(AttendanceSession.department) == department.lower(),
            AttendanceSession.semester == payload.semester,
            func.lower(AttendanceSession.section) == section.lower(),
            func.lower(AttendanceSession.subject) == subject.lower(),
            AttendanceSession.attendance_date == payload.attendance_date,
        )
        .first()
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Attendance session already exists for {duplicate.department} · "
                f"Sem {duplicate.semester} · Section {duplicate.section} "
                f"({duplicate.subject}) on {duplicate.attendance_date.isoformat()}. "
                "Open it from Attendance History to edit."
            ),
        )

    class_students = (
        db.query(Student)
        .options(selectinload(Student.attendance_records))
        .filter(
            func.lower(Student.department) == department.lower(),
            Student.semester == payload.semester,
            func.lower(Student.section) == section.lower(),
        )
        .order_by(Student.usn.asc(), Student.id.asc())
        .all()
    )
    if not class_students:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"No enrolled students found in {department} · "
                f"Sem {payload.semester} · Section {section}."
            ),
        )

    class_student_map = {student.id: student for student in class_students}
    submitted_ids = {item.student_id for item in payload.records}

    extra_ids = submitted_ids - set(class_student_map.keys())
    if extra_ids:
        existing_extra = {
            row[0]
            for row in db.query(Student.id).filter(Student.id.in_(extra_ids)).all()
        }
        nonexistent_ids = sorted(extra_ids - existing_extra)
        if nonexistent_ids:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Student ID(s) not found: {nonexistent_ids}.",
            )
        wrong_class_ids = sorted(extra_ids)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Student ID(s) {wrong_class_ids} do not belong to "
                f"{department} · Sem {payload.semester} · Section {section}."
            ),
        )

    missing_class_ids = sorted(set(class_student_map.keys()) - submitted_ids)
    if missing_class_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Incomplete class attendance submission: missing {len(missing_class_ids)} "
                f"enrolled student(s) from {department} · Sem {payload.semester} · Section {section}."
            ),
        )

    canonical_department = class_students[0].department

    try:
        _ensure_subject_catalog_entry(db, canonical_department, subject)

        session_obj = AttendanceSession(
            department=canonical_department,
            semester=payload.semester,
            section=section,
            subject=subject,
            attendance_date=payload.attendance_date,
            faculty_id=faculty_user.id,
        )
        db.add(session_obj)
        db.flush()

        for item in payload.records:
            db.add(
                StudentAttendance(
                    session_id=session_obj.id,
                    student_id=item.student_id,
                    status=item.status,
                )
            )
            att_row = _find_subject_attendance_row(db, item.student_id, subject)
            attended_delta = 1 if item.status == "PRESENT" else 0
            if att_row is not None:
                att_row.total_classes += 1
                att_row.classes_attended += attended_delta
            else:
                db.add(
                    Attendance(
                        student_id=item.student_id,
                        subject=subject,
                        total_classes=1,
                        classes_attended=attended_delta,
                    )
                )

        db.flush()
        for student in class_students:
            db.expire(student, ["attendance_records"])

        rule = get_or_create_active_rule(db)
        eval_stats = _evaluate_affected_students(
            db, [s.id for s in class_students], rule=rule
        )

        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attendance session conflicts with an existing session record.",
        ) from exc
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    detail = get_attendance_session_detail(db, session_obj.id)
    present_count = detail.session.present_count
    total_students = detail.session.total_students
    return BulkAttendanceResponse(
        session=detail.session,
        records=detail.records,
        alerts_evaluated=eval_stats["evaluated"],
        alerts_created=eval_stats["created"],
        alerts_transitioned=eval_stats["transitioned"],
        alerts_resolved=eval_stats["resolved"],
        message=(
            f"Recorded class attendance for {canonical_department} · Sem {payload.semester} · "
            f"Section {section} ({subject}) on {payload.attendance_date.isoformat()}: "
            f"{present_count}/{total_students} Present."
        ),
    )


def list_attendance_sessions(
    db: Session,
    department: str | None = None,
    semester: int | None = None,
    section: str | None = None,
    subject: str | None = None,
    attendance_date: date | None = None,
) -> list[AttendanceSessionResponse]:
    """List submitted bulk attendance sessions with optional filters."""
    query = db.query(AttendanceSession).options(
        joinedload(AttendanceSession.faculty),
        selectinload(AttendanceSession.records),
    )
    if department and department.strip():
        query = query.filter(
            func.lower(AttendanceSession.department) == department.strip().lower()
        )
    if semester is not None:
        query = query.filter(AttendanceSession.semester == semester)
    if section and section.strip():
        query = query.filter(
            func.lower(AttendanceSession.section) == section.strip().lower()
        )
    if subject and subject.strip():
        query = query.filter(AttendanceSession.subject.ilike(f"%{subject.strip()}%"))
    if attendance_date is not None:
        query = query.filter(AttendanceSession.attendance_date == attendance_date)

    sessions = query.order_by(
        AttendanceSession.attendance_date.desc(),
        AttendanceSession.id.desc(),
    ).all()
    return [_serialize_session(s) for s in sessions]


def get_attendance_session_detail(
    db: Session,
    session_id: int,
) -> AttendanceSessionDetailResponse:
    """Return full session metadata and student-wise records for a submitted session."""
    session_obj = (
        db.query(AttendanceSession)
        .options(
            joinedload(AttendanceSession.faculty),
            selectinload(AttendanceSession.records)
            .joinedload(StudentAttendance.student)
            .selectinload(Student.attendance_records),
        )
        .filter(AttendanceSession.id == session_id)
        .first()
    )
    if session_obj is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Attendance session with id {session_id} not found.",
        )

    rule = get_or_create_active_rule(db)
    sorted_records = sorted(
        session_obj.records,
        key=lambda rec: (rec.student.usn, rec.student_id),
    )
    return AttendanceSessionDetailResponse(
        session=_serialize_session(session_obj),
        records=[_serialize_session_record(rec, rule) for rec in sorted_records],
    )


def update_attendance_session(
    db: Session,
    session_id: int,
    payload: AttendanceSessionUpdate,
) -> BulkAttendanceResponse:
    """Update student marks in an existing session without incrementing total_classes."""
    session_obj = (
        db.query(AttendanceSession)
        .options(
            joinedload(AttendanceSession.faculty),
            selectinload(AttendanceSession.records)
            .joinedload(StudentAttendance.student)
            .selectinload(Student.attendance_records),
        )
        .filter(AttendanceSession.id == session_id)
        .first()
    )
    if session_obj is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Attendance session with id {session_id} not found.",
        )

    record_by_student_id = {rec.student_id: rec for rec in session_obj.records}
    submitted_ids = {item.student_id for item in payload.records}

    extra_ids = submitted_ids - set(record_by_student_id.keys())
    if extra_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Student ID(s) {sorted(extra_ids)} do not belong to session {session_id}.",
        )

    missing_ids = set(record_by_student_id.keys()) - submitted_ids
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Incomplete session update: missing {len(missing_ids)} student(s) "
                f"from session {session_id}."
            ),
        )

    changed_students: list[Student] = []
    now = _utc_now()

    try:
        for item in payload.records:
            rec_obj = record_by_student_id[item.student_id]
            if rec_obj.status == item.status:
                continue

            old_status = rec_obj.status
            rec_obj.status = item.status
            rec_obj.updated_at = now

            att_row = _find_subject_attendance_row(db, item.student_id, session_obj.subject)
            if old_status == "ABSENT" and item.status == "PRESENT":
                if att_row is not None:
                    if att_row.classes_attended < att_row.total_classes:
                        att_row.classes_attended += 1
                else:
                    db.add(
                        Attendance(
                            student_id=item.student_id,
                            subject=session_obj.subject,
                            total_classes=1,
                            classes_attended=1,
                        )
                    )
            elif old_status == "PRESENT" and item.status == "ABSENT":
                if att_row is not None and att_row.classes_attended > 0:
                    att_row.classes_attended -= 1

            changed_students.append(rec_obj.student)

        session_obj.updated_at = now
        db.flush()

        for student in changed_students:
            db.expire(student, ["attendance_records"])

        rule = get_or_create_active_rule(db)
        eval_stats = _evaluate_affected_students(
            db, [s.id for s in changed_students], rule=rule
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    detail = get_attendance_session_detail(db, session_id)
    return BulkAttendanceResponse(
        session=detail.session,
        records=detail.records,
        alerts_evaluated=eval_stats["evaluated"],
        alerts_created=eval_stats["created"],
        alerts_transitioned=eval_stats["transitioned"],
        alerts_resolved=eval_stats["resolved"],
        message=(
            f"Updated session #{session_id} ({detail.session.subject} · "
            f"{detail.session.attendance_date.isoformat()}): "
            f"{detail.session.present_count}/{detail.session.total_students} Present."
        ),
    )


def list_student_session_history(
    db: Session,
    student_id: int,
) -> list[StudentSessionHistoryItem]:
    """Return read-only session-by-session attendance history for a single student."""
    rows = (
        db.query(StudentAttendance)
        .options(
            joinedload(StudentAttendance.session).joinedload(AttendanceSession.faculty)
        )
        .join(AttendanceSession, StudentAttendance.session_id == AttendanceSession.id)
        .filter(StudentAttendance.student_id == student_id)
        .order_by(
            AttendanceSession.attendance_date.desc(),
            AttendanceSession.id.desc(),
        )
        .all()
    )
    return [
        StudentSessionHistoryItem(
            id=row.id,
            session_id=row.session_id,
            subject=row.session.subject,
            attendance_date=row.session.attendance_date,
            department=row.session.department,
            semester=row.session.semester,
            section=row.session.section,
            status=row.status,  # type: ignore[arg-type]
            faculty_name=row.session.faculty.full_name if row.session.faculty else "Faculty",
            updated_at=row.updated_at,
        )
        for row in rows
    ]
