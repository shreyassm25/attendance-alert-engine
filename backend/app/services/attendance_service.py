from collections.abc import Sequence
from typing import Any

import pandas as pd

from app.models.alert_rule import AlertRule
from app.models.attendance import Attendance
from app.models.student import Student
from app.schemas.alert import AlertSeverity
from app.schemas.attendance import AttendanceResponse
from app.schemas.report import (
    DepartmentAttendanceSummaryItem,
    LowAttendanceStudentItem,
    StudentAttendanceSummaryItem,
)
from app.schemas.student import StudentResponse


def validate_attendance_counts(classes_attended: int, total_classes: int) -> None:
    """Validate attendance count bounds before calculation or persistence."""
    if total_classes <= 0:
        raise ValueError("Total classes must be greater than zero.")
    if classes_attended < 0:
        raise ValueError("Classes attended cannot be negative.")
    if classes_attended > total_classes:
        raise ValueError("Classes attended cannot exceed total classes.")


def calculate_attendance_percentage(classes_attended: int, total_classes: int) -> float:
    """Compute bounded attendance percentage from attended and total classes."""
    if total_classes <= 0:
        return 0.0
    if classes_attended < 0:
        return 0.0
    raw = (classes_attended / total_classes) * 100.0
    return round(min(100.0, max(0.0, raw)), 2)


def classify_attendance_severity(
    percentage: float,
    safe_threshold: float,
    warning_threshold: float,
    critical_threshold: float,
) -> AlertSeverity:
    """Classify an attendance percentage against configured rule thresholds."""
    if percentage >= safe_threshold:
        return "SAFE"
    if percentage < critical_threshold:
        return "CRITICAL"
    return "WARNING"


def compute_student_attendance_metrics(
    student: Student,
    rule: AlertRule,
) -> dict[str, Any]:
    """Aggregate attendance counts, percentage, and severity for one student."""
    records = student.attendance_records or []
    classes_attended = sum(rec.classes_attended for rec in records)
    total_classes = sum(rec.total_classes for rec in records)
    percentage = calculate_attendance_percentage(classes_attended, total_classes)
    severity: AlertSeverity = (
        "SAFE"
        if total_classes == 0
        else classify_attendance_severity(
            percentage=percentage,
            safe_threshold=rule.safe_threshold,
            warning_threshold=rule.warning_threshold,
            critical_threshold=rule.critical_threshold,
        )
    )
    return {
        "classes_attended": classes_attended,
        "total_classes": total_classes,
        "attendance_percentage": percentage,
        "severity": severity,
        "subject_count": len(records),
    }


def serialize_student(student: Student, rule: AlertRule) -> StudentResponse:
    """Build a StudentResponse including calculated attendance metrics."""
    metrics = compute_student_attendance_metrics(student, rule)
    return StudentResponse(
        id=student.id,
        usn=student.usn,
        name=student.name,
        department=student.department,
        semester=student.semester,
        section=student.section,
        email=student.email,
        created_at=student.created_at,
        classes_attended=metrics["classes_attended"],
        total_classes=metrics["total_classes"],
        attendance_percentage=metrics["attendance_percentage"],
        severity=metrics["severity"],
    )


def serialize_attendance(record: Attendance) -> AttendanceResponse:
    """Build an AttendanceResponse with student metadata and calculated percentage."""
    student = record.student
    return AttendanceResponse(
        id=record.id,
        student_id=record.student_id,
        student_name=student.name,
        student_usn=student.usn,
        department=student.department,
        semester=student.semester,
        section=student.section,
        subject=record.subject,
        total_classes=record.total_classes,
        classes_attended=record.classes_attended,
        attendance_percentage=calculate_attendance_percentage(
            record.classes_attended, record.total_classes
        ),
        updated_at=record.updated_at,
    )


def build_student_attendance_summaries(
    students: Sequence[Student],
    rule: AlertRule,
) -> list[StudentAttendanceSummaryItem]:
    """Generate student-wise attendance summary rows."""
    summaries: list[StudentAttendanceSummaryItem] = []
    for student in students:
        metrics = compute_student_attendance_metrics(student, rule)
        summaries.append(
            StudentAttendanceSummaryItem(
                student_id=student.id,
                usn=student.usn,
                name=student.name,
                department=student.department,
                semester=student.semester,
                email=student.email,
                classes_attended=metrics["classes_attended"],
                total_classes=metrics["total_classes"],
                attendance_percentage=metrics["attendance_percentage"],
                severity=metrics["severity"],
                subject_count=metrics["subject_count"],
            )
        )
    return summaries


def build_department_attendance_summaries(
    students: Sequence[Student],
    rule: AlertRule,
) -> list[DepartmentAttendanceSummaryItem]:
    """Aggregate department-wise attendance averages and severity counts using Pandas."""
    student_summaries = build_student_attendance_summaries(students, rule)
    if not student_summaries:
        return []

    df = pd.DataFrame(
        [
            {
                "department": item.department,
                "attendance_percentage": item.attendance_percentage,
                "is_safe": int(item.severity == "SAFE"),
                "is_warning": int(item.severity == "WARNING"),
                "is_critical": int(item.severity == "CRITICAL"),
            }
            for item in student_summaries
        ]
    )

    grouped = (
        df.groupby("department", as_index=False)
        .agg(
            total_students=("department", "count"),
            average_attendance=("attendance_percentage", "mean"),
            safe_count=("is_safe", "sum"),
            warning_count=("is_warning", "sum"),
            critical_count=("is_critical", "sum"),
        )
        .sort_values("department")
    )

    return [
        DepartmentAttendanceSummaryItem(
            department=str(row["department"]),
            total_students=int(row["total_students"]),
            average_attendance=round(float(row["average_attendance"]), 2),
            safe_count=int(row["safe_count"]),
            warning_count=int(row["warning_count"]),
            critical_count=int(row["critical_count"]),
        )
        for _, row in grouped.iterrows()
    ]


def build_low_attendance_list(
    students: Sequence[Student],
    rule: AlertRule,
    threshold: float | None = None,
) -> list[LowAttendanceStudentItem]:
    """Return students with recorded classes falling below the threshold."""
    cutoff = rule.safe_threshold if threshold is None else threshold
    summaries = build_student_attendance_summaries(students, rule)
    low_items = [
        LowAttendanceStudentItem(
            **item.model_dump(),
            shortfall_percentage=round(max(0.0, cutoff - item.attendance_percentage), 2),
        )
        for item in summaries
        if item.total_classes > 0 and item.attendance_percentage < cutoff
    ]
    low_items.sort(key=lambda item: item.attendance_percentage)
    return low_items


def compute_dashboard_metrics(
    students: Sequence[Student],
    rule: AlertRule,
) -> dict[str, Any]:
    """Compute overall KPI counts and average attendance for the dashboard."""
    total_students = len(students)
    if total_students == 0:
        return {
            "total_students": 0,
            "average_attendance": 0.0,
            "safe_count": 0,
            "warning_count": 0,
            "critical_count": 0,
        }

    summaries = build_student_attendance_summaries(students, rule)
    avg_attendance = round(
        sum(item.attendance_percentage for item in summaries) / total_students, 2
    )
    return {
        "total_students": total_students,
        "average_attendance": avg_attendance,
        "safe_count": sum(1 for item in summaries if item.severity == "SAFE"),
        "warning_count": sum(1 for item in summaries if item.severity == "WARNING"),
        "critical_count": sum(1 for item in summaries if item.severity == "CRITICAL"),
    }
