from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.database import SessionLocal, init_db
from app.routers import (
    alerts_router,
    attendance_router,
    auth_router,
    dashboard_router,
    reports_router,
    settings_router,
    student_portal_router,
    students_router,
)
from app.utils.seed import seed_initial_data

logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite schema and default seed records on application startup."""
    init_db()
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    description="Rule-Based Alert Engine for Attendance-Shortage Warnings",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_exception_handler(
    _request: Request,
    exc: SQLAlchemyError,
) -> JSONResponse:
    """Return a sanitized error response for unexpected database exceptions."""
    logger.exception("Database operation failed: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "A database error occurred. Please try again later."},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(
    _request: Request,
    exc: Exception,
) -> JSONResponse:
    """Prevent internal server details or stack traces from leaking to clients."""
    logger.exception("Unhandled server exception: %s", exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected internal server error occurred."},
    )


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Basic health endpoint to verify backend startup and configuration."""
    return {
        "status": "ok",
        "app": settings.app_name,
        "environment": settings.app_env,
    }


app.include_router(auth_router)
app.include_router(student_portal_router)
app.include_router(students_router)
app.include_router(attendance_router)
app.include_router(alerts_router)
app.include_router(settings_router)
app.include_router(dashboard_router)
app.include_router(reports_router)
