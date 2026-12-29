from collections.abc import Generator
from typing import Any

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

connect_args: dict[str, Any] = {}
if settings.database_url.startswith("sqlite"):
    connect_args["check_same_thread"] = False

engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    echo=False,
)

if settings.database_url.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection: Any, _connection_record: Any) -> None:
        """Ensure SQLite enforces foreign key constraints on every connection."""
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped SQLAlchemy session and ensure cleanup after request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _migrate_sqlite_columns() -> None:
    """Safely add new columns to existing SQLite tables if upgrading in place."""
    if not settings.database_url.startswith("sqlite"):
        return

    with engine.begin() as conn:
        student_rows = conn.execute(text("PRAGMA table_info(students)")).fetchall()
        student_cols = {row[1] for row in student_rows}
        if student_cols and "section" not in student_cols:
            conn.execute(
                text(
                    "ALTER TABLE students ADD COLUMN section VARCHAR(10) NOT NULL DEFAULT 'A'"
                )
            )

        rows = conn.execute(text("PRAGMA table_info(alerts)")).fetchall()
        existing_cols = {row[1] for row in rows}
        if not existing_cols:
            return

        if "previous_severity" not in existing_cols:
            conn.execute(text("ALTER TABLE alerts ADD COLUMN previous_severity VARCHAR(20)"))
        if "triggered_rule_id" not in existing_cols:
            conn.execute(
                text(
                    "ALTER TABLE alerts ADD COLUMN triggered_rule_id VARCHAR(20) NOT NULL DEFAULT 'R002'"
                )
            )
            conn.execute(
                text(
                    "UPDATE alerts SET triggered_rule_id = CASE severity "
                    "WHEN 'SAFE' THEN 'R001' "
                    "WHEN 'WARNING' THEN 'R002' "
                    "WHEN 'CRITICAL' THEN 'R003' "
                    "ELSE 'R002' END"
                )
            )

        # Ensure existing alert_rules rows satisfy strict critical < warning < safe ordering.
        rule_rows = conn.execute(
            text(
                "SELECT id, safe_threshold, warning_threshold, critical_threshold FROM alert_rules"
            )
        ).fetchall()
        for rule_id, safe_val, warn_val, crit_val in rule_rows:
            if crit_val >= warn_val or warn_val >= safe_val:
                normalized_warn = round((safe_val + crit_val) / 2.0, 2)
                if crit_val < normalized_warn < safe_val:
                    conn.execute(
                        text(
                            "UPDATE alert_rules SET warning_threshold = :warn WHERE id = :id"
                        ),
                        {"warn": normalized_warn, "id": rule_id},
                    )


def init_db() -> None:
    """Create all database tables and apply lightweight SQLite column migrations."""
    # Import models so Base.metadata registers every table before create_all.
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _migrate_sqlite_columns()
