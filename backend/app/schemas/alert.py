from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

AlertSeverity = Literal["SAFE", "WARNING", "CRITICAL"]
AlertStatus = Literal["ACTIVE", "ACKNOWLEDGED", "RESOLVED", "ARCHIVED"]


class AlertResponse(BaseModel):
    """API representation of an alert record."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    student_id: int
    student_name: str
    student_usn: str
    department: str
    semester: int
    attendance_percentage: float
    previous_severity: AlertSeverity | None = None
    severity: AlertSeverity
    triggered_rule_id: str
    message: str
    created_at: datetime
    status: AlertStatus


class AlertSummaryResponse(BaseModel):
    """Aggregated alert statistics by status and severity."""

    total_alerts: int
    active_alerts: int
    acknowledged_alerts: int
    resolved_alerts: int
    archived_alerts: int = 0
    safe_count: int
    warning_count: int
    critical_count: int


class AlertEvaluationResponse(BaseModel):
    """Result of evaluating one student against active alert rules."""

    student_id: int
    student_name: str
    student_usn: str
    attendance_percentage: float
    previous_severity: AlertSeverity | None = None
    severity: AlertSeverity
    triggered_rule_id: str
    message: str
    action: Literal["created", "transitioned", "resolved", "unchanged", "skipped"]
    alert_created: bool
    resolved_count: int
    alert: AlertResponse | None = None


class BatchEvaluationResponse(BaseModel):
    """Summary of evaluating all students against active alert rules."""

    evaluated_students: int
    alerts_created: int
    alerts_transitioned: int
    alerts_resolved: int
    unchanged_students: int
    results: list[AlertEvaluationResponse]
