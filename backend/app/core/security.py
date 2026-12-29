import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import secrets
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings, get_signing_secret
from app.database import get_db
from app.models.user import User
from app.models.user_session import UserSession

_password_hasher = PasswordHasher()
_bearer_scheme = HTTPBearer(auto_error=False)


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def ensure_utc(dt: datetime) -> datetime:
    """Normalize SQLite naive timestamps to UTC-aware datetimes."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored Argon2 hash."""
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def hash_session_token(raw_token: str) -> str:
    """Compute SHA-256 hex digest of a signed session token for DB lookup."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _b64_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64_decode(val: str) -> bytes:
    padding = "=" * (-len(val) % 4)
    return base64.urlsafe_b64decode(val + padding)


def create_signed_session_token(
    user_id: int,
    role: str,
    remember_me: bool = False,
) -> tuple[str, str, datetime]:
    """Create a cryptographically signed token and metadata for UserSession storage."""
    settings = get_settings()
    secret = get_signing_secret(settings).encode("utf-8")
    ttl_minutes = (
        settings.auth_remember_ttl_minutes
        if remember_me
        else settings.auth_token_ttl_minutes
    )
    now = utc_now()
    expires_at = now + timedelta(minutes=ttl_minutes)
    session_id = secrets.token_urlsafe(24)

    payload = {
        "sid": session_id,
        "uid": user_id,
        "role": role,
        "exp": int(expires_at.timestamp()),
        "iat": int(now.timestamp()),
    }
    payload_bytes = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    payload_b64 = _b64_encode(payload_bytes)
    sig = hmac.new(secret, payload_b64.encode("ascii"), hashlib.sha256).digest()
    token = f"{payload_b64}.{_b64_encode(sig)}"
    return token, session_id, expires_at


def decode_and_verify_token(token: str) -> dict[str, Any]:
    """Verify HMAC-SHA256 signature and expiration of a signed session token."""
    try:
        payload_b64, sig_b64 = token.split(".", 1)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc

    settings = get_settings()
    secret = get_signing_secret(settings).encode("utf-8")
    expected_sig = hmac.new(secret, payload_b64.encode("ascii"), hashlib.sha256).digest()

    try:
        provided_sig = _b64_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            raise ValueError("Signature mismatch")
        payload = json.loads(_b64_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or tampered authentication token.",
        ) from exc

    exp = payload.get("exp")
    if not isinstance(exp, int) or exp <= int(utc_now().timestamp()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired. Please log in again.",
        )
    return payload


def extract_bearer_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> str:
    """Require a Bearer token in the Authorization header."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return credentials.credentials


def require_authenticated_user(
    token: str = Depends(extract_bearer_token),
    db: Session = Depends(get_db),
) -> User:
    """Validate signed token + server-side UserSession + active User state."""
    payload = decode_and_verify_token(token)
    session_id = payload.get("sid")
    user_id = payload.get("uid")
    if not isinstance(session_id, str) or not isinstance(user_id, int):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication session.",
        )

    token_hash = hash_session_token(token)
    session = (
        db.query(UserSession)
        .filter(
            UserSession.session_id == session_id,
            UserSession.token_hash == token_hash,
            UserSession.user_id == user_id,
        )
        .first()
    )
    if session is None or session.revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is invalid or has been logged out.",
        )
    if ensure_utc(session.expires_at) <= utc_now():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired. Please log in again.",
        )

    user = (
        db.query(User)
        .options(joinedload(User.student))
        .filter(User.id == user_id)
        .first()
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated account no longer exists.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive. Please contact faculty administration.",
        )
    return user


def require_student(
    current_user: User = Depends(require_authenticated_user),
) -> User:
    """Ensure the authenticated user has the STUDENT role linked to a student record."""
    if current_user.role != "STUDENT" or current_user.student_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student portal access required.",
        )
    return current_user


def require_faculty(
    current_user: User = Depends(require_authenticated_user),
) -> User:
    """Ensure the authenticated user has the FACULTY administrative role."""
    if current_user.role != "FACULTY":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty privileges required for this operation.",
        )
    return current_user
