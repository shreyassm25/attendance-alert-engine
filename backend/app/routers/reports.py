from datetime import date
import io
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
import pandas as pd
from sqlalchemy.orm import Session, selectinload

from app.core.security import require_faculty
from app.database import get_db
from app.models.student import Student
from app.models.user import User
from app.schemas.report import (
    DashboardSummaryResponse,
    DepartmentAttendanceSummaryItem,
    LowAttendanceStudentItem,
    StudentAttendanceSummaryItem,
)
from app.services.alert_service import (
    get_or_create_active_rule,
    get_recent_alerts,
    serialize_alert,
)
from app.services.attendance_service import (
    build_department_attendance_summaries,
    build_low_attendance_list,
    build_student_attendance_summaries,
    compute_dashboard_metrics,
)

dashboard_router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])
router = APIRouter(prefix="/api/reports", tags=["Reports"])


def _load_students_with_attendance(
    db: Session,
    department: str | None = None,
    semester: int | None = None,
) -> list[Student]:
    query = db.query(Student).options(selectinload(Student.attendance_records))
    if department and department.strip():
        query = query.filter(Student.department == department.strip())
    if semester is not None:
        query = query.filter(Student.semester == semester)
    return query.order_by(Student.id.asc()).all()


@dashboard_router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    """Return institutional KPIs, risk counts, and recent alerts."""
    students = _load_students_with_attendance(db)
    rule = get_or_create_active_rule(db)
    metrics = compute_dashboard_metrics(students, rule)
    recent_alerts = [serialize_alert(alert) for alert in get_recent_alerts(db, limit=6)]
    return DashboardSummaryResponse(**metrics, recent_alerts=recent_alerts)


@router.get("/students", response_model=list[StudentAttendanceSummaryItem])
def get_student_wise_report(
    department: str | None = Query(default=None),
    semester: int | None = Query(default=None, ge=1, le=8),
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[StudentAttendanceSummaryItem]:
    """Generate student-wise attendance summary report."""
    students = _load_students_with_attendance(db, department=department, semester=semester)
    rule = get_or_create_active_rule(db)
    return build_student_attendance_summaries(students, rule)


@router.get("/departments", response_model=list[DepartmentAttendanceSummaryItem])
def get_department_wise_report(
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[DepartmentAttendanceSummaryItem]:
    """Generate department-wise attendance summary report."""
    students = _load_students_with_attendance(db)
    rule = get_or_create_active_rule(db)
    return build_department_attendance_summaries(students, rule)


@router.get("/low-attendance", response_model=list[LowAttendanceStudentItem])
def get_low_attendance_report(
    threshold: float | None = Query(default=None, gt=0, le=100),
    department: str | None = Query(default=None),
    semester: int | None = Query(default=None, ge=1, le=8),
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[LowAttendanceStudentItem]:
    """List students whose attendance falls below the configured safe threshold."""
    students = _load_students_with_attendance(db, department=department, semester=semester)
    rule = get_or_create_active_rule(db)
    return build_low_attendance_list(students, rule, threshold=threshold)


@router.get("/export")
def export_report_csv(
    report_type: Literal["overall", "student", "department", "low_attendance"] = Query(
        default="student", alias="type"
    ),
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Export overall, student-wise, department-wise, or low-attendance report as CSV."""
    students = _load_students_with_attendance(db)
    rule = get_or_create_active_rule(db)
    today_slug = date.today().isoformat()

    if report_type == "overall":
        metrics = compute_dashboard_metrics(students, rule)
        df = pd.DataFrame(
            [
                {"Metric": "Total Students", "Value": metrics["total_students"]},
                {"Metric": "Average Attendance (%)", "Value": f"{metrics['average_attendance']:.2f}"},
                {"Metric": "Safe Students", "Value": metrics["safe_count"]},
                {"Metric": "Warning Students", "Value": metrics["warning_count"]},
                {"Metric": "Critical Students", "Value": metrics["critical_count"]},
                {"Metric": "Safe Threshold (%)", "Value": f"{rule.safe_threshold:.2f}"},
                {"Metric": "Warning Threshold (%)", "Value": f"{rule.warning_threshold:.2f}"},
                {"Metric": "Critical Threshold (%)", "Value": f"{rule.critical_threshold:.2f}"},
            ]
        )
        filename = f"overall-attendance-report-{today_slug}.csv"
    elif report_type == "department":
        depts = build_department_attendance_summaries(students, rule)
        df = pd.DataFrame(
            [
                {
                    "Department": d.department,
                    "Total Students": d.total_students,
                    "Average Attendance (%)": f"{d.average_attendance:.2f}",
                    "Safe": d.safe_count,
                    "Warning": d.warning_count,
                    "Critical": d.critical_count,
                }
                for d in depts
            ],
            columns=[
                "Department",
                "Total Students",
                "Average Attendance (%)",
                "Safe",
                "Warning",
                "Critical",
            ],
        )
        filename = f"department-attendance-report-{today_slug}.csv"
    elif report_type == "low_attendance":
        low = build_low_attendance_list(students, rule)
        df = pd.DataFrame(
            [
                {
                    "USN": s.usn,
                    "Student Name": s.name,
                    "Department": s.department,
                    "Semester": s.semester,
                    "Classes Attended": s.classes_attended,
                    "Total Classes": s.total_classes,
                    "Attendance (%)": f"{s.attendance_percentage:.2f}",
                    "Shortfall (%)": f"{s.shortfall_percentage:.2f}",
                    "Status": s.severity,
                }
                for s in low
            ],
            columns=[
                "USN",
                "Student Name",
                "Department",
                "Semester",
                "Classes Attended",
                "Total Classes",
                "Attendance (%)",
                "Shortfall (%)",
                "Status",
            ],
        )
        filename = f"low-attendance-students-{today_slug}.csv"
    else:
        rows = build_student_attendance_summaries(students, rule)
        df = pd.DataFrame(
            [
                {
                    "USN": s.usn,
                    "Student Name": s.name,
                    "Department": s.department,
                    "Semester": s.semester,
                    "Email": s.email,
                    "Classes Attended": s.classes_attended,
                    "Total Classes": s.total_classes,
                    "Attendance (%)": f"{s.attendance_percentage:.2f}",
                    "Status": s.severity,
                }
                for s in rows
            ],
            columns=[
                "USN",
                "Student Name",
                "Department",
                "Semester",
                "Email",
                "Classes Attended",
                "Total Classes",
                "Attendance (%)",
                "Status",
            ],
        )
        filename = f"student-wise-attendance-{today_slug}.csv"

    buffer = io.StringIO()
    df.to_csv(buffer, index=False)
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
