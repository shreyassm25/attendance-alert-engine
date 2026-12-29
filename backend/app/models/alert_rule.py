from datetime import datetime, timezone

from sqlalchemy import Boolean, CheckConstraint, DateTime, Float, Integer
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class AlertRule(Base):
    """Configurable threshold rules for attendance alert classification."""

    __tablename__ = "alert_rules"
    __table_args__ = (
        CheckConstraint(
            "safe_threshold > 0 AND safe_threshold <= 100",
            name="ck_rules_safe_range",
        ),
        CheckConstraint(
            "warning_threshold > 0 AND warning_threshold < safe_threshold",
            name="ck_rules_warning_lt_safe",
        ),
        CheckConstraint(
            "critical_threshold >= 0 AND critical_threshold < warning_threshold",
            name="ck_rules_critical_lt_warning",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    safe_threshold: Mapped[float] = mapped_column(Float, default=75.0, nullable=False)
    warning_threshold: Mapped[float] = mapped_column(Float, default=70.0, nullable=False)
    critical_threshold: Mapped[float] = mapped_column(Float, default=65.0, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
        nullable=False,
    )
