from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Alert(Base):
    """Attendance shortage alert record and historical transition log."""

    __tablename__ = "alerts"
    __table_args__ = (
        CheckConstraint(
            "attendance_percentage >= 0 AND attendance_percentage <= 100",
            name="ck_alerts_pct_range",
        ),
        CheckConstraint(
            "severity IN ('SAFE', 'WARNING', 'CRITICAL')",
            name="ck_alerts_severity",
        ),
        CheckConstraint(
            "previous_severity IS NULL OR previous_severity IN ('SAFE', 'WARNING', 'CRITICAL')",
            name="ck_alerts_prev_severity",
        ),
        CheckConstraint(
            "status IN ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'ARCHIVED')",
            name="ck_alerts_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    attendance_percentage: Mapped[float] = mapped_column(Float, nullable=False)
    previous_severity: Mapped[str | None] = mapped_column(String(20), nullable=True)
    severity: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    triggered_rule_id: Mapped[str] = mapped_column(
        String(20), default="R002", nullable=False, index=True
    )
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(20), default="ACTIVE", nullable=False, index=True
    )

    student = relationship("Student", back_populates="alerts")
