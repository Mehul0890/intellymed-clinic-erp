from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.models import AuditLog, ClinicSettings, SecurityEvent, User


def ensure_user_clinic_settings(db: Session, user: User) -> ClinicSettings:
    """Create a clean default clinic settings row for a verified user if missing."""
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


def seed_database_if_empty(db: Session) -> None:
    """
    Bootstrap ONLY an explicit environment-configured admin account if provided.
    Never creates hardcoded demo accounts, demo passwords, or fake clinic analytics.
    """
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
