from collections.abc import Generator
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.security import hash_password
from app.database import Base, get_db
from app.main import app
from app.models.alert_rule import AlertRule
from app.models.user import User
from app.services.alert_service import get_or_create_active_rule
from app.services.rule_engine import evaluate_rule


@pytest.fixture()
def engine_client(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker], None, None]:
    """Isolated SQLite database per test for Phase 5 rule engine verification."""
    db_path = tmp_path / "rule_engine_test.db"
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
        db.add(
            User(
                username="RULEFAC",
                email="rule.faculty@college.edu",
                full_name="Rule Faculty",
                password_hash=hash_password("RuleFaculty#123"),
                role="FACULTY",
                student_id=None,
                is_active=True,
            )
        )
        db.commit()

    def override_get_db() -> Generator:
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app, raise_server_exceptions=False) as client:
        login_res = client.post(
            "/api/auth/faculty/login",
            json={"identifier": "rule.faculty@college.edu", "password": "RuleFaculty#123"},
        )
        assert login_res.status_code == 200
        client.headers.update({"Authorization": f"Bearer {login_res.json()['access_token']}"})
        yield client, TestingSession
    app.dependency_overrides.clear()
    test_engine.dispose()


def _create_student(client: TestClient, usn: str, name: str = "Test Student") -> int:
    res = client.post(
        "/api/students",
        json={
            "usn": usn,
            "name": name,
            "department": "Computer Science",
            "semester": 5,
            "email": f"{usn.lower()}@college.edu",
        },
    )
    assert res.status_code == 201
    return res.json()["id"]


@pytest.mark.parametrize(
    ("percentage", "expected_severity", "expected_rule"),
    [
        (90.0, "SAFE", "R001"),
        (75.0, "SAFE", "R001"),
        (74.99, "WARNING", "R002"),
        (65.0, "WARNING", "R002"),
        (64.99, "CRITICAL", "R003"),
        (50.0, "CRITICAL", "R003"),
    ],
)
def test_rule_classification_boundaries(
    percentage: float,
    expected_severity: str,
    expected_rule: str,
) -> None:
    """Verify exact boundary rules R001, R002, and R003 (cases 1-6)."""
    default_rule = AlertRule(
        safe_threshold=75.0,
        warning_threshold=70.0,
        critical_threshold=65.0,
        enabled=True,
    )
    outcome = evaluate_rule(percentage, default_rule)
    assert outcome.severity == expected_severity
    assert outcome.rule_id == expected_rule


def test_boundary_attendance_percentages_via_api(
    engine_client: tuple[TestClient, sessionmaker],
) -> None:
    """Verify 90%, 75%, 74.99%, 65%, 64.99%, 50% end-to-end via attendance & evaluation APIs."""
    client, _ = engine_client
    cases = [
        ("1MS23CS101", 90, 100, "SAFE", "R001"),
        ("1MS23CS102", 75, 100, "SAFE", "R001"),
        ("1MS23CS103", 7499, 10000, "WARNING", "R002"),
        ("1MS23CS104", 65, 100, "WARNING", "R002"),
        ("1MS23CS105", 6499, 10000, "CRITICAL", "R003"),
        ("1MS23CS106", 50, 100, "CRITICAL", "R003"),
    ]
    for usn, attended, total, expected_sev, expected_rule in cases:
        sid = _create_student(client, usn, f"Student {usn}")
        att_res = client.post(
            "/api/attendance",
            json={
                "student_id": sid,
                "subject": "Algorithms",
                "total_classes": total,
                "classes_attended": attended,
            },
        )
        assert att_res.status_code == 201
        eval_res = client.post(f"/api/alerts/evaluate/{sid}")
        assert eval_res.status_code == 200
        payload = eval_res.json()
        assert payload["severity"] == expected_sev
        assert payload["triggered_rule_id"] == expected_rule


