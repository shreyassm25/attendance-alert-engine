from pydantic import BaseModel

from app.schemas.alert import AlertResponse, AlertSeverity


class DashboardSummaryResponse(BaseModel):
    """Executive dashboard KPI summary with recent alerts."""

    total_students: int
    average_attendance: float
    safe_count: int
    warning_count: int
    critical_count: int
    recent_alerts: list[AlertResponse]


class StudentAttendanceSummaryItem(BaseModel):
    """Student-wise attendance summary row for reporting."""

    student_id: int
    usn: str
    name: str
    department: str
    semester: int
    email: str
    classes_attended: int
    total_classes: int
    attendance_percentage: float
    severity: AlertSeverity
    subject_count: int


class DepartmentAttendanceSummaryItem(BaseModel):
    """Department-wise aggregated attendance report row."""

    department: str
    total_students: int
    average_attendance: float
    safe_count: int
    warning_count: int
    critical_count: int


class LowAttendanceStudentItem(StudentAttendanceSummaryItem):
    """Low-attendance student report row with shortfall below safe threshold."""

    shortfall_percentage: float
