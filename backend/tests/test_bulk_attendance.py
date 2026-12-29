from collections.abc import Generator
from datetime import date, timedelta
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.security import hash_password
from app.database import Base, get_db
from app.main import app
from app.models.alert import Alert
from app.models.attendance import Attendance, AttendanceSession, StudentAttendance, Subject
from app.models.student import Student
from app.models.user import User
from app.services.alert_service import get_or_create_active_rule


@pytest.fixture()
def bulk_env(tmp_path: Path) -> Generator[dict, None, None]:
    """Isolated SQLite database with faculty, students across sections/depts, and subjects."""
    db_path = tmp_path / "bulk_attendance_test.db"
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
        get_or_create_active_rule(db)
        db.add_all(
            [
                Subject(department="Computer Science", name="Artificial Intelligence"),
                Subject(department="Computer Science", name="Database Management Systems"),
                Subject(department="Information Science", name="Cloud Computing"),
            ]
        )

        # CS Sem 5 Section A (3 students)
        s1 = Student(
            usn="1MS23CS001",
            name="Rahul Kumar",
            department="Computer Science",
            semester=5,
            section="A",
            email="rahul@college.edu",
        )
        s2 = Student(
            usn="1MS23CS002",
            name="Ananya Sharma",
            department="Computer Science",
            semester=5,
            section="A",
            email="ananya@college.edu",
        )
        s3 = Student(
            usn="1MS23CS003",
            name="Kiran S",
            department="Computer Science",
            semester=5,
            section="A",
            email="kiran@college.edu",
        )
        # CS Sem 5 Section B (1 student - must not leak into Section A)
        s4 = Student(
            usn="1MS23CS004",
            name="Priya M",
            department="Computer Science",
            semester=5,
            section="B",
            email="priya@college.edu",
        )
        db.add_all([s1, s2, s3, s4])
        db.flush()

        # Pre-seed s3 with 3/4 (75%) so 1 more ABSENT drops to 3/5 (60% -> CRITICAL)
        db.add(
            Attendance(
                student_id=s3.id,
                subject="Artificial Intelligence",
                total_classes=4,
                classes_attended=3,
            )
        )

        faculty = User(
            username="FAC001",
            email="faculty@college.edu",
            full_name="Dr. Anjali Rao",
            password_hash=hash_password("FacultyPass#1"),
            role="FACULTY",
            student_id=None,
            is_active=True,
        )
        stu_user = User(
            username="1MS23CS003",
            email="kiran@college.edu",
            full_name="Kiran S",
            password_hash=hash_password("StudentPass#1"),
            role="STUDENT",
            student_id=s3.id,
            is_active=True,
        )
        db.add_all([faculty, stu_user])
        db.commit()

        ids = {
            "s1_id": s1.id,
            "s2_id": s2.id,
            "s3_id": s3.id,
            "s4_id": s4.id,
            "faculty_id": faculty.id,
        }

    def override_get_db() -> Generator:
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app, raise_server_exceptions=False) as client:
        fac_login = client.post(
            "/api/auth/faculty/login",
            json={"identifier": "FAC001", "password": "FacultyPass#1"},
        )
        assert fac_login.status_code == 200
        fac_headers = {"Authorization": f"Bearer {fac_login.json()['access_token']}"}

        stu_login = client.post(
            "/api/auth/student/login",
            json={"identifier": "1MS23CS003", "password": "StudentPass#1"},
        )
        assert stu_login.status_code == 200
        stu_headers = {"Authorization": f"Bearer {stu_login.json()['access_token']}"}

        yield {
            "client": client,
            "Session": TestingSession,
            "fac_headers": fac_headers,
            "stu_headers": stu_headers,
            **ids,
        }
    app.dependency_overrides.clear()
    test_engine.dispose()


