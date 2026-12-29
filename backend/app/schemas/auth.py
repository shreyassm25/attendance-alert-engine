from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.alert import AlertResponse, AlertSeverity
from app.schemas.attendance import AttendanceResponse
from app.schemas.student import EMAIL_REGEX

UserRole = Literal["STUDENT", "FACULTY"]


class LoginRequest(BaseModel):
    """Credentials payload for Student or Faculty portal login."""

    identifier: str = Field(..., min_length=2, max_length=255)
    password: str = Field(..., min_length=1, max_length=256)
    remember_me: bool = False

    @field_validator("identifier")
    @classmethod
    def clean_identifier(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Please enter your login identifier.")
        return cleaned


class UserResponse(BaseModel):
    """Authenticated user account payload (never exposes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    full_name: str
    role: UserRole
    student_id: int | None = None
    student_usn: str | None = None
    department: str | None = None
    semester: int | None = None
    is_active: bool
    created_at: datetime


class AuthTokenResponse(BaseModel):
    """Successful login response with signed session token."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: datetime
    user: UserResponse


class SetupStatusResponse(BaseModel):
    """Indicates whether initial faculty account setup is required."""

    needs_initial_faculty_setup: bool


class InitialFacultySetupRequest(BaseModel):
    """One-time initial faculty setup payload when zero faculty accounts exist."""

    username: str = Field(..., min_length=3, max_length=64)
    email: str = Field(..., max_length=255)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if " " in cleaned or len(cleaned) < 3:
            raise ValueError("Faculty ID must be at least 3 characters without spaces.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Please provide a valid email address.")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned


class FacultyAccountCreate(InitialFacultySetupRequest):
    """Faculty-only payload to create another faculty account."""


class StudentAccountCreate(BaseModel):
    """Faculty-only payload to provision a login account for an existing student."""

    student_id: int = Field(..., gt=0)
    username: str | None = Field(default=None, min_length=3, max_length=64)
    email: str | None = Field(default=None, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().upper()
        if " " in cleaned or len(cleaned) < 3:
            raise ValueError("Username must be at least 3 characters without spaces.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Please provide a valid email address.")
        return cleaned


class UserStatusUpdate(BaseModel):
    """Payload to activate or deactivate an existing account."""

    is_active: bool


class StudentImprovementGuidance(BaseModel):
    """Actionable attendance improvement guidance for an individual student."""

    safe_threshold: float
    warning_threshold: float
    critical_threshold: float
    is_meeting_safe_threshold: bool
    classes_needed_for_safe: int
    classes_needed_for_non_critical: int
    guidance_message: str


class StudentPortalDashboardResponse(BaseModel):
    """Strictly scoped dashboard payload for the logged-in student only."""

    student_id: int
    usn: str
    name: str
    email: str
    department: str
    semester: int
    classes_attended: int
    total_classes: int
    attendance_percentage: float
    severity: AlertSeverity
    subject_attendance: list[AttendanceResponse]
    alerts: list[AlertResponse]
    improvement: StudentImprovementGuidance
