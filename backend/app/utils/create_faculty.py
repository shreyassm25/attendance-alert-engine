import argparse
import getpass

from app.database import SessionLocal, init_db
from app.schemas.auth import FacultyAccountCreate
from app.services.auth_service import create_faculty_account


def main() -> None:
    """Provision an initial or additional faculty account via CLI."""
    parser = argparse.ArgumentParser(description="Create a faculty administrator account.")
    parser.add_argument("--username", required=True, help="Faculty ID / username (e.g. FAC001)")
    parser.add_argument("--email", required=True, help="Faculty email address")
    parser.add_argument("--name", required=True, help="Faculty full name")
    parser.add_argument("--password", help="Password (prompted securely if omitted)")
    args = parser.parse_args()

    password = args.password or getpass.getpass("Faculty password (min 8 chars): ")
    payload = FacultyAccountCreate(
        username=args.username,
        email=args.email,
        full_name=args.name,
        password=password,
    )

    init_db()
    with SessionLocal() as db:
        user = create_faculty_account(db, payload)
        print(f"Created faculty account: {user.username} ({user.email})")


if __name__ == "__main__":
    main()
