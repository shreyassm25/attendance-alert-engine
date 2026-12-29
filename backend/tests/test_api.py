from collections.abc import Generator
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.security import hash_password
from app.database import Base, get_db
from app.main import app
from app.models.alert import Alert
from app.models.student import Student
from app.models.user import User
from app.services.attendance_service import (
    calculate_attendance_percentage,
    classify_attendance_severity,
)
from app.utils.seed import seed_initial_data


@pytest.fixture()
def client_and_db(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker], None, None]:
    """Create an isolated SQLite database per test and override FastAPI get_db."""
    db_path = tmp_path / "test_attendance.db"
    test_engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(test_engine, "connect")
    def _fk_on(dbapi_conn, _conn_record) -> None:
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    # Seed default rules and an isolated faculty test account
    with TestingSessionLocal() as db:
        from app.services.alert_service import get_or_create_active_rule

        get_or_create_active_rule(db)
        db.add(
            User(
                username="TESTFAC",
                email="test.faculty@college.edu",
                full_name="Test Faculty",
                password_hash=hash_password("TestFaculty#123"),
                role="FACULTY",
                student_id=None,
                is_active=True,
            )
        )
        db.commit()

    def override_get_db() -> Generator:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app, raise_server_exceptions=False) as client:
        login_res = client.post(
            "/api/auth/faculty/login",
            json={"identifier": "test.faculty@college.edu", "password": "TestFaculty#123"},
        )
        assert login_res.status_code == 200
        client.headers.update({"Authorization": f"Bearer {login_res.json()['access_token']}"})
        yield client, TestingSessionLocal
    app.dependency_overrides.clear()
    test_engine.dispose()


def test_attendance_service_calculations() -> None:
    assert calculate_attendance_percentage(0, 0) == 0.0
    assert calculate_attendance_percentage(30, 40) == 75.0
    assert calculate_attendance_percentage(41, 48) == 85.42
    assert classify_attendance_severity(80.0, 75.0, 65.0, 65.0) == "SAFE"
    assert classify_attendance_severity(75.0, 75.0, 65.0, 65.0) == "SAFE"
    assert classify_attendance_severity(70.0, 75.0, 65.0, 65.0) == "WARNING"
    assert classify_attendance_severity(65.0, 75.0, 65.0, 65.0) == "WARNING"
    assert classify_attendance_severity(64.99, 75.0, 65.0, 65.0) == "CRITICAL"


