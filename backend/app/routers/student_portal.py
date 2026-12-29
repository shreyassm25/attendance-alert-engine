from datetime import date
import io

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
import pandas as pd
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.security import require_student
from app.database import get_db
from app.models.attendance import Attendance
from app.models.student import Student
from app.models.user import User
from app.schemas.alert import AlertResponse
from app.schemas.attendance import AttendanceResponse, StudentSessionHistoryItem
from app.schemas.auth import StudentPortalDashboardResponse
from app.services.alert_service import (
    get_or_create_active_rule,
    get_student_alerts,
    serialize_alert,
)
from app.services.attendance_service import (
    compute_student_attendance_metrics,
    serialize_attendance,
)
from app.services.auth_service import build_student_improvement_guidance
from app.services.bulk_attendance_service import list_student_session_history

router = APIRouter(prefix="/api/student/me", tags=["Student Portal"])


def _get_authenticated_student(db: Session, current_user: User) -> Student:
    """Resolve the Student record strictly from the server-authenticated user."""
    student = (
        db.query(Student)
        .options(selectinload(Student.attendance_records))
        .filter(Student.id == current_user.student_id)
        .first()
    )
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Linked student profile not found.",
        )
    return student


@router.get("/dashboard", response_model=StudentPortalDashboardResponse)
def get_my_student_dashboard(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> StudentPortalDashboardResponse:
    """Return strictly scoped dashboard, attendance, alerts, and guidance for the logged-in student."""
    student = _get_authenticated_student(db, current_user)
    rule = get_or_create_active_rule(db)
    metrics = compute_student_attendance_metrics(student, rule)

    records = (
        db.query(Attendance)
        .options(joinedload(Attendance.student))
        .filter(Attendance.student_id == student.id)
        .order_by(Attendance.updated_at.desc(), Attendance.id.desc())
        .all()
    )
    alerts = get_student_alerts(db, student.id)

    guidance = build_student_improvement_guidance(
        classes_attended=metrics["classes_attended"],
        total_classes=metrics["total_classes"],
        attendance_percentage=metrics["attendance_percentage"],
        safe_threshold=rule.safe_threshold,
        warning_threshold=rule.warning_threshold,
        critical_threshold=rule.critical_threshold,
    )

    return StudentPortalDashboardResponse(
        student_id=student.id,
        usn=student.usn,
        name=student.name,
        email=student.email,
        department=student.department,
        semester=student.semester,
        classes_attended=metrics["classes_attended"],
        total_classes=metrics["total_classes"],
        attendance_percentage=metrics["attendance_percentage"],
        severity=metrics["severity"],
        subject_attendance=[serialize_attendance(r) for r in records],
        alerts=[serialize_alert(a) for a in alerts],
        improvement=guidance,
    )


@router.get("/attendance", response_model=list[AttendanceResponse])
def get_my_attendance(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> list[AttendanceResponse]:
    """Return subject-wise attendance records for the logged-in student only."""
    records = (
        db.query(Attendance)
        .options(joinedload(Attendance.student))
        .filter(Attendance.student_id == current_user.student_id)
        .order_by(Attendance.updated_at.desc(), Attendance.id.desc())
        .all()
    )
    return [serialize_attendance(r) for r in records]


@router.get("/alerts", response_model=list[AlertResponse])
def get_my_alerts(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> list[AlertResponse]:
    """Return alert history for the logged-in student only."""
    alerts = get_student_alerts(db, current_user.student_id)  # type: ignore[arg-type]
    return [serialize_alert(a) for a in alerts]


@router.get("/sessions", response_model=list[StudentSessionHistoryItem])
def get_my_session_history(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> list[StudentSessionHistoryItem]:
    """Return session-by-session class attendance marks for the logged-in student only."""
    return list_student_session_history(db, current_user.student_id)  # type: ignore[arg-type]


@router.get("/report/export")
def export_my_attendance_csv(
    current_user: User = Depends(require_student),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Export personal attendance CSV report for the logged-in student only."""
    student = _get_authenticated_student(db, current_user)
    rule = get_or_create_active_rule(db)
    metrics = compute_student_attendance_metrics(student, rule)

    records = (
        db.query(Attendance)
        .options(joinedload(Attendance.student))
        .filter(Attendance.student_id == student.id)
        .order_by(Attendance.subject.asc())
        .all()
    )

    rows = [
        {
            "USN": student.usn,
            "Student Name": student.name,
            "Department": student.department,
            "Semester": student.semester,
            "Subject": rec.subject,
            "Classes Attended": rec.classes_attended,
            "Total Classes": rec.total_classes,
            "Attendance (%)": f"{(rec.classes_attended / rec.total_classes * 100):.2f}",
            "Overall Status": metrics["severity"],
        }
        for rec in records
    ]
    if not rows:
        rows = [
            {
                "USN": student.usn,
                "Student Name": student.name,
                "Department": student.department,
                "Semester": student.semester,
                "Subject": "Overall Summary",
                "Classes Attended": metrics["classes_attended"],
                "Total Classes": metrics["total_classes"],
                "Attendance (%)": f"{metrics['attendance_percentage']:.2f}",
                "Overall Status": metrics["severity"],
            }
        ]

    df = pd.DataFrame(rows)
    buffer = io.StringIO()
    df.to_csv(buffer, index=False)
    buffer.seek(0)
    filename = f"attendance-{student.usn.lower()}-{date.today().isoformat()}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
