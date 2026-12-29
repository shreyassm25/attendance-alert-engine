from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.security import (
    extract_bearer_token,
    require_authenticated_user,
    require_faculty,
)
from app.database import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthTokenResponse,
    FacultyAccountCreate,
    InitialFacultySetupRequest,
    LoginRequest,
    SetupStatusResponse,
    StudentAccountCreate,
    UserResponse,
    UserStatusUpdate,
)
from app.services.auth_service import (
    authenticate_faculty,
    authenticate_student,
    create_faculty_account,
    create_student_account,
    logout_session,
    needs_initial_faculty_setup,
    serialize_user,
    update_user_active_status,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/student/login", response_model=AuthTokenResponse)
def student_login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Authenticate a student account using USN, username, or registered email."""
    return authenticate_student(
        db=db,
        identifier=payload.identifier,
        password=payload.password,
        remember_me=payload.remember_me,
    )


@router.post("/faculty/login", response_model=AuthTokenResponse)
def faculty_login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Authenticate a faculty account using faculty email or faculty ID."""
    return authenticate_faculty(
        db=db,
        identifier=payload.identifier,
        password=payload.password,
        remember_me=payload.remember_me,
    )


@router.get("/me", response_model=UserResponse)
def get_current_user_profile(
    current_user: User = Depends(require_authenticated_user),
) -> UserResponse:
    """Return the currently authenticated user's server-verified profile."""
    return serialize_user(current_user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    token: str = Depends(extract_bearer_token),
    _current_user: User = Depends(require_authenticated_user),
    db: Session = Depends(get_db),
) -> None:
    """Revoke the active server-side session for the current token."""
    logout_session(db, token)


@router.get("/setup-status", response_model=SetupStatusResponse)
def get_setup_status(db: Session = Depends(get_db)) -> SetupStatusResponse:
    """Report whether initial faculty setup is still needed."""
    return SetupStatusResponse(
        needs_initial_faculty_setup=needs_initial_faculty_setup(db)
    )


@router.post(
    "/setup",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def setup_initial_faculty(
    payload: InitialFacultySetupRequest,
    db: Session = Depends(get_db),
) -> UserResponse:
    """One-time initial faculty account creation; disabled once a faculty account exists."""
    if not needs_initial_faculty_setup(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Initial faculty setup is already complete. Contact an existing faculty administrator.",
        )
    user = create_faculty_account(db, payload)
    return serialize_user(user)


@router.get("/users", response_model=list[UserResponse])
def list_portal_accounts(
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[UserResponse]:
    """List all student and faculty accounts (faculty only)."""
    users = (
        db.query(User)
        .options(joinedload(User.student))
        .order_by(User.role.asc(), User.id.asc())
        .all()
    )
    return [serialize_user(user) for user in users]


@router.post(
    "/users/faculty",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def provision_faculty_account(
    payload: FacultyAccountCreate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Create a new faculty account (protected faculty-only endpoint)."""
    user = create_faculty_account(db, payload)
    return serialize_user(user)


@router.post(
    "/users/student",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def provision_student_account(
    payload: StudentAccountCreate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Create a student login account linked to an existing student record (faculty only)."""
    user = create_student_account(db, payload)
    return serialize_user(user)


@router.patch("/users/{user_id}/status", response_model=UserResponse)
def set_user_active_status(
    user_id: int,
    payload: UserStatusUpdate,
    faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Activate or deactivate a portal account (faculty only)."""
    user = update_user_active_status(
        db=db,
        target_user_id=user_id,
        is_active=payload.is_active,
        acting_user_id=faculty.id,
    )
    return serialize_user(user)
