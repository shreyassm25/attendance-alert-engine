from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.alert import Alert
from app.models.attendance import Attendance, Subject
from app.models.student import Student
from app.models.user import User
from app.services.alert_service import get_or_create_active_rule

DEFAULT_SUBJECTS_BY_DEPARTMENT: dict[str, list[str]] = {
    "Computer Science": [
        "Artificial Intelligence",
        "Database Management Systems",
        "Operating Systems",
        "Computer Networks",
    ],
    "Information Science": [
        "Software Engineering",
        "Web Technologies",
        "Cloud Computing",
        "Data Structures",
    ],
    "Artificial Intelligence & DS": [
        "Machine Learning",
        "Knowledge Representation",
        "Deep Learning",
        "Statistical Modeling",
    ],
    "Electronics & Comm.": [
        "Digital Signal Processing",
        "Embedded Systems",
        "VLSI Design",
        "Control Systems",
    ],
    "Mechanical Engineering": [
        "Thermodynamics",
        "Fluid Mechanics",
        "CAD & Manufacturing",
        "Strength of Materials",
    ],
}


def _seed_subjects(db: Session) -> None:
    """Populate the academic subjects table if empty and sync any recorded subjects."""
    if db.query(Subject.id).first() is None:
        for department, subject_names in DEFAULT_SUBJECTS_BY_DEPARTMENT.items():
            for subject_name in subject_names:
                db.add(Subject(department=department, name=subject_name))
        db.flush()

    existing_pairs = {
        (dept.lower(), name.lower())
        for dept, name in db.query(Subject.department, Subject.name).all()
    }
    recorded_pairs = (
        db.query(Student.department, Attendance.subject)
        .join(Attendance, Attendance.student_id == Student.id)
        .distinct()
        .all()
    )
    for dept, subj in recorded_pairs:
        key = (dept.strip().lower(), subj.strip().lower())
        if key not in existing_pairs:
            db.add(Subject(department=dept.strip(), name=subj.strip()))
            existing_pairs.add(key)
    db.commit()


def _seed_auth_accounts(db: Session) -> None:
    """Optionally initialize dev faculty/student accounts from environment variables only."""
    settings = get_settings()

    # Create initial faculty account only when explicitly configured via env vars and none exist.
    has_faculty = db.query(User.id).filter(User.role == "FACULTY").first() is not None
    if (
        not has_faculty
        and settings.initial_faculty_username
        and settings.initial_faculty_email
        and settings.initial_faculty_password
    ):
        username = settings.initial_faculty_username.strip().upper()
        email = settings.initial_faculty_email.strip().lower()
        existing = (
            db.query(User)
            .filter(or_(User.username == username, User.email == email))
            .first()
        )
        if existing is None:
            db.add(
                User(
                    username=username,
                    email=email,
                    full_name=(settings.initial_faculty_name or "Faculty Administrator").strip(),
                    password_hash=hash_password(settings.initial_faculty_password),
                    role="FACULTY",
                    student_id=None,
                    is_active=True,
                )
            )
            db.commit()

    # In local development with sample data enabled, link student accounts if env password is provided.
    if (
        settings.app_env.lower() == "development"
        and settings.seed_sample_data
        and settings.dev_seed_student_password
    ):
        students = db.query(Student).all()
        if not students:
            return
        pw_hash = hash_password(settings.dev_seed_student_password)
        created_any = False
        for student in students:
            has_user = (
                db.query(User.id)
                .filter(
                    or_(
                        User.student_id == student.id,
                        User.username == student.usn.upper(),
                        User.email == student.email.lower(),
                    )
                )
                .first()
                is not None
            )
            if not has_user:
                db.add(
                    User(
                        username=student.usn.upper(),
                        email=student.email.lower(),
                        full_name=student.name,
                        password_hash=pw_hash,
                        role="STUDENT",
                        student_id=student.id,
                        is_active=True,
                    )
                )
                created_any = True
        if created_any:
            db.commit()