def test_bulk_attendance_flow_calculations_alerts_and_dashboards(bulk_env: dict) -> None:
    """Verify DB options, roster filtering, bulk submission, percentage math, dashboards, and alerts."""
    client: TestClient = bulk_env["client"]
    fac_headers = bulk_env["fac_headers"]
    stu_headers = bulk_env["stu_headers"]
    s1_id, s2_id, s3_id = bulk_env["s1_id"], bulk_env["s2_id"], bulk_env["s3_id"]

    # 1. Database-backed options
    opts = client.get("/api/attendance/options", headers=fac_headers)
    assert opts.status_code == 200
    opts_json = opts.json()
    assert "Computer Science" in opts_json["departments"]
    assert 5 in opts_json["semesters"]
    assert set(["A", "B"]).issubset(set(opts_json["sections"]))
    assert "Artificial Intelligence" in opts_json["subjects_by_department"]["Computer Science"]

    # 2. Load exact class roster (Section A only -> 3 students, excludes Section B s4)
    roster_res = client.get(
        "/api/students",
        headers=fac_headers,
        params={"department": "Computer Science", "semester": 5, "section": "A"},
    )
    assert roster_res.status_code == 200
    roster = roster_res.json()
    assert [r["usn"] for r in roster] == ["1MS23CS001", "1MS23CS002", "1MS23CS003"]

    # 3. Submit bulk attendance: s1 & s2 PRESENT, s3 ABSENT
    target_date = date.today().isoformat()
    bulk_res = client.post(
        "/api/attendance/bulk",
        headers=fac_headers,
        json={
            "department": "Computer Science",
            "semester": 5,
            "section": "A",
            "subject": "Artificial Intelligence",
            "attendance_date": target_date,
            "records": [
                {"student_id": s1_id, "status": "PRESENT"},
                {"student_id": s2_id, "status": "PRESENT"},
                {"student_id": s3_id, "status": "ABSENT"},
            ],
        },
    )
    assert bulk_res.status_code == 201
    data = bulk_res.json()
    assert data["session"]["present_count"] == 2
    assert data["session"]["absent_count"] == 1
    assert data["session"]["total_students"] == 3
    assert data["session"]["attendance_rate"] == 66.67
    assert data["session"]["faculty_id"] == bulk_env["faculty_id"]
    assert data["alerts_created"] == 1  # s3 dropped from 75% (3/4) to 60% (3/5) -> CRITICAL

    rec_by_sid = {r["student_id"]: r for r in data["records"]}
    assert rec_by_sid[s1_id]["classes_attended"] == 1
    assert rec_by_sid[s1_id]["total_classes"] == 1
    assert rec_by_sid[s1_id]["attendance_percentage"] == 100.0
    assert rec_by_sid[s3_id]["classes_attended"] == 3
    assert rec_by_sid[s3_id]["total_classes"] == 5
    assert rec_by_sid[s3_id]["attendance_percentage"] == 60.0
    assert rec_by_sid[s3_id]["severity"] == "CRITICAL"

    # 4. Faculty dashboard updated
    dash = client.get("/api/dashboard/summary", headers=fac_headers).json()
    assert dash["total_students"] == 4
    assert dash["critical_count"] == 1
    assert len(dash["recent_alerts"]) == 1

    # 5. Student dashboard & session history updated
    stu_dash = client.get("/api/student/me/dashboard", headers=stu_headers).json()
    assert stu_dash["classes_attended"] == 3
    assert stu_dash["total_classes"] == 5
    assert stu_dash["attendance_percentage"] == 60.0
    assert stu_dash["severity"] == "CRITICAL"
    assert len(stu_dash["alerts"]) == 1

    stu_sessions = client.get("/api/student/me/sessions", headers=stu_headers).json()
    assert len(stu_sessions) == 1
    assert stu_sessions[0]["status"] == "ABSENT"
    assert stu_sessions[0]["subject"] == "Artificial Intelligence"


