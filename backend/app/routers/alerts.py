from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.security import require_authenticated_user, require_faculty
from app.database import get_db
from app.models.student import Student
from app.models.user import User
from app.schemas.alert import (
    AlertEvaluationResponse,
    AlertResponse,
    AlertSeverity,
    AlertStatus,
    AlertSummaryResponse,
    BatchEvaluationResponse,
)
from app.services.alert_service import (
    get_alert_by_id,
    get_alerts_summary,
    get_or_create_active_rule,
    get_student_alerts,
    list_alerts,
    serialize_alert,
)
from app.services.rule_engine import evaluate_all_students, evaluate_student_alerts

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.get("", response_model=list[AlertResponse])
def get_alerts(
    severity: AlertSeverity | None = Query(default=None),
    alert_status: AlertStatus | None = Query(default=None, alias="status"),
    department: str | None = Query(default=None),
    student_id: int | None = Query(default=None, gt=0),
    search: str | None = Query(default=None),
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[AlertResponse]:
    """List alert records with optional severity, status, department, student, and search filters (faculty only)."""
    alerts = list_alerts(
        db=db,
        severity=severity,
        status=alert_status,
        department=department.strip() if department else None,
        student_id=student_id,
        search=search,
    )
    return [serialize_alert(alert) for alert in alerts]


@router.get("/summary", response_model=AlertSummaryResponse)
def get_alert_summary(
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AlertSummaryResponse:
    """Return aggregated counts of alerts by status and active severity (faculty only)."""
    return get_alerts_summary(db)


@router.get("/student/{student_id}", response_model=list[AlertResponse])
def get_alerts_by_student(
    student_id: int,
    current_user: User = Depends(require_authenticated_user),
    db: Session = Depends(get_db),
) -> list[AlertResponse]:
    """Retrieve alert history for a specific student (faculty or owning student)."""
    if current_user.role == "STUDENT" and current_user.student_id != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view another student's alerts.",
        )
    student = db.query(Student).filter(Student.id == student_id).first()
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student with id {student_id} not found.",
        )
    alerts = get_student_alerts(db, student_id)
    return [serialize_alert(alert) for alert in alerts]


@router.post("/evaluate/{student_id}", response_model=AlertEvaluationResponse)
def evaluate_single_student(
    student_id: int,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AlertEvaluationResponse:
    """Manually trigger rule-based evaluation for a specific student (faculty only)."""
    rule = get_or_create_active_rule(db)
    try:
        return evaluate_student_alerts(db, student_id, rule=rule, commit=True)
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc


@router.post("/evaluate-all", response_model=BatchEvaluationResponse)
def evaluate_all_student_alerts(
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> BatchEvaluationResponse:
    """Manually trigger rule-based evaluation across all enrolled students (faculty only)."""
    rule = get_or_create_active_rule(db)
    return evaluate_all_students(db, rule=rule, commit=True)


@router.get("/{alert_id}", response_model=AlertResponse)
def get_alert(
    alert_id: int,
    current_user: User = Depends(require_authenticated_user),
    db: Session = Depends(get_db),
) -> AlertResponse:
    """Retrieve a single alert record by ID (faculty or owning student)."""
    alert = get_alert_by_id(db, alert_id)
    if alert is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Alert with id {alert_id} not found.",
        )
    if current_user.role == "STUDENT" and alert.student_id != current_user.student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view another student's alert.",
        )
    return serialize_alert(alert)
