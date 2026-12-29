from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.alert import AlertSeverity

AttendanceMarkStatus = Literal["PRESENT", "ABSENT"]


def _clean_text(value: str, field_name: str, min_len: int = 2) -> str:
    cleaned = value.strip()
    if len(cleaned) < min_len:
        raise ValueError(f"{field_name} must be at least {min_len} characters long.")
    return cleaned


def _clean_section(value: str) -> str:
    cleaned = value.strip().upper()
    if not cleaned or len(cleaned) > 10 or not cleaned.isalnum():
        raise ValueError("Section must be 1 to 10 alphanumeric characters (e.g., A, B, C).")
    return cleaned


class AttendanceBase(BaseModel):
    """Shared validated attributes for a subject attendance record."""

    student_id: int = Field(..., gt=0, description="ID of the enrolled student")
    subject: str = Field(..., max_length=120, description="Subject or course name")
    total_classes: int = Field(..., gt=0, description="Total classes conducted (> 0)")
    classes_attended: int = Field(..., ge=0, description="Classes attended (>= 0)")

    @field_validator("subject")
    @classmethod
    def validate_subject(cls, value: str) -> str:
        return _clean_text(value, "Subject", min_len=2)

    @model_validator(mode="after")
    def validate_attendance_bounds(self) -> "AttendanceBase":
        if self.classes_attended > self.total_classes:
            raise ValueError("Classes attended cannot exceed total classes.")
        return self


class AttendanceCreate(AttendanceBase):
    """Payload to create a subject attendance record."""


class AttendanceUpdate(BaseModel):
    """Payload to update an existing attendance record."""

    student_id: int | None = Field(default=None, gt=0)
    subject: str | None = Field(default=None, max_length=120)
    total_classes: int | None = Field(default=None, gt=0)
    classes_attended: int | None = Field(default=None, ge=0)

    @field_validator("subject")
    @classmethod
    def validate_subject(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _clean_text(value, "Subject", min_len=2)

    @model_validator(mode="after")
    def validate_attendance_bounds(self) -> "AttendanceUpdate":
        if (
            self.total_classes is not None
            and self.classes_attended is not None
            and self.classes_attended > self.total_classes
        ):
            raise ValueError("Classes attended cannot exceed total classes.")
        return self


class AttendanceResponse(BaseModel):
    """API representation of an attendance record with calculated percentage."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    student_id: int
    student_name: str
    student_usn: str
    department: str
    semester: int
    section: str = "A"
    subject: str
    total_classes: int
    classes_attended: int
    attendance_percentage: float
    updated_at: datetime


class AttendanceOptionsResponse(BaseModel):
    """Database-driven class & subject dropdown options for bulk attendance."""

    departments: list[str]
    semesters: list[int]
    sections: list[str]
    subjects: list[str]
    subjects_by_department: dict[str, list[str]]
    semesters_by_department: dict[str, list[int]]
    sections_by_class: dict[str, list[str]]


class BulkAttendanceRecordInput(BaseModel):
    """Single student attendance mark inside a bulk class submission."""

    model_config = ConfigDict(extra="forbid")

    student_id: int = Field(..., gt=0)
    status: AttendanceMarkStatus


class BulkAttendanceCreate(BaseModel):
    """Payload for submitting class-wise bulk attendance in one atomic transaction."""

    model_config = ConfigDict(extra="forbid")

    department: str = Field(..., max_length=100)
    semester: int = Field(..., ge=1, le=8)
    section: str = Field(..., max_length=10)
    subject: str = Field(..., max_length=120)
    attendance_date: date
    records: list[BulkAttendanceRecordInput] = Field(..., min_length=1)

    @field_validator("department")
    @classmethod
    def validate_department(cls, value: str) -> str:
        return _clean_text(value, "Department", min_len=2)

    @field_validator("section")
    @classmethod
    def validate_section(cls, value: str) -> str:
        return _clean_section(value)

    @field_validator("subject")
    @classmethod
    def validate_subject(cls, value: str) -> str:
        return _clean_text(value, "Subject", min_len=2)

    @field_validator("attendance_date")
    @classmethod
    def validate_attendance_date(cls, value: date) -> date:
        if value < date(2000, 1, 1):
            raise ValueError("Attendance date cannot be earlier than 2000-01-01.")
        if value > date.today():
            raise ValueError("Attendance date cannot be in the future.")
        return value

    @model_validator(mode="after")
    def validate_unique_students(self) -> "BulkAttendanceCreate":
        seen: set[int] = set()
        for item in self.records:
            if item.student_id in seen:
                raise ValueError(f"Duplicate student_id {item.student_id} in attendance records.")
            seen.add(item.student_id)
        return self


class AttendanceSessionUpdate(BaseModel):
    """Payload to update student attendance marks for an existing session."""

    model_config = ConfigDict(extra="forbid")

    records: list[BulkAttendanceRecordInput] = Field(..., min_length=1)

    @model_validator(mode="after")
    def validate_unique_students(self) -> "AttendanceSessionUpdate":
        seen: set[int] = set()
        for item in self.records:
            if item.student_id in seen:
                raise ValueError(f"Duplicate student_id {item.student_id} in attendance records.")
            seen.add(item.student_id)
        return self


class AttendanceSessionResponse(BaseModel):
    """Summary metadata for a submitted class attendance session."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    department: str
    semester: int
    section: str
    subject: str
    attendance_date: date
    faculty_id: int
    faculty_name: str
    total_students: int
    present_count: int
    absent_count: int
    attendance_rate: float
    created_at: datetime
    updated_at: datetime


class StudentAttendanceRecordResponse(BaseModel):
    """Per-student attendance entry within a class session with live student metrics."""

    id: int
    session_id: int
    student_id: int
    student_name: str
    student_usn: str
    department: str
    semester: int
    section: str
    status: AttendanceMarkStatus
    classes_attended: int
    total_classes: int
    attendance_percentage: float
    severity: AlertSeverity
    created_at: datetime
    updated_at: datetime


class AttendanceSessionDetailResponse(BaseModel):
    """Full class attendance session including all student-wise records."""

    session: AttendanceSessionResponse
    records: list[StudentAttendanceRecordResponse]


class BulkAttendanceResponse(BaseModel):
    """Response returned after atomic bulk attendance create or session edit."""

    session: AttendanceSessionResponse
    records: list[StudentAttendanceRecordResponse]
    alerts_evaluated: int
    alerts_created: int
    alerts_transitioned: int
    alerts_resolved: int
    message: str


class StudentSessionHistoryItem(BaseModel):
    """Read-only session attendance record for the logged-in student portal."""

    id: int
    session_id: int
    subject: str
    attendance_date: date
    department: str
    semester: int
    section: str
    status: AttendanceMarkStatus
    faculty_name: str
    updated_at: datetime