def test_duplicate_prevention_and_idempotency(
    engine_client: tuple[TestClient, sessionmaker],
) -> None:
    """Case 7: Repeated evaluation does not create duplicate alerts."""
    client, _ = engine_client
    sid = _create_student(client, "1MS23CS201", "Diya Nair")

    # Automatic evaluation on attendance create -> 70% WARNING (1 alert created)
    att = client.post(
        "/api/attendance",
        json={"student_id": sid, "subject": "DBMS", "total_classes": 100, "classes_attended": 70},
    )
    assert att.status_code == 201

    history_1 = client.get(f"/api/alerts/student/{sid}").json()
    assert len(history_1) == 1
    assert history_1[0]["severity"] == "WARNING"
    assert history_1[0]["status"] == "ACTIVE"
    assert history_1[0]["triggered_rule_id"] == "R002"

    # Repeated manual single and batch evaluations must be idempotent
    for _ in range(3):
        ev = client.post(f"/api/alerts/evaluate/{sid}")
        assert ev.status_code == 200
        assert ev.json()["alert_created"] is False
        assert ev.json()["action"] == "unchanged"

    batch = client.post("/api/alerts/evaluate-all")
    assert batch.status_code == 200
    assert batch.json()["alerts_created"] == 0

    history_2 = client.get(f"/api/alerts/student/{sid}").json()
    assert len(history_2) == 1


def test_severity_transitions_and_resolution_history(
    engine_client: tuple[TestClient, sessionmaker],
) -> None:
    """Cases 8, 9, 10: WARNING->CRITICAL, CRITICAL->WARNING, and SAFE resolves warnings."""
    client, _ = engine_client
    sid = _create_student(client, "1MS23CS301", "Rohan Kulkarni")

    # Step 1: Start at 70% -> WARNING (ACTIVE)
    att_res = client.post(
        "/api/attendance",
        json={"student_id": sid, "subject": "OS", "total_classes": 100, "classes_attended": 70},
    )
    att_id = att_res.json()["id"]

    # Step 2 (Case 8): Drop to 58% -> WARNING changes to CRITICAL
    upd1 = client.put(f"/api/attendance/{att_id}", json={"classes_attended": 58})
    assert upd1.status_code == 200

    hist_after_drop = client.get(f"/api/alerts/student/{sid}").json()
    assert len(hist_after_drop) == 2
    assert hist_after_drop[0]["severity"] == "CRITICAL"
    assert hist_after_drop[0]["previous_severity"] == "WARNING"
    assert hist_after_drop[0]["triggered_rule_id"] == "R003"
    assert hist_after_drop[0]["status"] == "ACTIVE"
    assert hist_after_drop[1]["severity"] == "WARNING"
    assert hist_after_drop[1]["status"] == "ARCHIVED"

    # Step 3 (Case 9): Improve from 58% to 68% -> CRITICAL improves to WARNING
    upd2 = client.put(f"/api/attendance/{att_id}", json={"classes_attended": 68})
    assert upd2.status_code == 200

    hist_after_improve = client.get(f"/api/alerts/student/{sid}").json()
    assert len(hist_after_improve) == 3
    assert hist_after_improve[0]["severity"] == "WARNING"
    assert hist_after_improve[0]["previous_severity"] == "CRITICAL"
    assert hist_after_improve[0]["triggered_rule_id"] == "R002"
    assert hist_after_improve[0]["status"] == "ACTIVE"
    assert hist_after_improve[1]["severity"] == "CRITICAL"
    assert hist_after_improve[1]["status"] == "ARCHIVED"

    # Step 4 (Case 10): Improve to 80% -> SAFE resolves active warning
    upd3 = client.put(f"/api/attendance/{att_id}", json={"classes_attended": 80})
    assert upd3.status_code == 200

    hist_after_safe = client.get(f"/api/alerts/student/{sid}").json()
    assert len(hist_after_safe) == 4
    assert hist_after_safe[0]["severity"] == "SAFE"
    assert hist_after_safe[0]["previous_severity"] == "WARNING"
    assert hist_after_safe[0]["triggered_rule_id"] == "R001"
    assert hist_after_safe[0]["status"] == "RESOLVED"
    # Prior active warning is now RESOLVED, historical records preserved
    assert all(row["status"] in ("RESOLVED", "ARCHIVED") for row in hist_after_safe)

    summary = client.get("/api/alerts/summary").json()
    assert summary["active_alerts"] == 0
    assert summary["resolved_alerts"] >= 2

    # Repeated evaluation after SAFE resolution remains idempotent
    ev_again = client.post(f"/api/alerts/evaluate/{sid}").json()
    assert ev_again["alert_created"] is False
    assert ev_again["action"] == "unchanged"
    assert len(client.get(f"/api/alerts/student/{sid}").json()) == 4