def seed_initial_data(db: Session) -> None:
    """Initialize default alert rules, optional sample data, and env-configured accounts."""
    get_or_create_active_rule(db)

    settings = get_settings()
    if settings.seed_sample_data and db.query(Student).first() is None:
        sample_students = [
            Student(
                usn="1MS23CS001",
                name="Aarav Sharma",
                department="Computer Science",
                semester=5,
                email="aarav.sharma@college.edu",
            ),
            Student(
                usn="1MS23CS014",
                name="Diya Nair",
                department="Computer Science",
                semester=5,
                email="diya.nair@college.edu",
            ),
            Student(
                usn="1MS23CS029",
                name="Rohan Kulkarni",
                department="Computer Science",
                semester=7,
                email="rohan.k@college.edu",
            ),
            Student(
                usn="1MS23AI007",
                name="Meera Iyer",
                department="Artificial Intelligence & DS",
                semester=5,
                email="meera.iyer@college.edu",
            ),
            Student(
                usn="1MS23AI019",
                name="Kabir Verma",
                department="Artificial Intelligence & DS",
                semester=3,
                email="kabir.verma@college.edu",
            ),
            Student(
                usn="1MS23IS011",
                name="Ananya Deshmukh",
                department="Information Science",
                semester=5,
                email="ananya.d@college.edu",
            ),
            Student(
                usn="1MS23IS022",
                name="Siddharth Rao",
                department="Information Science",
                semester=7,
                email="siddharth.rao@college.edu",
            ),
            Student(
                usn="1MS23EC005",
                name="Priya Menon",
                department="Electronics & Comm.",
                semester=3,
                email="priya.menon@college.edu",
            ),
        ]
        db.add_all(sample_students)
        db.flush()

        by_usn = {student.usn: student for student in sample_students}

        sample_attendance = [
            Attendance(
                student_id=by_usn["1MS23CS001"].id,
                subject="Database Management Systems",
                total_classes=48,
                classes_attended=42,
            ),
            Attendance(
                student_id=by_usn["1MS23CS014"].id,
                subject="Database Management Systems",
                total_classes=48,
                classes_attended=34,
            ),
            Attendance(
                student_id=by_usn["1MS23CS029"].id,
                subject="Artificial Intelligence",
                total_classes=46,
                classes_attended=27,
            ),
            Attendance(
                student_id=by_usn["1MS23AI007"].id,
                subject="Machine Learning",
                total_classes=50,
                classes_attended=44,
            ),
            Attendance(
                student_id=by_usn["1MS23AI019"].id,
                subject="Knowledge Representation",
                total_classes=45,
                classes_attended=31,
            ),
            Attendance(
                student_id=by_usn["1MS23IS011"].id,
                subject="Cloud Computing",
                total_classes=46,
                classes_attended=40,
            ),
            Attendance(
                student_id=by_usn["1MS23IS022"].id,
                subject="Cloud Computing",
                total_classes=48,
                classes_attended=29,
            ),
            Attendance(
                student_id=by_usn["1MS23EC005"].id,
                subject="Digital Signal Processing",
                total_classes=46,
                classes_attended=36,
            ),
        ]
        db.add_all(sample_attendance)

        sample_alerts = [
            Alert(
                student_id=by_usn["1MS23CS029"].id,
                attendance_percentage=58.7,
                previous_severity=None,
                severity="CRITICAL",
                triggered_rule_id="R003",
                message=(
                    "[R003 | CRITICAL] Rohan Kulkarni (1MS23CS029): Critical attendance "
                    "shortage detected (below 65.00%). Current attendance: 58.70%. "
                    "Immediate improvement is required."
                ),
                status="ACTIVE",
            ),
            Alert(
                student_id=by_usn["1MS23IS022"].id,
                attendance_percentage=60.42,
                previous_severity="WARNING",
                severity="CRITICAL",
                triggered_rule_id="R003",
                message=(
                    "[R003 | CRITICAL] Siddharth Rao (1MS23IS022): Critical attendance "
                    "shortage detected (below 65.00%). Current attendance: 60.42%. "
                    "Immediate improvement is required."
                ),
                status="ACTIVE",
            ),
            Alert(
                student_id=by_usn["1MS23CS014"].id,
                attendance_percentage=70.83,
                previous_severity=None,
                severity="WARNING",
                triggered_rule_id="R002",
                message=(
                    "[R002 | WARNING] Diya Nair (1MS23CS014): Attendance is below the "
                    "required threshold (75.00%). Current attendance: 70.83%."
                ),
                status="ACTIVE",
            ),
            Alert(
                student_id=by_usn["1MS23AI019"].id,
                attendance_percentage=68.89,
                previous_severity=None,
                severity="WARNING",
                triggered_rule_id="R002",
                message=(
                    "[R002 | WARNING] Kabir Verma (1MS23AI019): Attendance is below the "
                    "required threshold (75.00%). Current attendance: 68.89%."
                ),
                status="ACTIVE",
            ),
            Alert(
                student_id=by_usn["1MS23CS001"].id,
                attendance_percentage=87.5,
                previous_severity="WARNING",
                severity="SAFE",
                triggered_rule_id="R001",
                message=(
                    "[R001 | SAFE] Aarav Sharma (1MS23CS001): Attendance is currently "
                    "within the required range. Current attendance: 87.50%."
                ),
                status="RESOLVED",
            ),
        ]
        db.add_all(sample_alerts)
        db.commit()

    _seed_subjects(db)
    _seed_auth_accounts(db)
