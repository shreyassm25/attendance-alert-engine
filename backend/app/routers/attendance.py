from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import require_authenticated_user, require_faculty
from app.database import get_db
from app.models.attendance import Attendance
from app.models.student import Student
from app.models.user import User
from app.schemas.attendance import (
    AttendanceCreate,
    AttendanceOptionsResponse,
    AttendanceResponse,
    AttendanceSessionDetailResponse,
    AttendanceSessionResponse,
    AttendanceSessionUpdate,
    AttendanceUpdate,
    BulkAttendanceCreate,
    BulkAttendanceResponse,
)
from app.services.alert_service import get_or_create_active_rule
from app.services.attendance_service import serialize_attendance, validate_attendance_counts
from app.services.bulk_attendance_service import (
    get_attendance_options,
    get_attendance_session_detail,
    list_attendance_sessions,
    submit_bulk_attendance,
    update_attendance_session,
)
from app.services.rule_engine import evaluate_student_alerts

router = APIRouter(prefix="/api/attendance", tags=["Attendance"])


@router.get("/options", response_model=AttendanceOptionsResponse)
def fetch_attendance_options(
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AttendanceOptionsResponse:
    """Return database-backed department, semester, section, and subject options."""
    return get_attendance_options(db)


@router.post("/bulk", response_model=BulkAttendanceResponse, status_code=status.HTTP_201_CREATED)
def create_bulk_attendance(
    payload: BulkAttendanceCreate,
    current_faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> BulkAttendanceResponse:
    """Record class-wise bulk attendance atomically and evaluate alert rules."""
    return submit_bulk_attendance(db, payload, faculty_user=current_faculty)


@router.get("/sessions", response_model=list[AttendanceSessionResponse])
def get_attendance_sessions(
    department: str | None = Query(default=None),
    semester: int | None = Query(default=None, ge=1, le=8),
    section: str | None = Query(default=None),
    subject: str | None = Query(default=None),
    attendance_date: date | None = Query(default=None),
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[AttendanceSessionResponse]:
    """List submitted class-wise attendance sessions with optional filters."""
    return list_attendance_sessions(
        db,
        department=department,
        semester=semester,
        section=section,
        subject=subject,
        attendance_date=attendance_date,
    )


@router.get("/sessions/{session_id}", response_model=AttendanceSessionDetailResponse)
def get_session_detail(
    session_id: int,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AttendanceSessionDetailResponse:
    """Retrieve a single submitted attendance session with student-wise attendance marks."""
    return get_attendance_session_detail(db, session_id)


@router.put("/sessions/{session_id}", response_model=BulkAttendanceResponse)
def edit_session_attendance(
    session_id: int,
    payload: AttendanceSessionUpdate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> BulkAttendanceResponse:
    """Edit student statuses for a previously submitted session without double-counting."""
    return update_attendance_session(db, session_id, payload)


@router.post("", response_model=AttendanceResponse, status_code=status.HTTP_201_CREATED)
def create_attendance(
    payload: AttendanceCreate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AttendanceResponse:
    """Create a subject attendance record and automatically evaluate alert rules."""
    student = db.query(Student).filter(Student.id == payload.student_id).first()
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student with id {payload.student_id} not found.",
        )

    try:
        validate_attendance_counts(payload.classes_attended, payload.total_classes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    record = Attendance(
        student_id=payload.student_id,
        subject=payload.subject,
        total_classes=payload.total_classes,
        classes_attended=payload.classes_attended,
    )
    db.add(record)
    db.flush()

    rule = get_or_create_active_rule(db)
    evaluate_student_alerts(db, student.id, rule=rule, commit=False)

    db.commit()
    db.refresh(record)
    record.student = student
    return serialize_attendance(record)


@router.get("", response_model=list[AttendanceResponse])
def list_attendance(
    student_id: int | None = Query(default=None, gt=0),
    subject: str | None = Query(default=None),
    department: str | None = Query(default=None),
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[AttendanceResponse]:
    """List attendance records with optional student, subject, or department filters."""
    query = db.query(Attendance).options(joinedload(Attendance.student)).join(Student)

    if student_id is not None:
        query = query.filter(Attendance.student_id == student_id)
    if subject and subject.strip():
        query = query.filter(Attendance.subject.ilike(f"%{subject.strip()}%"))
    if department and department.strip():
        query = query.filter(Student.department == department.strip())

    records = query.order_by(Attendance.updated_at.desc(), Attendance.id.desc()).all()
    return [serialize_attendance(record) for record in records]


@router.get("/student/{student_id}", response_model=list[AttendanceResponse])
def get_student_attendance(
    student_id: int,
    current_user: User = Depends(require_authenticated_user),
    db: Session = Depends(get_db),
) -> list[AttendanceResponse]:
    """Retrieve all attendance records for a specific student (faculty or owning student)."""
    if current_user.role == "STUDENT" and current_user.student_id != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view another student's attendance records.",
        )
    student = db.query(Student).filter(Student.id == student_id).first()
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student with id {student_id} not found.",
        )

    records = (
        db.query(Attendance)
        .options(joinedload(Attendance.student))
        .filter(Attendance.student_id == student_id)
        .order_by(Attendance.updated_at.desc(), Attendance.id.desc())
        .all()
    )
    return [serialize_attendance(record) for record in records]


@router.put("/{attendance_id}", response_model=AttendanceResponse)
def update_attendance(
    attendance_id: int,
    payload: AttendanceUpdate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AttendanceResponse:
    """Update an attendance record and automatically reevaluate alert rules."""
    record = (
        db.query(Attendance)
        .options(joinedload(Attendance.student))
        .filter(Attendance.id == attendance_id)
        .first()
    )
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Attendance record with id {attendance_id} not found.",
        )

    previous_student_id = record.student_id
    if payload.student_id is not None and payload.student_id != record.student_id:
        target_student = db.query(Student).filter(Student.id == payload.student_id).first()
        if target_student is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Student with id {payload.student_id} not found.",
            )
        record.student_id = payload.student_id
        record.student = target_student

    next_total = (
        payload.total_classes if payload.total_classes is not None else record.total_classes
    )
    next_attended = (
        payload.classes_attended
        if payload.classes_attended is not None
        else record.classes_attended
    )

    try:
        validate_attendance_counts(next_attended, next_total)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    if payload.subject is not None:
        record.subject = payload.subject
    record.total_classes = next_total
    record.classes_attended = next_attended
    db.flush()

    rule = get_or_create_active_rule(db)
    evaluate_student_alerts(db, record.student_id, rule=rule, commit=False)
    if previous_student_id != record.student_id:
        evaluate_student_alerts(db, previous_student_id, rule=rule, commit=False)

    db.commit()
    db.refresh(record)
    return serialize_attendance(record)


@router.delete("/{attendance_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attendance(
    attendance_id: int,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> None:
    """Delete an attendance record and reevaluate the student's alert state."""
    record = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Attendance record with id {attendance_id} not found.",
        )
    student_id = record.student_id
    db.delete(record)
    db.flush()

    rule = get_or_create_active_rule(db)
    evaluate_student_alerts(db, student_id, rule=rule, commit=False)
    db.commit()
