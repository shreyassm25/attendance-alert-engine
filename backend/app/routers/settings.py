from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import require_faculty
from app.database import get_db
from app.models.user import User
from app.schemas.alert_rule import AlertRuleResponse, AlertRuleUpdate
from app.services.alert_service import get_or_create_active_rule, update_alert_rule

router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("/rules", response_model=AlertRuleResponse)
def get_alert_rules(
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AlertRuleResponse:
    """Return the active attendance alert threshold configuration (faculty only)."""
    rule = get_or_create_active_rule(db)
    return AlertRuleResponse.model_validate(rule)


@router.put("/rules", response_model=AlertRuleResponse)
def update_alert_rules(
    payload: AlertRuleUpdate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> AlertRuleResponse:
    """Update attendance alert threshold rules (faculty only)."""
    rule = update_alert_rule(db, payload)
    return AlertRuleResponse.model_validate(rule)
