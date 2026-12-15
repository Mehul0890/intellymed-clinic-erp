from contextlib import asynccontextmanager
import threading
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.routers.auth_router import router as auth_router
from app.routers.billing_router import router as billing_router
from app.routers.clinical_router import router as clinical_router
from app.routers.core_router import router as core_router
from app.services.seed_service import seed_database_if_empty

_init_lock = threading.Lock()
_initialized = False


def ensure_initialized() -> None:
    global _initialized
    if _initialized:
        return
    with _init_lock:
        if _initialized:
            return
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            seed_database_if_empty(db)
        finally:
            db.close()
        _initialized = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_initialized()
    yield


app = FastAPI(title=settings.APP_NAME, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def init_db_middleware(request, call_next):
    ensure_initialized()
    return await call_next(request)


app.include_router(auth_router, prefix=settings.API_PREFIX)
app.include_router(core_router, prefix=settings.API_PREFIX)
app.include_router(billing_router, prefix=settings.API_PREFIX)
app.include_router(clinical_router, prefix=settings.API_PREFIX)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "app": settings.APP_NAME}
