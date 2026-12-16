"""
Controlled CLI tool to create or promote an Administrator account securely.
Usage:
  python scripts/create_admin.py --email admin@clinic.com --name "Clinic Admin"
You will be prompted securely via getpass for the password (never stored in code).
"""
import argparse
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password, validate_password_strength
from app.models.models import SecurityEvent, User
from app.services.seed_service import ensure_user_clinic_settings


def main() -> None:
    parser = argparse.ArgumentParser(description="Create an IntellyMed ERP Admin account.")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument("--name", default="System Administrator", help="Admin full name")
    args = parser.parse_args()

    email = args.email.strip().lower()
    password = getpass.getpass("Enter strong admin password: ")
    confirm = getpass.getpass("Confirm admin password: ")
    if password != confirm:
        print("Error: Passwords do not match.")
        sys.exit(1)
    validate_password_strength(password)

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if user:
            user.full_name = args.name.strip()
            user.password_hash = hash_password(password)
            user.role = "admin"
            user.email_verified = True
            user.account_status = "active"
            user.is_active = True
            user.token_version += 1
        else:
            user = User(
                username=email,
                full_name=args.name.strip(),
                email=email,
                password_hash=hash_password(password),
                role="admin",
                email_verified=True,
                account_status="active",
                subscription_status="pro",
                is_active=True,
            )
            db.add(user)
            db.flush()
        ensure_user_clinic_settings(db, user)
        db.add(
            SecurityEvent(
                user_id=user.id,
                email=email,
                event_type="ADMIN_CLI_PROVISIONED",
                details="Administrator provisioned via controlled CLI script.",
            )
        )
        db.commit()
        print(f"Admin account ready for {email}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