def test_invalid_attendance_and_missing_student_rejected(
    engine_client: tuple[TestClient, sessionmaker],
) -> None:
    """Case 11: Invalid attendance values are rejected."""
    client, _ = engine_client
    sid = _create_student(client, "1MS23CS401", "Validation Check")

    assert (
        client.post(
            "/api/attendance",
            json={"student_id": sid, "subject": "Math", "total_classes": 0, "classes_attended": 0},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/attendance",
            json={"student_id": sid, "subject": "Math", "total_classes": 10, "classes_attended": -2},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/attendance",
            json={"student_id": sid, "subject": "Math", "total_classes": 10, "classes_attended": 15},
        ).status_code
        == 422
    )
    assert client.post("/api/alerts/evaluate/99999").status_code == 404
    assert client.get("/api/alerts/student/99999").status_code == 404


def test_rule_change_triggers_reevaluation(
    engine_client: tuple[TestClient, sessionmaker],
) -> None:
    """Case 12: Updating rule thresholds reevaluates existing students automatically."""
    client, _ = engine_client
    sid = _create_student(client, "1MS23CS501", "Threshold Student")

    # 78% is SAFE under default 75% rule -> 0 alerts created initially
    client.post(
        "/api/attendance",
        json={"student_id": sid, "subject": "Networks", "total_classes": 100, "classes_attended": 78},
    )
    assert client.get(f"/api/alerts/student/{sid}").json() == []

    # Reject critical >= warning and warning >= safe
    assert (
        client.put(
            "/api/settings/rules",
            json={
                "safe_threshold": 75.0,
                "warning_threshold": 65.0,
                "critical_threshold": 65.0,
                "enabled": True,
            },
        ).status_code
        == 422
    )
    assert (
        client.put(
            "/api/settings/rules",
            json={
                "safe_threshold": 75.0,
                "warning_threshold": 75.0,
                "critical_threshold": 60.0,
                "enabled": True,
            },
        ).status_code
        == 422
    )

    # Raise safe threshold to 85%, warning to 75%, critical to 70%
    rule_res = client.put(
        "/api/settings/rules",
        json={
            "safe_threshold": 85.0,
            "warning_threshold": 75.0,
            "critical_threshold": 70.0,
            "enabled": True,
        },
    )
    assert rule_res.status_code == 200

    # Student at 78% must now automatically have an ACTIVE WARNING (R002) alert
    alerts = client.get(f"/api/alerts/student/{sid}").json()
    assert len(alerts) == 1
    assert alerts[0]["severity"] == "WARNING"
    assert alerts[0]["triggered_rule_id"] == "R002"
    assert alerts[0]["status"] == "ACTIVE"

    # Raising critical threshold above 78% (safe=90, warning=85, critical=80) transitions to CRITICAL
    rule_res_2 = client.put(
        "/api/settings/rules",
        json={
            "safe_threshold": 90.0,
            "warning_threshold": 85.0,
            "critical_threshold": 80.0,
            "enabled": True,
        },
    )
    assert rule_res_2.status_code == 200

    alerts_2 = client.get(f"/api/alerts/student/{sid}").json()
    assert len(alerts_2) == 2
    assert alerts_2[0]["severity"] == "CRITICAL"
    assert alerts_2[0]["previous_severity"] == "WARNING"
    assert alerts_2[0]["triggered_rule_id"] == "R003"
    assert alerts_2[0]["status"] == "ACTIVE"
