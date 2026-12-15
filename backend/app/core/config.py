import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent
if os.environ.get("CLINIC_DATA_DIR"):
    DATA_DIR = Path(os.environ["CLINIC_DATA_DIR"])
elif os.environ.get("VERCEL"):
    DATA_DIR = Path("/tmp/intellymed-clinic-data")
else:
    DATA_DIR = BASE_DIR
DATA_DIR.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    APP_NAME: str = "IntellyMed Clinic Billing & Management ERP"
    API_PREFIX: str = "/api"
    SECRET_KEY: str = os.environ.get("CLINIC_SECRET_KEY", "intellymed-clinic-erp-secret-key-change-in-prod-2026")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12

    # SQLite by default; swap to postgresql+psycopg://... for PostgreSQL
    DATABASE_URL: str = os.environ.get(
        "DATABASE_URL",
        f"sqlite:///{(DATA_DIR / 'clinic_erp.db').as_posix()}",
    )

    UPLOAD_DIR: Path = DATA_DIR / "uploads"
    BACKUP_DIR: Path = DATA_DIR / "backups"

    model_config = SettingsConfigDict(extra="ignore")


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.BACKUP_DIR.mkdir(parents=True, exist_ok=True)
