from app.routers.alerts import router as alerts_router
from app.routers.attendance import router as attendance_router
from app.routers.auth import router as auth_router
from app.routers.reports import dashboard_router, router as reports_router
from app.routers.settings import router as settings_router
from app.routers.student_portal import router as student_portal_router
from app.routers.students import router as students_router

__all__ = [
    "alerts_router",
    "attendance_router",
    "auth_router",
    "dashboard_router",
    "reports_router",
    "settings_router",
    "student_portal_router",
    "students_router",
]
