from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.models.alert import Alert
from app.models.alert_rule import AlertRule
from app.models.student import Student
from app.schemas.alert import AlertResponse, AlertSummaryResponse
from app.schemas.alert_rule import AlertRuleUpdate
from app.services.rule_engine import evaluate_all_students


def get_or_create_active_rule(db: Session) -> AlertRule:
    """Fetch the active alert rule configuration, creating defaults if absent."""
    rule = db.query(AlertRule).order_by(AlertRule.id.asc()).first()
    if rule is None:
        settings = get_settings()
        safe_val = settings.default_safe_threshold
        crit_val = settings.default_critical_threshold
        warn_val = settings.default_warning_threshold
        if warn_val <= crit_val or warn_val >= safe_val:
            warn_val = round((safe_val + crit_val) / 2.0, 2)
        rule = AlertRule(
            safe_threshold=safe_val,
            warning_threshold=warn_val,
            critical_threshold=crit_val,
            enabled=True,
        )
        db.add(rule)
        db.commit()
        db.refresh(rule)
    return rule


def update_alert_rule(db: Session, payload: AlertRuleUpdate) -> AlertRule:
    """Update the singleton alert rule thresholds and reevaluate existing students."""
    rule = get_or_create_active_rule(db)
    rule.safe_threshold = payload.safe_threshold
    rule.warning_threshold = payload.warning_threshold
    rule.critical_threshold = payload.critical_threshold
    rule.enabled = payload.enabled
    db.flush()

    if rule.enabled:
        evaluate_all_students(db, rule=rule, commit=False)

    db.commit()
    db.refresh(rule)
    return rule


def serialize_alert(alert: Alert) -> AlertResponse:
    """Convert an Alert ORM row with its student relationship into AlertResponse."""
    student = alert.student
    return AlertResponse(
        id=alert.id,
        student_id=alert.student_id,
        student_name=student.name,
        student_usn=student.usn,
        department=student.department,
        semester=student.semester,
        attendance_percentage=alert.attendance_percentage,
        previous_severity=alert.previous_severity,  # type: ignore[arg-type]
        severity=alert.severity,  # type: ignore[arg-type]
        triggered_rule_id=alert.triggered_rule_id,
        message=alert.message,
        created_at=alert.created_at,
        status=alert.status,  # type: ignore[arg-type]
    )


def list_alerts(
    db: Session,
    severity: str | None = None,
    status: str | None = None,
    department: str | None = None,
    student_id: int | None = None,
    search: str | None = None,
) -> list[Alert]:
    """Query alerts with optional severity, status, department, student, and search filters."""
    query = db.query(Alert).options(joinedload(Alert.student)).join(Student)

    if severity:
        query = query.filter(Alert.severity == severity.upper())
    if status:
        query = query.filter(Alert.status == status.upper())
    if department:
        query = query.filter(Student.department == department)
    if student_id is not None:
        query = query.filter(Alert.student_id == student_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Student.name.ilike(term),
                Student.usn.ilike(term),
                Alert.message.ilike(term),
                Alert.triggered_rule_id.ilike(term),
            )
        )

    return query.order_by(Alert.created_at.desc(), Alert.id.desc()).all()


def get_student_alerts(db: Session, student_id: int) -> list[Alert]:
    """Return full alert history for a specific student ordered newest first."""
    return (
        db.query(Alert)
        .options(joinedload(Alert.student))
        .filter(Alert.student_id == student_id)
        .order_by(Alert.created_at.desc(), Alert.id.desc())
        .all()
    )


def get_alert_by_id(db: Session, alert_id: int) -> Alert | None:
    """Return a single alert by primary key, including student details."""
    return (
        db.query(Alert)
        .options(joinedload(Alert.student))
        .filter(Alert.id == alert_id)
        .first()
    )


def get_recent_alerts(db: Session, limit: int = 6) -> list[Alert]:
    """Return the most recent alerts for dashboard display."""
    return (
        db.query(Alert)
        .options(joinedload(Alert.student))
        .order_by(Alert.created_at.desc(), Alert.id.desc())
        .limit(limit)
        .all()
    )


def get_alerts_summary(db: Session) -> AlertSummaryResponse:
    """Aggregate alert counts grouped by status and active severity."""
    total_alerts = db.query(func.count(Alert.id)).scalar() or 0

    status_rows = (
        db.query(Alert.status, func.count(Alert.id))
        .group_by(Alert.status)
        .all()
    )
    status_counts = {status_val: count for status_val, count in status_rows}

    active_severity_rows = (
        db.query(Alert.severity, func.count(Alert.id))
        .filter(Alert.status == "ACTIVE")
        .group_by(Alert.severity)
        .all()
    )
    active_sev_counts = {sev_val: count for sev_val, count in active_severity_rows}

    safe_count = (
        db.query(func.count(Alert.id))
        .filter(Alert.severity == "SAFE")
        .scalar()
        or 0
    )

    return AlertSummaryResponse(
        total_alerts=total_alerts,
        active_alerts=status_counts.get("ACTIVE", 0),
        acknowledged_alerts=status_counts.get("ACKNOWLEDGED", 0),
        resolved_alerts=status_counts.get("RESOLVED", 0),
        archived_alerts=status_counts.get("ARCHIVED", 0),
        safe_count=safe_count,
        warning_count=active_sev_counts.get("WARNING", 0),
        critical_count=active_sev_counts.get("CRITICAL", 0),
    )
