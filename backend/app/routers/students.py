from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.security import require_authenticated_user, require_faculty
from app.database import get_db
from app.models.student import Student
from app.models.user import User
from app.schemas.student import StudentCreate, StudentResponse, StudentUpdate
from app.services.alert_service import get_or_create_active_rule
from app.services.attendance_service import serialize_student

router = APIRouter(prefix="/api/students", tags=["Students"])


@router.post("", response_model=StudentResponse, status_code=status.HTTP_201_CREATED)
def create_student(
    payload: StudentCreate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> StudentResponse:
    """Create a new student record with duplicate USN protection."""
    existing = db.query(Student).filter(Student.usn == payload.usn).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"USN '{payload.usn}' already exists.",
        )

    student = Student(
        usn=payload.usn,
        name=payload.name,
        department=payload.department,
        semester=payload.semester,
        section=payload.section,
        email=payload.email,
    )
    try:
        db.add(student)
        db.commit()
        db.refresh(student)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"USN '{payload.usn}' already exists.",
        ) from exc

    rule = get_or_create_active_rule(db)
    return serialize_student(student, rule)


@router.get("", response_model=list[StudentResponse])
def list_students(
    search: str | None = Query(default=None, description="Filter by name, USN, or email"),
    department: str | None = Query(default=None, description="Filter by department"),
    semester: int | None = Query(default=None, ge=1, le=8, description="Filter by semester"),
    section: str | None = Query(default=None, description="Filter by section"),
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> list[StudentResponse]:
    """List all students with optional search, department, semester, and section filters."""
    query = db.query(Student).options(selectinload(Student.attendance_records))

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Student.name.ilike(term),
                Student.usn.ilike(term),
                Student.email.ilike(term),
            )
        )
    if department and department.strip():
        query = query.filter(Student.department == department.strip())
    if semester is not None:
        query = query.filter(Student.semester == semester)
    if section and section.strip():
        query = query.filter(Student.section == section.strip().upper())

    students = query.order_by(Student.usn.asc(), Student.id.desc()).all()
    rule = get_or_create_active_rule(db)
    return [serialize_student(student, rule) for student in students]


@router.get("/{student_id}", response_model=StudentResponse)
def get_student(
    student_id: int,
    current_user: User = Depends(require_authenticated_user),
    db: Session = Depends(get_db),
) -> StudentResponse:
    """Retrieve a single student by ID (faculty or owning student only)."""
    if current_user.role == "STUDENT" and current_user.student_id != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to view another student's profile.",
        )
    student = (
        db.query(Student)
        .options(selectinload(Student.attendance_records))
        .filter(Student.id == student_id)
        .first()
    )
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student with id {student_id} not found.",
        )
    rule = get_or_create_active_rule(db)
    return serialize_student(student, rule)


@router.put("/{student_id}", response_model=StudentResponse)
def update_student(
    student_id: int,
    payload: StudentUpdate,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> StudentResponse:
    """Update an existing student's profile details."""
    student = (
        db.query(Student)
        .options(selectinload(Student.attendance_records))
        .filter(Student.id == student_id)
        .first()
    )
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student with id {student_id} not found.",
        )

    if payload.usn is not None and payload.usn != student.usn:
        duplicate = (
            db.query(Student)
            .filter(Student.usn == payload.usn, Student.id != student_id)
            .first()
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"USN '{payload.usn}' is already assigned to another student.",
            )
        student.usn = payload.usn

    if payload.name is not None:
        student.name = payload.name
    if payload.department is not None:
        student.department = payload.department
    if payload.semester is not None:
        student.semester = payload.semester
    if payload.section is not None:
        student.section = payload.section
    if payload.email is not None:
        student.email = payload.email

    try:
        db.commit()
        db.refresh(student)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Student update conflicts with an existing unique USN.",
        ) from exc

    rule = get_or_create_active_rule(db)
    return serialize_student(student, rule)


@router.delete("/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_student(
    student_id: int,
    _faculty: User = Depends(require_faculty),
    db: Session = Depends(get_db),
) -> None:
    """Delete a student and cascade-remove associated attendance and alerts."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student with id {student_id} not found.",
        )
    db.delete(student)
    db.commit()
