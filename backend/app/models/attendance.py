from datetime import date, datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Subject(Base):
    """Academic subject catalog entry scoped to a department."""

    __tablename__ = "subjects"
    __table_args__ = (
        UniqueConstraint("department", "name", name="uq_subjects_department_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    department: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    semester: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )


class Attendance(Base):
    """Subject-level attendance summary record for a student."""

    __tablename__ = "attendance"
    __table_args__ = (
        CheckConstraint("total_classes > 0", name="ck_attendance_total_positive"),
        CheckConstraint("classes_attended >= 0", name="ck_attendance_attended_non_negative"),
        CheckConstraint("classes_attended <= total_classes", name="ck_attendance_attended_lte_total"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    subject: Mapped[str] = mapped_column(String(120), nullable=False)
    total_classes: Mapped[int] = mapped_column(Integer, nullable=False)
    classes_attended: Mapped[int] = mapped_column(Integer, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
        nullable=False,
    )

    student = relationship("Student", back_populates="attendance_records")


class AttendanceSession(Base):
    """Class-wise bulk attendance session submitted by an authorized faculty member."""

    __tablename__ = "attendance_sessions"
    __table_args__ = (
        CheckConstraint(
            "semester >= 1 AND semester <= 8",
            name="ck_attendance_sessions_semester_range",
        ),
        UniqueConstraint(
            "department",
            "semester",
            "section",
            "subject",
            "attendance_date",
            name="uq_attendance_session_class_subject_date",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    department: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    semester: Mapped[int] = mapped_column(Integer, nullable=False)
    section: Mapped[str] = mapped_column(String(10), nullable=False)
    subject: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    attendance_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    faculty_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
        nullable=False,
    )

    faculty = relationship("User")
    records = relationship(
        "StudentAttendance",
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class StudentAttendance(Base):
    """Per-student attendance mark within a class attendance session."""

    __tablename__ = "student_attendance"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PRESENT', 'ABSENT')",
            name="ck_student_attendance_status",
        ),
        UniqueConstraint(
            "session_id",
            "student_id",
            name="uq_student_attendance_session_student",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    session_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("attendance_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    student_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(String(10), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
        nullable=False,
    )

    session = relationship("AttendanceSession", back_populates="records")
    student = relationship("Student", back_populates="session_attendance_records")
