from functools import lru_cache
import secrets

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "Rule-Based Attendance Alert Engine"
    app_env: str = "development"
    database_url: str = "sqlite:///./attendance_alerts.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    default_safe_threshold: float = 75.0
    default_warning_threshold: float = 70.0
    default_critical_threshold: float = 65.0
    seed_sample_data: bool = True

    # Authentication & session settings (loaded from environment; never hardcoded)
    auth_secret_key: str = ""
    auth_token_ttl_minutes: int = 720
    auth_remember_ttl_minutes: int = 10080

    # Optional environment-driven initial account setup for development/bootstrap
    initial_faculty_username: str | None = None
    initial_faculty_email: str | None = None
    initial_faculty_name: str | None = None
    initial_faculty_password: str | None = None
    dev_seed_student_password: str | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


_RUNTIME_FALLBACK_SECRET = secrets.token_urlsafe(32)


def get_signing_secret(settings: Settings) -> str:
    """Return configured signing secret or a process-local runtime fallback."""
    if settings.auth_secret_key and settings.auth_secret_key.strip():
        return settings.auth_secret_key.strip()
    if settings.app_env.lower() == "production":
        raise RuntimeError("AUTH_SECRET_KEY must be set in production environments.")
    return _RUNTIME_FALLBACK_SECRET


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
