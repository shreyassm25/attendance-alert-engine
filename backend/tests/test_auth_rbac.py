from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.security import hash_password, hash_session_token
from app.database import Base, get_db
from app.main import app
from app.models.attendance import Attendance
from app.models.student import Student
from app.models.user import User
from app.models.user_session import UserSession
from app.services.alert_service import get_or_create_active_rule
from app.services.rule_engine import evaluate_student_alerts


@pytest.fixture()
def auth_env(tmp_path: Path) -> Generator[dict, None, None]:
    """Isolated SQLite database seeded with 1 faculty, 2 active students, and 1 inactive student."""
    db_path = tmp_path / "auth_rbac_test.db"
    test_engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(test_engine, "connect")
    def _fk_on(dbapi_conn, _conn_record) -> None:
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    with TestingSession() as db:
        rule = get_or_create_active_rule(db)

        s1 = Student(
            usn="1MS23CS001",
            name="Aarav Sharma",
            department="Computer Science",
            semester=5,
            email="aarav@college.edu",
        )
        s2 = Student(
            usn="1MS23CS002",
            name="Diya Nair",
            department="Computer Science",
            semester=5,
            email="diya@college.edu",
        )
        s3 = Student(
            usn="1MS23CS003",
            name="Inactive Student",
            department="Computer Science",
            semester=5,
            email="inactive.stu@college.edu",
        )
        db.add_all([s1, s2, s3])
        db.flush()

        db.add_all(
            [
                Attendance(
                    student_id=s1.id,
                    subject="DBMS",
                    total_classes=40,
                    classes_attended=28,  # 70% -> WARNING alert
                ),
                Attendance(
                    student_id=s2.id,
                    subject="OS",
                    total_classes=40,
                    classes_attended=20,  # 50% -> CRITICAL alert
                ),
            ]
        )
        db.flush()
        evaluate_student_alerts(db, s1.id, rule=rule, commit=False)
        evaluate_student_alerts(db, s2.id, rule=rule, commit=False)

        faculty = User(
            username="FAC001",
            email="faculty@college.edu",
            full_name="Dr. Anjali Rao",
            password_hash=hash_password("FacultyPass#1"),
            role="FACULTY",
            student_id=None,
            is_active=True,
        )
        inactive_faculty = User(
            username="FAC999",
            email="inactive.fac@college.edu",
            full_name="Disabled Faculty",
            password_hash=hash_password("FacultyPass#2"),
            role="FACULTY",
            student_id=None,
            is_active=False,
        )
        u1 = User(
            username="1MS23CS001",
            email="aarav@college.edu",
            full_name="Aarav Sharma",
            password_hash=hash_password("StudentPass#1"),
            role="STUDENT",
            student_id=s1.id,
            is_active=True,
        )
        u2 = User(
            username="1MS23CS002",
            email="diya@college.edu",
            full_name="Diya Nair",
            password_hash=hash_password("StudentPass#2"),
            role="STUDENT",
            student_id=s2.id,
            is_active=True,
        )
        u3 = User(
            username="1MS23CS003",
            email="inactive.stu@college.edu",
            full_name="Inactive Student",
            password_hash=hash_password("StudentPass#3"),
            role="STUDENT",
            student_id=s3.id,
            is_active=False,
        )
        db.add_all([faculty, inactive_faculty, u1, u2, u3])
        db.commit()

        ids = {
            "s1_id": s1.id,
            "s2_id": s2.id,
            "u1_id": u1.id,
            "u2_id": u2.id,
        }

    def override_get_db() -> Generator:
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app, raise_server_exceptions=False) as client:
        yield {
            "client": client,
            "Session": TestingSession,
            **ids,
        }
    app.dependency_overrides.clear()
    test_engine.dispose()


def _login_student(client: TestClient, identifier: str, password: str) -> str:
    res = client.post(
        "/api/auth/student/login",
        json={"identifier": identifier, "password": password},
    )
    assert res.status_code == 200
    return res.json()["access_token"]


def _login_faculty(client: TestClient, identifier: str, password: str) -> str:
    res = client.post(
        "/api/auth/faculty/login",
        json={"identifier": identifier, "password": password},
    )
    assert res.status_code == 200
    return res.json()["access_token"]


