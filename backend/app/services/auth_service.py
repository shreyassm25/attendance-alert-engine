import math

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.security import (
    create_signed_session_token,
    hash_password,
    hash_session_token,
    verify_password,
)
from app.models.student import Student
from app.models.user import User
from app.models.user_session import UserSession
from app.schemas.auth import (
    AuthTokenResponse,
    FacultyAccountCreate,
    StudentAccountCreate,
    StudentImprovementGuidance,
    UserResponse,
)


def serialize_user(user: User) -> UserResponse:
    """Serialize a User ORM object without exposing password hashes."""
    student = user.student
    return UserResponse(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        role=user.role,  # type: ignore[arg-type]
        student_id=user.student_id,
        student_usn=student.usn if student else None,
        department=student.department if student else None,
        semester=student.semester if student else None,
        is_active=user.is_active,
        created_at=user.created_at,
    )


def needs_initial_faculty_setup(db: Session) -> bool:
    """Return True only when zero faculty accounts exist in the database."""
    count = (
        db.query(func.count(User.id))
        .filter(User.role == "FACULTY")
        .scalar()
        or 0
    )
    return count == 0


def _issue_session_response(
    db: Session,
    user: User,
    remember_me: bool,
) -> AuthTokenResponse:
    token, session_id, expires_at = create_signed_session_token(
        user_id=user.id,
        role=user.role,
        remember_me=remember_me,
    )
    session = UserSession(
        session_id=session_id,
        user_id=user.id,
        token_hash=hash_session_token(token),
        expires_at=expires_at,
        revoked=False,
    )
    db.add(session)
    db.commit()
    db.refresh(user)
    return AuthTokenResponse(
        access_token=token,
        expires_at=expires_at,
        user=serialize_user(user),
    )


def authenticate_student(
    db: Session,
    identifier: str,
    password: str,
    remember_me: bool = False,
) -> AuthTokenResponse:
    """Authenticate a student via USN, username, or registered email."""
    ident_lower = identifier.strip().lower()
    ident_upper = identifier.strip().upper()

    user = (
        db.query(User)
        .options(joinedload(User.student))
        .outerjoin(Student, User.student_id == Student.id)
        .filter(
            User.role == "STUDENT",
            or_(
                User.email == ident_lower,
                User.username == ident_upper,
                Student.usn == ident_upper,
            ),
        )
        .first()
    )

    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid student USN/email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student account is inactive. Please contact faculty administration.",
        )
    return _issue_session_response(db, user, remember_me=remember_me)


def authenticate_faculty(
    db: Session,
    identifier: str,
    password: str,
    remember_me: bool = False,
) -> AuthTokenResponse:
    """Authenticate a faculty administrator via faculty email or faculty ID."""
    ident_lower = identifier.strip().lower()
    ident_upper = identifier.strip().upper()

    user = (
        db.query(User)
        .filter(
            User.role == "FACULTY",
            or_(
                User.email == ident_lower,
                User.username == ident_upper,
            ),
        )
        .first()
    )

    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid faculty email/ID or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty account is inactive. Please contact an administrator.",
        )
    return _issue_session_response(db, user, remember_me=remember_me)


def logout_session(db: Session, raw_token: str) -> None:
    """Invalidate the active session corresponding to the presented token."""
    token_hash = hash_session_token(raw_token)
    session = (
        db.query(UserSession)
        .filter(UserSession.token_hash == token_hash)
        .first()
    )
    if session is not None:
        session.revoked = True
        db.commit()


def create_faculty_account(
    db: Session,
    payload: FacultyAccountCreate,
) -> User:
    """Create a new faculty account while enforcing unique username and email."""
    existing = (
        db.query(User)
        .filter(
            or_(
                User.username == payload.username,
                User.email == payload.email,
            )
        )
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user account with this faculty ID or email already exists.",
        )

    user = User(
        username=payload.username,
        email=payload.email,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role="FACULTY",
        student_id=None,
        is_active=True,
    )
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user account with this faculty ID or email already exists.",
        ) from exc
    return user