def test_swagger_docs_and_cors(client_and_db: tuple[TestClient, sessionmaker]) -> None:
    client, _ = client_and_db
    docs_res = client.get("/docs")
    assert docs_res.status_code == 200
    assert "Swagger UI" in docs_res.text

    schema_res = client.get("/openapi.json")
    assert schema_res.status_code == 200
    paths = schema_res.json()["paths"]
    for expected_path in [
        "/api/students",
        "/api/students/{student_id}",
        "/api/attendance",
        "/api/attendance/student/{student_id}",
        "/api/attendance/{attendance_id}",
        "/api/alerts",
        "/api/alerts/{alert_id}",
        "/api/alerts/summary",
        "/api/settings/rules",
        "/api/dashboard/summary",
        "/api/reports/students",
        "/api/reports/departments",
        "/api/reports/low-attendance",
    ]:
        assert expected_path in paths

    cors_res = client.options(
        "/api/students",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert cors_res.status_code == 200
    assert cors_res.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_student_crud_and_duplicate_usn(
    client_and_db: tuple[TestClient, sessionmaker],
) -> None:
    client, _ = client_and_db

    # Create
    create_res = client.post(
        "/api/students",
        json={
            "usn": "1ms23cs099",
            "name": "Kavya Rao",
            "department": "Computer Science",
            "semester": 5,
            "email": "Kavya.Rao@College.Edu",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["usn"] == "1MS23CS099"
    assert created["email"] == "kavya.rao@college.edu"
    student_id = created["id"]

    # Duplicate USN protection (case-insensitive)
    dup_res = client.post(
        "/api/students",
        json={
            "usn": "1MS23CS099",
            "name": "Another Student",
            "department": "Computer Science",
            "semester": 5,
            "email": "other@college.edu",
        },
    )
    assert dup_res.status_code == 409

    # List & filter
    list_res = client.get("/api/students", params={"search": "kavya", "semester": 5})
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    # Get single
    get_res = client.get(f"/api/students/{student_id}")
    assert get_res.status_code == 200
    assert get_res.json()["name"] == "Kavya Rao"

    # Update
    put_res = client.put(
        f"/api/students/{student_id}",
        json={"name": "Kavya N. Rao", "semester": 6},
    )
    assert put_res.status_code == 200
    assert put_res.json()["name"] == "Kavya N. Rao"
    assert put_res.json()["semester"] == 6

    # Nonexistent student ID checks
    assert client.get("/api/students/99999").status_code == 404
    assert client.put("/api/students/99999", json={"name": "Ghost"}).status_code == 404
    assert client.delete("/api/students/99999").status_code == 404

    # Delete
    del_res = client.delete(f"/api/students/{student_id}")
    assert del_res.status_code == 204
    assert client.get(f"/api/students/{student_id}").status_code == 404


def test_attendance_crud_and_validations(
    client_and_db: tuple[TestClient, sessionmaker],
) -> None:
    client, _ = client_and_db

    student_res = client.post(
        "/api/students",
        json={
            "usn": "1MS23AI050",
            "name": "Rhea Nair",
            "department": "Artificial Intelligence & DS",
            "semester": 5,
            "email": "rhea@college.edu",
        },
    )
    assert student_res.status_code == 201
    student_id = student_res.json()["id"]

    # Nonexistent student
    missing_stu = client.post(
        "/api/attendance",
        json={
            "student_id": 9999,
            "subject": "Machine Learning",
            "total_classes": 20,
            "classes_attended": 18,
        },
    )
    assert missing_stu.status_code == 404
    assert client.get("/api/attendance/student/9999").status_code == 404

    # Invalid total_classes <= 0
    bad_total = client.post(
        "/api/attendance",
        json={
            "student_id": student_id,
            "subject": "Machine Learning",
            "total_classes": 0,
            "classes_attended": 0,
        },
    )
    assert bad_total.status_code == 422

    # Negative classes_attended
    neg_att = client.post(
        "/api/attendance",
        json={
            "student_id": student_id,
            "subject": "Machine Learning",
            "total_classes": 10,
            "classes_attended": -1,
        },
    )
    assert neg_att.status_code == 422

    # classes_attended > total_classes
    exceed_att = client.post(
        "/api/attendance",
        json={
            "student_id": student_id,
            "subject": "Machine Learning",
            "total_classes": 10,
            "classes_attended": 11,
        },
    )
    assert exceed_att.status_code == 422

    # Valid create
    create_att = client.post(
        "/api/attendance",
        json={
            "student_id": student_id,
            "subject": "Machine Learning",
            "total_classes": 40,
            "classes_attended": 28,
        },
    )
    assert create_att.status_code == 201
    att_data = create_att.json()
    att_id = att_data["id"]
    assert att_data["attendance_percentage"] == 70.0

    # Student attendance lookup
    by_student = client.get(f"/api/attendance/student/{student_id}")
    assert by_student.status_code == 200
    assert len(by_student.json()) == 1

    # List all attendance
    all_att = client.get("/api/attendance")
    assert all_att.status_code == 200
    assert len(all_att.json()) == 1

    # Update invalid (attended exceeds existing total_classes=40)
    bad_put = client.put(f"/api/attendance/{att_id}", json={"classes_attended": 45})
    assert bad_put.status_code == 422

    # Update valid
    good_put = client.put(f"/api/attendance/{att_id}", json={"classes_attended": 32})
    assert good_put.status_code == 200
    assert good_put.json()["attendance_percentage"] == 80.0

    # Delete attendance
    assert client.delete(f"/api/attendance/{att_id}").status_code == 204
    assert client.delete(f"/api/attendance/{att_id}").status_code == 404


def test_alerts_settings_dashboard_and_reports(
    client_and_db: tuple[TestClient, sessionmaker],
) -> None:
    client, SessionMaker = client_and_db

    # Populate deterministic students, attendance, and alerts
    s1 = client.post(
        "/api/students",
        json={
            "usn": "1MS23CS001",
            "name": "Aarav Sharma",
            "department": "Computer Science",
            "semester": 5,
            "email": "aarav@college.edu",
        },
    ).json()
    s2 = client.post(
        "/api/students",
        json={
            "usn": "1MS23CS002",
            "name": "Diya Nair",
            "department": "Computer Science",
            "semester": 5,
            "email": "diya@college.edu",
        },
    ).json()
    s3 = client.post(
        "/api/students",
        json={
            "usn": "1MS23EC003",
            "name": "Rohan Kulkarni",
            "department": "Electronics & Comm.",
            "semester": 7,
            "email": "rohan@college.edu",
        },
    ).json()

    client.post(
        "/api/attendance",
        json={"student_id": s1["id"], "subject": "DBMS", "total_classes": 40, "classes_attended": 36},
    )  # 90% SAFE
    client.post(
        "/api/attendance",
        json={"student_id": s2["id"], "subject": "DBMS", "total_classes": 40, "classes_attended": 28},
    )  # 70% WARNING -> auto-generates WARNING alert
    client.post(
        "/api/attendance",
        json={"student_id": s3["id"], "subject": "VLSI", "total_classes": 40, "classes_attended": 20},
    )  # 50% CRITICAL -> auto-generates CRITICAL alert

    # Alerts endpoints (2 alerts auto-generated by Phase 5 rule engine)
    alerts_res = client.get("/api/alerts")
    assert alerts_res.status_code == 200
    alerts_list = alerts_res.json()
    assert len(alerts_list) == 2
    warning_alert = next(a for a in alerts_list if a["student_id"] == s2["id"])
    alert1_id = warning_alert["id"]

    alert_detail = client.get(f"/api/alerts/{alert1_id}")
    assert alert_detail.status_code == 200
    assert alert_detail.json()["severity"] == "WARNING"
    assert client.get("/api/alerts/99999").status_code == 404

    alerts_summary = client.get("/api/alerts/summary")
    assert alerts_summary.status_code == 200
    summary_json = alerts_summary.json()
    assert summary_json["total_alerts"] == 2
    assert summary_json["active_alerts"] == 2
    assert summary_json["warning_count"] == 1
    assert summary_json["critical_count"] == 1

    # Settings endpoints
    rules_get = client.get("/api/settings/rules")
    assert rules_get.status_code == 200
    assert rules_get.json()["safe_threshold"] == 75.0
    assert rules_get.json()["warning_threshold"] == 70.0
    assert rules_get.json()["critical_threshold"] == 65.0

    # Invalid ordering (warning >= safe, or critical >= warning)
    bad_rules = client.put(
        "/api/settings/rules",
        json={
            "safe_threshold": 70.0,
            "warning_threshold": 75.0,
            "critical_threshold": 60.0,
            "enabled": True,
        },
    )
    assert bad_rules.status_code == 422

    bad_rules_eq = client.put(
        "/api/settings/rules",
        json={
            "safe_threshold": 75.0,
            "warning_threshold": 65.0,
            "critical_threshold": 65.0,
            "enabled": True,
        },
    )
    assert bad_rules_eq.status_code == 422

    # Valid rule update
    good_rules = client.put(
        "/api/settings/rules",
        json={
            "safe_threshold": 80.0,
            "warning_threshold": 70.0,
            "critical_threshold": 60.0,
            "enabled": True,
        },
    )
    assert good_rules.status_code == 200
    assert good_rules.json()["safe_threshold"] == 80.0

    # Restore defaults for dashboard/report assertions
    client.put(
        "/api/settings/rules",
        json={
            "safe_threshold": 75.0,
            "warning_threshold": 70.0,
            "critical_threshold": 65.0,
            "enabled": True,
        },
    )

    # Dashboard summary
    dash_res = client.get("/api/dashboard/summary")
    assert dash_res.status_code == 200
    dash = dash_res.json()
    assert dash["total_students"] == 3
    assert dash["average_attendance"] == 70.0
    assert dash["safe_count"] == 1
    assert dash["warning_count"] == 1
    assert dash["critical_count"] == 1
    assert len(dash["recent_alerts"]) == 2

    # Reports
    rep_students = client.get("/api/reports/students")
    assert rep_students.status_code == 200
    assert len(rep_students.json()) == 3

    rep_depts = client.get("/api/reports/departments")
    assert rep_depts.status_code == 200
    dept_map = {d["department"]: d for d in rep_depts.json()}
    assert dept_map["Computer Science"]["total_students"] == 2
    assert dept_map["Computer Science"]["average_attendance"] == 80.0
    assert dept_map["Electronics & Comm."]["critical_count"] == 1

    rep_low = client.get("/api/reports/low-attendance")
    assert rep_low.status_code == 200
    low_list = rep_low.json()
    assert [item["usn"] for item in low_list] == ["1MS23EC003", "1MS23CS002"]

    # CSV export
    for export_type in ["overall", "student", "department", "low_attendance"]:
        csv_res = client.get("/api/reports/export", params={"type": export_type})
        assert csv_res.status_code == 200
        assert "text/csv" in csv_res.headers.get("content-type", "")
        assert len(csv_res.text.splitlines()) >= 2


def test_sqlite_persistence_across_restarts(tmp_path: Path) -> None:
    """Verify records written to SQLite survive engine disposal and session recreation."""
    db_file = tmp_path / "persistent.db"
    db_url = f"sqlite:///{db_file}"

    # Session 1: initialize, seed, and write a new student
    engine_1 = create_engine(db_url, connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine_1)
    Session1 = sessionmaker(autocommit=False, autoflush=False, bind=engine_1)
    with Session1() as db1:
        seed_initial_data(db1)
        db1.add(
            Student(
                usn="1MS23ME777",
                name="Persisted Student",
                department="Mechanical Engineering",
                semester=4,
                email="persisted@college.edu",
            )
        )
        db1.commit()
    engine_1.dispose()

    # Session 2: fresh engine and session reading the same SQLite file
    engine_2 = create_engine(db_url, connect_args={"check_same_thread": False})
    Session2 = sessionmaker(autocommit=False, autoflush=False, bind=engine_2)
    with Session2() as db2:
        persisted = db2.query(Student).filter(Student.usn == "1MS23ME777").first()
        assert persisted is not None
        assert persisted.name == "Persisted Student"
    engine_2.dispose()