def test_student_and_faculty_login_and_invalid_credentials(auth_env: dict) -> None:
    """Scenarios 1, 2, 3: Student login, Faculty login, and invalid credentials rejection."""
    client: TestClient = auth_env["client"]

    # 1. Student logs in via USN and via email
    s_res_usn = client.post(
        "/api/auth/student/login",
        json={"identifier": "1ms23cs001", "password": "StudentPass#1"},
    )
    assert s_res_usn.status_code == 200
    assert s_res_usn.json()["user"]["role"] == "STUDENT"
    assert s_res_usn.json()["user"]["student_id"] == auth_env["s1_id"]

    s_res_email = client.post(
        "/api/auth/student/login",
        json={"identifier": "aarav@college.edu", "password": "StudentPass#1"},
    )
    assert s_res_email.status_code == 200

    # 2. Faculty logs in via email and via faculty ID
    f_res = client.post(
        "/api/auth/faculty/login",
        json={"identifier": "faculty@college.edu", "password": "FacultyPass#1"},
    )
    assert f_res.status_code == 200
    assert f_res.json()["user"]["role"] == "FACULTY"
    assert f_res.json()["user"]["student_id"] is None

    f_res_id = client.post(
        "/api/auth/faculty/login",
        json={"identifier": "FAC001", "password": "FacultyPass#1"},
    )
    assert f_res_id.status_code == 200

    # 3. Invalid credentials & cross-portal logins rejected
    assert (
        client.post(
            "/api/auth/student/login",
            json={"identifier": "1MS23CS001", "password": "WrongPassword"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/faculty/login",
            json={"identifier": "faculty@college.edu", "password": "WrongPassword"},
        ).status_code
        == 401
    )
    # Faculty cannot log in through Student portal and vice versa
    assert (
        client.post(
            "/api/auth/student/login",
            json={"identifier": "faculty@college.edu", "password": "FacultyPass#1"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/faculty/login",
            json={"identifier": "aarav@college.edu", "password": "StudentPass#1"},
        ).status_code
        == 401
    )


def test_student_data_isolation_and_rbac(auth_env: dict) -> None:
    """Scenarios 4, 5, 6, 7, 8: Student sees only own data & cannot access faculty/other-student APIs."""
    client: TestClient = auth_env["client"]
    s1_token = _login_student(client, "1MS23CS001", "StudentPass#1")
    s1_headers = {"Authorization": f"Bearer {s1_token}"}

    # Unauthenticated access rejected
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/students").status_code == 401
    assert client.get("/api/student/me/dashboard").status_code == 401

    # 4. Student can view own dashboard, attendance, alerts, and personal CSV report
    dash = client.get("/api/student/me/dashboard", headers=s1_headers)
    assert dash.status_code == 200
    assert dash.json()["usn"] == "1MS23CS001"
    assert dash.json()["attendance_percentage"] == 70.0
    assert len(dash.json()["subject_attendance"]) == 1
    assert len(dash.json()["alerts"]) == 1

    own_att = client.get(
        f"/api/attendance/student/{auth_env['s1_id']}", headers=s1_headers
    )
    assert own_att.status_code == 200
    assert len(own_att.json()) == 1

    own_csv = client.get("/api/student/me/report/export", headers=s1_headers)
    assert own_csv.status_code == 200
    assert "1MS23CS001" in own_csv.text
    assert "1MS23CS002" not in own_csv.text

    # 5. Student CANNOT view another student's attendance, profile, or alerts via URL/ID manipulation
    assert (
        client.get(
            f"/api/attendance/student/{auth_env['s2_id']}", headers=s1_headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/students/{auth_env['s2_id']}", headers=s1_headers
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/alerts/student/{auth_env['s2_id']}", headers=s1_headers
        ).status_code
        == 403
    )

    # 6. Student CANNOT mark/update/delete attendance or create/delete students
    assert (
        client.post(
            "/api/attendance",
            headers=s1_headers,
            json={
                "student_id": auth_env["s1_id"],
                "subject": "DBMS",
                "total_classes": 40,
                "classes_attended": 40,
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/students",
            headers=s1_headers,
            json={
                "usn": "1MS23CS999",
                "name": "Hack",
                "department": "Computer Science",
                "semester": 5,
                "email": "hack@college.edu",
            },
        ).status_code
        == 403
    )

    # 7. Student CANNOT view or change alert rules
    assert client.get("/api/settings/rules", headers=s1_headers).status_code == 403
    assert (
        client.put(
            "/api/settings/rules",
            headers=s1_headers,
            json={
                "safe_threshold": 50.0,
                "warning_threshold": 40.0,
                "critical_threshold": 30.0,
                "enabled": True,
            },
        ).status_code
        == 403
    )

    # 8. Student CANNOT access faculty dashboard, alerts, reports, or account management
    assert client.get("/api/dashboard/summary", headers=s1_headers).status_code == 403
    assert client.get("/api/students", headers=s1_headers).status_code == 403
    assert client.get("/api/attendance", headers=s1_headers).status_code == 403
    assert client.get("/api/alerts", headers=s1_headers).status_code == 403
    assert client.get("/api/alerts/summary", headers=s1_headers).status_code == 403
    assert client.get("/api/reports/students", headers=s1_headers).status_code == 403
    assert client.get("/api/auth/users", headers=s1_headers).status_code == 403


def test_faculty_full_access_and_account_provisioning(auth_env: dict) -> None:
    """Scenarios 9, 10, 11, 12 + protected account provisioning."""
    client: TestClient = auth_env["client"]
    fac_token = _login_faculty(client, "faculty@college.edu", "FacultyPass#1")
    fac_headers = {"Authorization": f"Bearer {fac_token}"}

    # 9. Faculty can view all students
    students = client.get("/api/students", headers=fac_headers)
    assert students.status_code == 200
    assert len(students.json()) == 3

    # 10. Faculty can mark and update attendance
    att_create = client.post(
        "/api/attendance",
        headers=fac_headers,
        json={
            "student_id": auth_env["s1_id"],
            "subject": "Algorithms",
            "total_classes": 20,
            "classes_attended": 18,
        },
    )
    assert att_create.status_code == 201
    att_id = att_create.json()["id"]
    att_update = client.put(
        f"/api/attendance/{att_id}",
        headers=fac_headers,
        json={"classes_attended": 19},
    )
    assert att_update.status_code == 200

    # 11. Faculty can view all alerts
    alerts = client.get("/api/alerts", headers=fac_headers)
    assert alerts.status_code == 200
    assert len(alerts.json()) >= 2

    # 12. Faculty can modify alert rules
    rules_upd = client.put(
        "/api/settings/rules",
        headers=fac_headers,
        json={
            "safe_threshold": 80.0,
            "warning_threshold": 70.0,
            "critical_threshold": 60.0,
            "enabled": True,
        },
    )
    assert rules_upd.status_code == 200
    assert rules_upd.json()["safe_threshold"] == 80.0

    # Protected one-time setup cannot be used publicly once faculty exists
    assert (
        client.post(
            "/api/auth/setup",
            json={
                "username": "ROGUE",
                "email": "rogue@college.edu",
                "full_name": "Rogue User",
                "password": "RoguePassword1",
            },
        ).status_code
        == 403
    )

    # Faculty can create a new student and link a student account
    new_stu = client.post(
        "/api/students",
        headers=fac_headers,
        json={
            "usn": "1MS23CS055",
            "name": "New Enrolled",
            "department": "Computer Science",
            "semester": 5,
            "email": "new.enrolled@college.edu",
        },
    )
    assert new_stu.status_code == 201
    new_sid = new_stu.json()["id"]

    stu_acct = client.post(
        "/api/auth/users/student",
        headers=fac_headers,
        json={"student_id": new_sid, "password": "NewStudent#123"},
    )
    assert stu_acct.status_code == 201
    assert stu_acct.json()["role"] == "STUDENT"
    assert stu_acct.json()["student_id"] == new_sid

    # Duplicate student account link rejected
    assert (
        client.post(
            "/api/auth/users/student",
            headers=fac_headers,
            json={"student_id": new_sid, "password": "NewStudent#123"},
        ).status_code
        == 409
    )


def test_session_expiration_logout_and_inactive_accounts(auth_env: dict) -> None:
    """Scenarios 13, 14, 15: Expired sessions rejected, logout invalidates session, inactive accounts blocked."""
    client: TestClient = auth_env["client"]
    SessionLocal = auth_env["Session"]

    # 13. Expired session is rejected
    s1_token = _login_student(client, "1MS23CS001", "StudentPass#1")
    with SessionLocal() as db:
        sess = (
            db.query(UserSession)
            .filter(UserSession.token_hash == hash_session_token(s1_token))
            .first()
        )
        assert sess is not None
        sess.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()

    assert (
        client.get("/api/auth/me", headers={"Authorization": f"Bearer {s1_token}"}).status_code
        == 401
    )

    # 14. Logout invalidates active session immediately
    fac_token = _login_faculty(client, "faculty@college.edu", "FacultyPass#1")
    fac_headers = {"Authorization": f"Bearer {fac_token}"}
    assert client.get("/api/auth/me", headers=fac_headers).status_code == 200
    assert client.post("/api/auth/logout", headers=fac_headers).status_code == 204
    assert client.get("/api/auth/me", headers=fac_headers).status_code == 401
    assert client.get("/api/students", headers=fac_headers).status_code == 401

    # 15. Inactive student and inactive faculty accounts cannot log in
    assert (
        client.post(
            "/api/auth/student/login",
            json={"identifier": "1MS23CS003", "password": "StudentPass#3"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/auth/faculty/login",
            json={"identifier": "inactive.fac@college.edu", "password": "FacultyPass#2"},
        ).status_code
        == 403
    )

    # Deactivating an active account revokes its live session immediately
    live_s2_token = _login_student(client, "1MS23CS002", "StudentPass#2")
    assert (
        client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {live_s2_token}"}
        ).status_code
        == 200
    )
    new_fac_token = _login_faculty(client, "faculty@college.edu", "FacultyPass#1")
    deact = client.patch(
        f"/api/auth/users/{auth_env['u2_id']}/status",
        headers={"Authorization": f"Bearer {new_fac_token}"},
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False

    assert (
        client.get(
            "/api/auth/me", headers={"Authorization": f"Bearer {live_s2_token}"}
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/student/login",
            json={"identifier": "1MS23CS002", "password": "StudentPass#2"},
        ).status_code
        == 403
    )