def test_duplicate_prevention_and_edit_without_double_counting(bulk_env: dict) -> None:
    """Verify duplicate bulk submissions fail with 409 and editing never increments total_classes."""
    client: TestClient = bulk_env["client"]
    fac_headers = bulk_env["fac_headers"]
    s1_id, s2_id, s3_id = bulk_env["s1_id"], bulk_env["s2_id"], bulk_env["s3_id"]
    session_date = (date.today() - timedelta(days=1)).isoformat()

    payload = {
        "department": "Computer Science",
        "semester": 5,
        "section": "A",
        "subject": "Artificial Intelligence",
        "attendance_date": session_date,
        "records": [
            {"student_id": s1_id, "status": "PRESENT"},
            {"student_id": s2_id, "status": "ABSENT"},
            {"student_id": s3_id, "status": "ABSENT"},
        ],
    }
    first = client.post("/api/attendance/bulk", headers=fac_headers, json=payload)
    assert first.status_code == 201
    session_id = first.json()["session"]["id"]

    # Duplicate submission (even with different casing) MUST be rejected with 409
    dup_payload = {**payload, "subject": "artificial intelligence", "section": "a"}
    dup = client.post("/api/attendance/bulk", headers=fac_headers, json=dup_payload)
    assert dup.status_code == 409

    # Verify s3 stayed at 3/5 (60.0%), NOT incremented twice
    s3_before_edit = client.get(f"/api/students/{s3_id}", headers=fac_headers).json()
    assert s3_before_edit["total_classes"] == 5
    assert s3_before_edit["classes_attended"] == 3

    # History filters
    hist = client.get(
        "/api/attendance/sessions",
        headers=fac_headers,
        params={
            "department": "Computer Science",
            "semester": 5,
            "section": "A",
            "subject": "Artificial Intelligence",
            "attendance_date": session_date,
        },
    )
    assert hist.status_code == 200
    assert len(hist.json()) == 1
    assert hist.json()[0]["id"] == session_id

    # Edit session: flip s1 PRESENT->ABSENT, s2 ABSENT->PRESENT, s3 ABSENT->PRESENT
    # s3 goes from 3/5 (60% CRITICAL) -> 4/5 (80% SAFE), resolving alert!
    edit_res = client.put(
        f"/api/attendance/sessions/{session_id}",
        headers=fac_headers,
        json={
            "records": [
                {"student_id": s1_id, "status": "ABSENT"},
                {"student_id": s2_id, "status": "PRESENT"},
                {"student_id": s3_id, "status": "PRESENT"},
            ]
        },
    )
    assert edit_res.status_code == 200
    edited = edit_res.json()
    assert edited["session"]["present_count"] == 2
    assert edited["session"]["absent_count"] == 1
    assert edited["alerts_resolved"] == 2
    assert edited["alerts_created"] == 1

    rec_by_sid = {r["student_id"]: r for r in edited["records"]}
    # Total classes MUST NOT increment again
    assert rec_by_sid[s1_id]["total_classes"] == 1
    assert rec_by_sid[s1_id]["classes_attended"] == 0
    assert rec_by_sid[s1_id]["severity"] == "CRITICAL"
    assert rec_by_sid[s2_id]["total_classes"] == 1
    assert rec_by_sid[s2_id]["classes_attended"] == 1
    assert rec_by_sid[s2_id]["severity"] == "SAFE"
    assert rec_by_sid[s3_id]["total_classes"] == 5
    assert rec_by_sid[s3_id]["classes_attended"] == 4
    assert rec_by_sid[s3_id]["attendance_percentage"] == 80.0
    assert rec_by_sid[s3_id]["severity"] == "SAFE"


