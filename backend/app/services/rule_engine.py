from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.orm import Session, selectinload

from app.models.alert import Alert
from app.models.alert_rule import AlertRule
from app.models.student import Student
from app.schemas.alert import (
    AlertEvaluationResponse,
    AlertResponse,
    AlertSeverity,
    BatchEvaluationResponse,
)
from app.services.attendance_service import calculate_attendance_percentage


@dataclass(frozen=True)
class RuleEvaluationOutcome:
    """Result of evaluating a percentage against the configured alert rules."""

    rule_id: str
    severity: AlertSeverity
    description: str


def evaluate_rule(percentage: float, rule: AlertRule) -> RuleEvaluationOutcome:
    """Evaluate attendance percentage against database-configured rules R001-R003."""
    if percentage >= rule.safe_threshold:
        return RuleEvaluationOutcome(
            rule_id="R001",
            severity="SAFE",
            description=f"Attendance >= {rule.safe_threshold:.2f}%",
        )
    if percentage < rule.critical_threshold:
        return RuleEvaluationOutcome(
            rule_id="R003",
            severity="CRITICAL",
            description=f"Attendance < {rule.critical_threshold:.2f}%",
        )
    return RuleEvaluationOutcome(
        rule_id="R002",
        severity="WARNING",
        description=(
            f"{rule.critical_threshold:.2f}% <= Attendance < {rule.safe_threshold:.2f}%"
        ),
    )


def build_alert_message(
    student: Student,
    percentage: float,
    outcome: RuleEvaluationOutcome,
    rule: AlertRule,
    previous_severity: AlertSeverity | None = None,
    evaluated_at: datetime | None = None,
) -> str:
    """Generate a clear, contextual alert message with student, rule, and timestamp."""
    ts = (evaluated_at or datetime.now(timezone.utc)).strftime("%Y-%m-%d %H:%M UTC")
    transition_note = (
        f" Status changed from {previous_severity} to {outcome.severity}."
        if previous_severity and previous_severity != outcome.severity
        else ""
    )

    if outcome.severity == "CRITICAL":
        return (
            f"[{outcome.rule_id} | CRITICAL] {student.name} ({student.usn}): "
            f"Critical attendance shortage detected. Current attendance: {percentage:.2f}% "
            f"(below {rule.critical_threshold:.2f}% threshold). Immediate improvement is required."
            f"{transition_note} Evaluated at {ts}."
        )
    if outcome.severity == "WARNING":
        return (
            f"[{outcome.rule_id} | WARNING] {student.name} ({student.usn}): "
            f"Attendance is below the required threshold ({rule.safe_threshold:.2f}%). "
            f"Current attendance: {percentage:.2f}%."
            f"{transition_note} Evaluated at {ts}."
        )
    return (
        f"[{outcome.rule_id} | SAFE] {student.name} ({student.usn}): "
        f"Attendance is currently within the required range. "
        f"Current attendance: {percentage:.2f}%."
        f"{transition_note} Evaluated at {ts}."
    )


def _to_alert_response(alert: Alert, student: Student) -> AlertResponse:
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