def create_student_account(
    db: Session,
    payload: StudentAccountCreate,
) -> User:
    """Provision a student login account linked 1-to-1 to an existing Student record."""
    student = db.query(Student).filter(Student.id == payload.student_id).first()
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student with id {payload.student_id} not found.",
        )

    existing_link = (
        db.query(User).filter(User.student_id == student.id).first()
    )
    if existing_link is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Student '{student.usn}' already has a login account.",
        )

    username = (payload.username or student.usn).strip().upper()
    email = (payload.email or student.email).strip().lower()

    duplicate = (
        db.query(User)
        .filter(or_(User.username == username, User.email == email))
        .first()
    )
    if duplicate is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user account with this username or email already exists.",
        )

    user = User(
        username=username,
        email=email,
        full_name=student.name,
        password_hash=hash_password(payload.password),
        role="STUDENT",
        student_id=student.id,
        is_active=True,
    )
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Unable to link student account due to duplicate credentials.",
        ) from exc
    user.student = student
    return user


def update_user_active_status(
    db: Session,
    target_user_id: int,
    is_active: bool,
    acting_user_id: int,
) -> User:
    """Activate or deactivate an account and revoke active sessions if deactivated."""
    if target_user_id == acting_user_id and not is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own active faculty account.",
        )

    user = (
        db.query(User)
        .options(joinedload(User.student))
        .filter(User.id == target_user_id)
        .first()
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with id {target_user_id} not found.",
        )

    user.is_active = is_active
    if not is_active:
        db.query(UserSession).filter(
            UserSession.user_id == user.id,
            UserSession.revoked.is_(False),
        ).update({"revoked": True})

    db.commit()
    db.refresh(user)
    return user


def compute_classes_needed(
    classes_attended: int,
    total_classes: int,
    target_percentage: float,
) -> int:
    """Calculate minimum consecutive attended classes needed to reach target_percentage."""
    if target_percentage <= 0:
        return 0
    if total_classes == 0:
        return 1
    current_pct = (classes_attended / total_classes) * 100.0
    if current_pct >= target_percentage:
        return 0
    if target_percentage >= 100.0:
        return 0
    target_ratio = target_percentage / 100.0
    # Solve (attended + x) / (total + x) >= target_ratio
    numerator = target_ratio * total_classes - classes_attended
    denominator = 1.0 - target_ratio
    return max(0, math.ceil(numerator / denominator))


def build_student_improvement_guidance(
    classes_attended: int,
    total_classes: int,
    attendance_percentage: float,
    safe_threshold: float,
    warning_threshold: float,
    critical_threshold: float,
) -> StudentImprovementGuidance:
    """Generate personalized attendance recovery guidance for a student."""
    needed_safe = compute_classes_needed(
        classes_attended, total_classes, safe_threshold
    )
    needed_non_critical = compute_classes_needed(
        classes_attended, total_classes, critical_threshold
    )
    is_safe = total_classes > 0 and attendance_percentage >= safe_threshold

    if total_classes == 0:
        msg = (
            f"No classes recorded yet. Maintain at least {safe_threshold:.0f}% "
            "attendance once sessions begin."
        )
    elif is_safe:
        msg = (
            f"You are meeting the {safe_threshold:.0f}% safe attendance requirement. "
            "Keep attending classes consistently to stay in good standing."
        )
    elif attendance_percentage < critical_threshold:
        msg = (
            f"Critical shortage: attend the next {needed_non_critical} consecutive "
            f"class(es) to rise above {critical_threshold:.0f}%, and {needed_safe} "
            f"consecutive class(es) to reach the {safe_threshold:.0f}% safe threshold."
        )
    else:
        msg = (
            f"Warning zone: attend the next {needed_safe} consecutive class(es) "
            f"without absences to reach the {safe_threshold:.0f}% safe threshold."
        )

    return StudentImprovementGuidance(
        safe_threshold=safe_threshold,
        warning_threshold=warning_threshold,
        critical_threshold=critical_threshold,
        is_meeting_safe_threshold=is_safe,
        classes_needed_for_safe=needed_safe,
        classes_needed_for_non_critical=needed_non_critical,
        guidance_message=msg,
    )
