import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

EMAIL_REGEX = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
SeverityLevel = Literal["SAFE", "WARNING", "CRITICAL"]


def _validate_non_empty(value: str, field_name: str, min_len: int = 2) -> str:
    cleaned = value.strip()
    if len(cleaned) < min_len:
        raise ValueError(f"{field_name} must be at least {min_len} characters long.")
    return cleaned


def _validate_email_format(value: str) -> str:
    cleaned = value.strip().lower()
    if not EMAIL_REGEX.match(cleaned):
        raise ValueError("Please provide a valid email address.")
    return cleaned


def _validate_section(value: str) -> str:
    cleaned = value.strip().upper()
    if not cleaned or len(cleaned) > 10 or not cleaned.isalnum():
        raise ValueError("Section must be 1 to 10 alphanumeric characters (e.g., A, B, C).")
    return cleaned


class StudentBase(BaseModel):
    """Shared validated attributes for a student record."""

    usn: str = Field(..., max_length=32, description="Unique University Seat Number")
    name: str = Field(..., max_length=120, description="Full name of the student")
    department: str = Field(..., max_length=100, description="Academic department")
    semester: int = Field(..., ge=1, le=8, description="Current semester (1-8)")
    section: str = Field(default="A", max_length=10, description="Class section (e.g., A, B)")
    email: str = Field(..., max_length=255, description="Institutional email address")

    @field_validator("usn")
    @classmethod
    def validate_usn(cls, value: str) -> str:
        cleaned = _validate_non_empty(value, "USN", min_len=3).upper()
        if " " in cleaned:
            raise ValueError("USN cannot contain spaces.")
        return cleaned

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _validate_non_empty(value, "Name", min_len=2)

    @field_validator("department")
    @classmethod
    def validate_department(cls, value: str) -> str:
        return _validate_non_empty(value, "Department", min_len=2)

    @field_validator("section")
    @classmethod
    def validate_section(cls, value: str) -> str:
        return _validate_section(value)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return _validate_email_format(value)


class StudentCreate(StudentBase):
    """Payload to enroll a new student."""


class StudentUpdate(BaseModel):
    """Payload to update an existing student profile."""

    usn: str | None = Field(default=None, max_length=32)
    name: str | None = Field(default=None, max_length=120)
    department: str | None = Field(default=None, max_length=100)
    semester: int | None = Field(default=None, ge=1, le=8)
    section: str | None = Field(default=None, max_length=10)
    email: str | None = Field(default=None, max_length=255)

    @field_validator("usn")
    @classmethod
    def validate_usn(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _validate_non_empty(value, "USN", min_len=3).upper()
        if " " in cleaned:
            raise ValueError("USN cannot contain spaces.")
        return cleaned

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_non_empty(value, "Name", min_len=2)

    @field_validator("department")
    @classmethod
    def validate_department(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_non_empty(value, "Department", min_len=2)

    @field_validator("section")
    @classmethod
    def validate_section(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_section(value)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_email_format(value)


class StudentResponse(BaseModel):
    """API representation of a student with computed attendance summary."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    usn: str
    name: str
    department: str
    semester: int
    section: str = "A"
    email: str
    created_at: datetime
    classes_attended: int = 0
    total_classes: int = 0
    attendance_percentage: float = 0.0
    severity: SeverityLevel = "SAFE"
