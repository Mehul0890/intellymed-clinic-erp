import os
import secrets
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent
if os.environ.get("CLINIC_DATA_DIR"):
    DATA_DIR = Path(os.environ["CLINIC_DATA_DIR"])
elif os.environ.get("VERCEL"):
    DATA_DIR = Path("/tmp/intellymed-clinic-data")
else:
    DATA_DIR = BASE_DIR
DATA_DIR.mkdir(parents=True, exist_ok=True)


def _resolve_secret_key() -> str:
    env_key = os.environ.get("SECRET_KEY") or os.environ.get("CLINIC_SECRET_KEY")
    if env_key:
        return env_key
    return secrets.token_urlsafe(48)


def _normalize_database_url() -> str:
    raw = (
        os.environ.get("DATABASE_URL")
        or os.environ.get("POSTGRES_URL")
        or os.environ.get("POSTGRES_PRISMA_URL")
        or ""
    ).strip()
    if raw:
        if raw.startswith("postgres://"):
            return "postgresql+psycopg://" + raw[len("postgres://"):]
        if raw.startswith("postgresql://") and "+psycopg" not in raw:
            return "postgresql+psycopg://" + raw[len("postgresql://"):]
        return raw
    return f"sqlite:///{(DATA_DIR / 'clinic_erp.db').as_posix()}"


class Settings(BaseSettings):
    APP_NAME: str = "IntellyMed Clinic Billing & Management ERP"
    API_PREFIX: str = "/api"
    SECRET_KEY: str = _resolve_secret_key()
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    RESET_TOKEN_EXPIRE_MINUTES: int = 15

    IS_PRODUCTION: bool = bool(
        os.environ.get("VERCEL_ENV") == "production" or os.environ.get("ENVIRONMENT") == "production"
    )

    APP_URL: str = os.environ.get(
        "APP_URL",
        "https://intellymed-clinic-erp.vercel.app" if os.environ.get("VERCEL") else "http://localhost:5173",
    )

    DATABASE_URL: str = _normalize_database_url()

    ALLOWED_ORIGINS_RAW: str = os.environ.get(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,https://intellymed-clinic-erp.vercel.app",
    )

    # Email configuration for password reset links & security alerts (Custom SMTP or Resend)
    RESEND_API_KEY: str = os.environ.get("RESEND_API_KEY", "")
    EMAIL_FROM: str = os.environ.get("EMAIL_FROM", "")
    SMTP_HOST: str = os.environ.get("SMTP_HOST", "")
    SMTP_PORT: int = int(os.environ.get("SMTP_PORT", "587"))
    SMTP_USER: str = os.environ.get("SMTP_USER", "")
    SMTP_PASSWORD: str = os.environ.get("SMTP_PASSWORD", "")
    SMTP_USE_TLS: bool = os.environ.get("SMTP_USE_TLS", "true").lower() == "true"

    # Controlled Admin Bootstrap via environment variables only
    ADMIN_EMAIL: str = os.environ.get("ADMIN_EMAIL", "")
    ADMIN_PASSWORD: str = os.environ.get("ADMIN_PASSWORD", "")
    ADMIN_FULL_NAME: str = os.environ.get("ADMIN_FULL_NAME", "System Administrator")

    UPLOAD_DIR: Path = DATA_DIR / "uploads"
    BACKUP_DIR: Path = DATA_DIR / "backups"

    @property
    def allowed_origins(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS_RAW.split(",") if o.strip()]

    model_config = SettingsConfigDict(extra="ignore")


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.BACKUP_DIR.mkdir(parents=True, exist_ok=True)
