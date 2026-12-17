from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings

is_sqlite = settings.DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {"prepare_threshold": 0}

engine_kwargs = {
    "connect_args": connect_args,
    "pool_pre_ping": True,
}
if not is_sqlite:
    engine_kwargs["pool_recycle"] = 300

engine = create_engine(
    settings.DATABASE_URL,
    **engine_kwargs,
)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


USER_OWNED_TABLES = (
    "patients",
    "appointments",
    "invoices",
    "payments",
    "prescriptions",
    "test_results",
    "education_articles",
    "communication_logs",
    "clinic_documents",
    "clinic_settings",
)


def apply_postgres_rls_policies() -> None:
    """Enable PostgreSQL Row-Level Security on user-owned tables when using PostgreSQL."""
    if is_sqlite:
        return
    with engine.begin() as conn:
        conn.execute(text("SELECT pg_advisory_xact_lock(9482716);"))
        for tbl in USER_OWNED_TABLES:
            conn.execute(text(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;"))
            conn.execute(text(f"DROP POLICY IF EXISTS {tbl}_owner_isolation ON {tbl};"))
            conn.execute(
                text(
                    f"""
                    CREATE POLICY {tbl}_owner_isolation ON {tbl}
                    USING (
                        NULLIF(current_setting('app.current_user_id', true), '') IS NULL
                        OR owner_user_id = NULLIF(current_setting('app.current_user_id', true), '')::integer
                    )
                    WITH CHECK (
                        NULLIF(current_setting('app.current_user_id', true), '') IS NULL
                        OR owner_user_id = NULLIF(current_setting('app.current_user_id', true), '')::integer
                    );
                    """
                )
            )


def bind_db_user_context(db, user_id: int) -> None:
    """Bind current user ID into PostgreSQL session setting for RLS defense-in-depth."""
    if not is_sqlite:
        db.execute(text("SELECT set_config('app.current_user_id', :uid, true);"), {"uid": str(user_id)})
