from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.models import AuditLog, ClinicSettings, SecurityEvent, User


def ensure_user_clinic_settings(db: Session, user: User) -> ClinicSettings:
    """Create a clean default clinic settings row for a user if missing."""
    existing = db.query(ClinicSettings).filter(ClinicSettings.owner_user_id == user.id).first()
    if existing:
        return existing
    cs = ClinicSettings(
        owner_user_id=user.id,
        clinic_name=f"{user.full_name.split(' ')[0]}'s Clinic" if user.full_name else "My Clinic",
        tagline="Patient Care & Smart Clinic Billing",
        address="",
        phone=user.phone or "",
        email=user.email,
        currency_code="USD",
        currency_symbol="$",
        default_tax_percent=0.0,
        invoice_prefix="#",
        invoice_footer="Thank you for visiting our clinic.",
    )
    db.add(cs)
    db.flush()
    return cs


def migrate_existing_users(db: Session) -> None:
    """
    Safely migrate any existing pending accounts to active status without touching
    passwords, user IDs, roles, or existing clinic data. Drop obsolete otp_challenges table if present.
    """
    pending_users = db.query(User).filter(User.account_status == "pending").all()
    for u in pending_users:
        u.account_status = "active"
        u.email_verified = True
        u.is_active = True
        ensure_user_clinic_settings(db, u)
    if pending_users:
        db.add(
            SecurityEvent(
                event_type="USER_MIGRATION_OTP_REMOVED",
                details=f"Migrated {len(pending_users)} existing pending account(s) to active status.",
            )
        )
        db.commit()

    inspector = inspect(db.bind)
    if "otp_challenges" in inspector.get_table_names():
        db.execute(text("DROP TABLE IF EXISTS otp_challenges;"))
        db.commit()
    if "refresh_sessions" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("refresh_sessions")}
        if "rotated_at" not in cols:
            db.execute(text("ALTER TABLE refresh_sessions ADD COLUMN rotated_at TIMESTAMP NULL;"))
            db.commit()


def seed_database_if_empty(db: Session) -> None:
    """
    Bootstrap ONLY an explicit environment-configured admin account if provided.
    Never creates hardcoded demo accounts, demo passwords, or fake clinic analytics.
    """
    migrate_existing_users(db)

    if not settings.ADMIN_EMAIL or not settings.ADMIN_PASSWORD:
        return

    admin_email = settings.ADMIN_EMAIL.strip().lower()
    admin_user = db.query(User).filter(User.email == admin_email).first()
    if not admin_user:
        admin_user = User(
            username=admin_email,
            full_name=settings.ADMIN_FULL_NAME.strip() or "System Administrator",
            email=admin_email,
            password_hash=hash_password(settings.ADMIN_PASSWORD),
            role="admin",
            email_verified=True,
            account_status="active",
            subscription_status="pro",
            is_active=True,
        )
        db.add(admin_user)
        db.flush()
        ensure_user_clinic_settings(db, admin_user)
        db.add(
            SecurityEvent(
                user_id=admin_user.id,
                email=admin_email,
                event_type="ADMIN_BOOTSTRAP",
                details="Provisioned administrator account from server environment configuration.",
            )
        )
        db.add(
            AuditLog(
                owner_user_id=admin_user.id,
                username=admin_email,
                action="ADMIN_BOOTSTRAP",
                entity_type="User",
                entity_id=str(admin_user.id),
                details="Administrator initialized via environment variables.",
            )
        )
        db.commit()
