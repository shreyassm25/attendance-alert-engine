from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Student(Base):
    """Student entity monitored by the attendance alert engine."""

    __tablename__ = "students"
    __table_args__ = (
        CheckConstraint("semester >= 1 AND semester <= 8", name="ck_students_semester_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    usn: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    department: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    semester: Mapped[int] = mapped_column(Integer, nullable=False)
    section: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        default="A",
        server_default="A",
        index=True,
    )
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )

    attendance_records = relationship(
        "Attendance",
        back_populates="student",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    session_attendance_records = relationship(
        "StudentAttendance",
        back_populates="student",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    alerts = relationship(
        "Alert",
        back_populates="student",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    user_account = relationship(
        "User",
        back_populates="student",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
