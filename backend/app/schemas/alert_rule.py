from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AlertRuleUpdate(BaseModel):
    """Payload for updating attendance alert thresholds."""

    safe_threshold: float = Field(..., gt=0, le=100)
    warning_threshold: float = Field(..., gt=0, lt=100)
    critical_threshold: float = Field(..., ge=0, lt=100)
    enabled: bool = True

    @model_validator(mode="after")
    def validate_threshold_ordering(self) -> "AlertRuleUpdate":
        if self.warning_threshold >= self.safe_threshold:
            raise ValueError(
                "Warning threshold must be strictly lower than the safe threshold."
            )
        if self.critical_threshold >= self.warning_threshold:
            raise ValueError(
                "Critical threshold must be strictly lower than the warning threshold."
            )
        return self


class AlertRuleResponse(BaseModel):
    """API representation of the active alert rule settings."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    safe_threshold: float
    warning_threshold: float
    critical_threshold: float
    enabled: bool
    updated_at: datetime