def test_rbac_validation_and_atomic_rollback(
    bulk_env: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Verify student RBAC denial, strict payload checks, and complete DB rollback on failure."""
    client: TestClient = bulk_env["client"]
    fac_headers = bulk_env["fac_headers"]
    stu_headers = bulk_env["stu_headers"]
    SessionLocal = bulk_env["Session"]
    s1_id, s2_id, s3_id, s4_id = (
        bulk_env["s1_id"],
        bulk_env["s2_id"],
        bulk_env["s3_id"],
        bulk_env["s4_id"],
    )
    today_str = date.today().isoformat()

    # 1. Student cannot access faculty bulk attendance endpoints
    assert client.get("/api/attendance/options", headers=stu_headers).status_code == 403
    assert client.get("/api/attendance/sessions", headers=stu_headers).status_code == 403
    assert (
        client.post(
            "/api/attendance/bulk",
            headers=stu_headers,
            json={
                "department": "Computer Science",
                "semester": 5,
                "section": "A",
                "subject": "Artificial Intelligence",
                "attendance_date": today_str,
                "records": [{"student_id": s3_id, "status": "PRESENT"}],
            },
        ).status_code
        == 403
    )

    # 2. Unauthenticated rejected
    assert client.get("/api/attendance/options").status_code == 401

    # 3. Spoofed extra fields (faculty_id / role) rejected
    spoof_res = client.post(
        "/api/attendance/bulk",
        headers=fac_headers,
        json={
            "department": "Computer Science",
            "semester": 5,
            "section": "A",
            "subject": "Artificial Intelligence",
            "attendance_date": today_str,
            "faculty_id": 999,
            "records": [
                {"student_id": s1_id, "status": "PRESENT"},
                {"student_id": s2_id, "status": "PRESENT"},
                {"student_id": s3_id, "status": "PRESENT"},
            ],
        },
    )
    assert spoof_res.status_code == 422

    # 4. Incomplete submission (missing s3) rejected
    incomplete = client.post(
        "/api/attendance/bulk",
        headers=fac_headers,
        json={
            "department": "Computer Science",
            "semester": 5,
            "section": "A",
            "subject": "Artificial Intelligence",
            "attendance_date": today_str,
            "records": [
                {"student_id": s1_id, "status": "PRESENT"},
                {"student_id": s2_id, "status": "PRESENT"},
            ],
        },
    )
    assert incomplete.status_code == 422

    # 5. Wrong-class student (s4 belongs to Section B) rejected
    wrong_class = client.post(
        "/api/attendance/bulk",
        headers=fac_headers,
        json={
            "department": "Computer Science",
            "semester": 5,
            "section": "A",
            "subject": "Artificial Intelligence",
            "attendance_date": today_str,
            "records": [
                {"student_id": s1_id, "status": "PRESENT"},
                {"student_id": s2_id, "status": "PRESENT"},
                {"student_id": s3_id, "status": "PRESENT"},
                {"student_id": s4_id, "status": "PRESENT"},
            ],
        },
    )
    assert wrong_class.status_code == 422

    # 6. Future date rejected
    future_date = (date.today() + timedelta(days=2)).isoformat()
    future_res = client.post(
        "/api/attendance/bulk",
        headers=fac_headers,
        json={
            "department": "Computer Science",
            "semester": 5,
            "section": "A",
            "subject": "Artificial Intelligence",
            "attendance_date": future_date,
            "records": [
                {"student_id": s1_id, "status": "PRESENT"},
                {"student_id": s2_id, "status": "PRESENT"},
                {"student_id": s3_id, "status": "PRESENT"},
            ],
        },
    )
    assert future_res.status_code == 422

    # 7. Simulate mid-transaction failure -> MUST roll back AttendanceSession, StudentAttendance, Attendance, and Alerts!
    def boom(*_args, **_kwargs):
        raise RuntimeError("Simulated mid-transaction failure")

    monkeypatch.setattr(
        "app.services.bulk_attendance_service.evaluate_student_alerts", boom
    )
    failed_res = client.post(
        "/api/attendance/bulk",
        headers=fac_headers,
        json={
            "department": "Computer Science",
            "semester": 5,
            "section": "A",
            "subject": "Artificial Intelligence",
            "attendance_date": today_str,
            "records": [
                {"student_id": s1_id, "status": "PRESENT"},
                {"student_id": s2_id, "status": "PRESENT"},
                {"student_id": s3_id, "status": "ABSENT"},
            ],
        },
    )
    assert failed_res.status_code == 500

    with SessionLocal() as db:
        assert db.query(AttendanceSession).count() == 0
        assert db.query(StudentAttendance).count() == 0
        assert db.query(Alert).count() == 0
        assert db.query(Attendance).filter(Attendance.student_id == s1_id).first() is None
        s3_att = db.query(Attendance).filter(Attendance.student_id == s3_id).first()
        assert s3_att is not None
        assert s3_att.total_classes == 4
        assert s3_att.classes_attended == 3