def evaluate_student_alerts(
    db: Session,
    student_id: int,
    rule: AlertRule | None = None,
    commit: bool = False,
) -> AlertEvaluationResponse:
    """Evaluate one student's attendance and persist deduplicated alert state transitions."""
    student = (
        db.query(Student)
        .options(selectinload(Student.attendance_records))
        .filter(Student.id == student_id)
        .first()
    )
    if student is None:
        raise LookupError(f"Student with id {student_id} not found.")

    if rule is None:
        rule = db.query(AlertRule).order_by(AlertRule.id.asc()).first()
        if rule is None:
            raise LookupError("Active alert rule configuration not found.")

    records = student.attendance_records or []
    classes_attended = sum(rec.classes_attended for rec in records)
    total_classes = sum(rec.total_classes for rec in records)
    percentage = calculate_attendance_percentage(classes_attended, total_classes)

    existing_alerts = (
        db.query(Alert)
        .filter(Alert.student_id == student.id)
        .order_by(Alert.created_at.desc(), Alert.id.desc())
        .all()
    )
    open_alerts = [
        item for item in existing_alerts if item.status in ("ACTIVE", "ACKNOWLEDGED")
    ]
    latest_alert = existing_alerts[0] if existing_alerts else None

    if not rule.enabled:
        outcome = (
            RuleEvaluationOutcome("R001", "SAFE", "Rules disabled")
            if total_classes == 0
            else evaluate_rule(percentage, rule)
        )
        return AlertEvaluationResponse(
            student_id=student.id,
            student_name=student.name,
            student_usn=student.usn,
            attendance_percentage=percentage,
            previous_severity=latest_alert.severity if latest_alert else None,  # type: ignore[arg-type]
            severity=outcome.severity,
            triggered_rule_id=outcome.rule_id,
            message="Alert rule evaluation is currently disabled.",
            action="skipped",
            alert_created=False,
            resolved_count=0,
            alert=None,
        )

    if total_classes == 0:
        resolved_count = 0
        if open_alerts:
            for open_alert in open_alerts:
                open_alert.status = "RESOLVED"
                resolved_count += 1
            db.flush()
            if commit:
                db.commit()
        return AlertEvaluationResponse(
            student_id=student.id,
            student_name=student.name,
            student_usn=student.usn,
            attendance_percentage=0.0,
            previous_severity=open_alerts[0].severity if open_alerts else None,  # type: ignore[arg-type]
            severity="SAFE",
            triggered_rule_id="R001",
            message="No attendance records present; active warnings resolved.",
            action="resolved" if resolved_count > 0 else "unchanged",
            alert_created=False,
            resolved_count=resolved_count,
            alert=None,
        )

    outcome = evaluate_rule(percentage, rule)
    now_utc = datetime.now(timezone.utc)

    # SAFE: resolve any active warning(s) and record the recovery in history once.
    if outcome.severity == "SAFE":
        if open_alerts:
            prev_sev: AlertSeverity = open_alerts[0].severity  # type: ignore[assignment]
            resolved_count = 0
            for open_alert in open_alerts:
                open_alert.status = "RESOLVED"
                resolved_count += 1

            msg = build_alert_message(
                student=student,
                percentage=percentage,
                outcome=outcome,
                rule=rule,
                previous_severity=prev_sev,
                evaluated_at=now_utc,
            )
            resolution_alert = Alert(
                student_id=student.id,
                attendance_percentage=percentage,
                previous_severity=prev_sev,
                severity="SAFE",
                triggered_rule_id=outcome.rule_id,
                message=msg,
                created_at=now_utc,
                status="RESOLVED",
            )
            db.add(resolution_alert)
            db.flush()
            if commit:
                db.commit()
                db.refresh(resolution_alert)
            return AlertEvaluationResponse(
                student_id=student.id,
                student_name=student.name,
                student_usn=student.usn,
                attendance_percentage=percentage,
                previous_severity=prev_sev,
                severity="SAFE",
                triggered_rule_id=outcome.rule_id,
                message=msg,
                action="resolved",
                alert_created=True,
                resolved_count=resolved_count,
                alert=_to_alert_response(resolution_alert, student),
            )

        msg = build_alert_message(
            student=student,
            percentage=percentage,
            outcome=outcome,
            rule=rule,
            evaluated_at=now_utc,
        )
        return AlertEvaluationResponse(
            student_id=student.id,
            student_name=student.name,
            student_usn=student.usn,
            attendance_percentage=percentage,
            previous_severity=latest_alert.severity if latest_alert else None,  # type: ignore[arg-type]
            severity="SAFE",
            triggered_rule_id=outcome.rule_id,
            message=msg,
            action="unchanged",
            alert_created=False,
            resolved_count=0,
            alert=None,
        )

    # WARNING or CRITICAL: prevent duplicates when active severity is unchanged.
    current_active = open_alerts[0] if open_alerts else None
    if current_active is not None and current_active.severity == outcome.severity:
        return AlertEvaluationResponse(
            student_id=student.id,
            student_name=student.name,
            student_usn=student.usn,
            attendance_percentage=percentage,
            previous_severity=current_active.previous_severity,  # type: ignore[arg-type]
            severity=outcome.severity,
            triggered_rule_id=outcome.rule_id,
            message=current_active.message,
            action="unchanged",
            alert_created=False,
            resolved_count=0,
            alert=_to_alert_response(current_active, student),
        )

    # Transition (WARNING <-> CRITICAL) or new active alert (None / SAFE -> WARNING / CRITICAL).
    if current_active is not None:
        prev_sev = current_active.severity  # type: ignore[assignment]
        for open_alert in open_alerts:
            open_alert.status = "ARCHIVED"
        action: str = "transitioned"
    else:
        prev_sev = latest_alert.severity if latest_alert else None  # type: ignore[assignment]
        action = "created"

    msg = build_alert_message(
        student=student,
        percentage=percentage,
        outcome=outcome,
        rule=rule,
        previous_severity=prev_sev,
        evaluated_at=now_utc,
    )
    new_alert = Alert(
        student_id=student.id,
        attendance_percentage=percentage,
        previous_severity=prev_sev,
        severity=outcome.severity,
        triggered_rule_id=outcome.rule_id,
        message=msg,
        created_at=now_utc,
        status="ACTIVE",
    )
    db.add(new_alert)
    db.flush()
    if commit:
        db.commit()
        db.refresh(new_alert)

    return AlertEvaluationResponse(
        student_id=student.id,
        student_name=student.name,
        student_usn=student.usn,
        attendance_percentage=percentage,
        previous_severity=prev_sev,
        severity=outcome.severity,
        triggered_rule_id=outcome.rule_id,
        message=msg,
        action=action,  # type: ignore[arg-type]
        alert_created=True,
        resolved_count=0,
        alert=_to_alert_response(new_alert, student),
    )


def evaluate_all_students(
    db: Session,
    rule: AlertRule | None = None,
    commit: bool = False,
) -> BatchEvaluationResponse:
    """Evaluate all enrolled students against the active alert rule thresholds."""
    if rule is None:
        rule = db.query(AlertRule).order_by(AlertRule.id.asc()).first()
        if rule is None:
            raise LookupError("Active alert rule configuration not found.")

    student_ids = [
        row[0] for row in db.query(Student.id).order_by(Student.id.asc()).all()
    ]

    results: list[AlertEvaluationResponse] = []
    alerts_created = 0
    alerts_transitioned = 0
    alerts_resolved = 0
    unchanged_students = 0

    for sid in student_ids:
        res = evaluate_student_alerts(db, sid, rule=rule, commit=False)
        results.append(res)
        if res.action == "created":
            alerts_created += 1
        elif res.action == "transitioned":
            alerts_transitioned += 1
        elif res.action == "resolved":
            alerts_resolved += 1
        else:
            unchanged_students += 1

    if commit:
        db.commit()

    return BatchEvaluationResponse(
        evaluated_students=len(student_ids),
        alerts_created=alerts_created,
        alerts_transitioned=alerts_transitioned,
        alerts_resolved=alerts_resolved,
        unchanged_students=unchanged_students,
        results=results,
    )
