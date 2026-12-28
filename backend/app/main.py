"""FastAPI application entrypoint for GRUHASEVA."""

from contextlib import asynccontextmanager
import json
import logging
from pathlib import Path
import sys
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

# Ensure repository root is on sys.path so `ai_services` package imports cleanly
ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.config.settings import get_settings
from app.database.base import Base
from app.database.seed import seed_database
from app.database.session import SessionLocal, engine
import app.models  # noqa: F401 - register all 27 ORM tables
from app.models.intelligence import DamageImage, ModelVersion
from app.middleware.rate_limit import RateLimitMiddleware
from app.routers import admin, ai, auth, bookings, communication, customers, providers, reviews, services

logger = logging.getLogger("gruhaseva")
settings = get_settings()


def _sync_model_versions(db) -> None:
    """Register trained AI/ML model metadata into model_versions if missing."""
    summary_file = ROOT_DIR / "ai_services" / "evaluation_summary.json"
    if not summary_file.exists():
        return
    if db.query(ModelVersion).first() is not None:
        return
    summary = json.loads(summary_file.read_text(encoding="utf-8"))
    for mod_name, metrics in summary.items():
        algo = metrics.get("selected_model") or metrics.get("architecture") or mod_name
        db.add(
            ModelVersion(
                module_name=mod_name,
                version_tag="v1.0.0",
                algorithm_name=str(algo),
                metrics_json=json.dumps(metrics),
                is_active=True,
            )
        )
    db.commit()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    if settings.is_production:
        if settings.using_default_jwt_secret:
            logger.warning("SECURITY WARNING: Default/placeholder JWT_SECRET_KEY detected in production.")
        if settings.normalized_database_url.startswith("sqlite"):
            logger.warning(
                "STORAGE WARNING: Using SQLite in production. Configure a persistent PostgreSQL DATABASE_URL."
            )
        if settings.UPLOAD_STORAGE_BACKEND == "local":
            logger.warning(
                "STORAGE WARNING: Local container uploads are ephemeral on free PaaS hosts."
            )
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if settings.AUTO_SEED_DEMO_DATA:
            seed_database(db)
        _sync_model_versions(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="GRUHASEVA (ಗೃಹಸೇವೆ) API",
    description="AI-Powered Intelligent Home Service Management and Predictive Maintenance Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=r"^https://gruhaseva(-[a-z0-9-]+)?\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware)


@app.middleware("http")
async def _static_cache_headers(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith(("/static/", "/assets/")):
        response.headers.setdefault("Cache-Control", "public, max-age=3600")
    return response

uploads_dir = Path(settings.UPLOAD_DIR)
uploads_dir.mkdir(parents=True, exist_ok=True)


@app.get("/uploads/damage/{filename}", include_in_schema=False)
def serve_damage_upload_with_db_fallback(filename: str):
    disk_file = uploads_dir / "damage" / Path(filename).name
    if disk_file.exists():
        return FileResponse(disk_file)
    db = SessionLocal()
    try:
        dmg = db.query(DamageImage).filter(DamageImage.filename == Path(filename).name).first()
        if not dmg:
            raise HTTPException(status_code=404, detail="Damage image not found")
        return Response(content=dmg.image_bytes, media_type=dmg.mime_type)
    finally:
        db.close()


app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

app.include_router(auth.router, prefix=settings.API_PREFIX)
app.include_router(customers.router, prefix=settings.API_PREFIX)
app.include_router(providers.router, prefix=settings.API_PREFIX)
app.include_router(services.router, prefix=settings.API_PREFIX)
app.include_router(bookings.router, prefix=settings.API_PREFIX)
app.include_router(reviews.router, prefix=settings.API_PREFIX)
app.include_router(communication.router, prefix=settings.API_PREFIX)
app.include_router(admin.router, prefix=settings.API_PREFIX)
app.include_router(ai.router, prefix=settings.API_PREFIX)


@app.get("/health", tags=["System"])
def health_check():
    db_status = "connected"
    status_code = 200
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"
        status_code = 503

    payload = {
        "status": "healthy" if status_code == 200 else "degraded",
        "service": "GRUHASEVA Backend API",
        "version": "1.0.0",
        "database": db_status,
        "upload_storage": settings.UPLOAD_STORAGE_BACKEND,
        "ephemeral_uploads": settings.UPLOAD_STORAGE_BACKEND == "local" and settings.is_production,
    }
    if status_code != 200:
        return JSONResponse(status_code=status_code, content=payload)
    return payload


FRONTEND_DIST_DIR = ROOT_DIR / "frontend" / "dist"
BUILTIN_STATIC_DIR = Path(__file__).resolve().parent / "static"
BUILTIN_STATIC_DIR.mkdir(parents=True, exist_ok=True)


def _resolve_web_index() -> Path | None:
    dist_index = FRONTEND_DIST_DIR / "index.html"
    if dist_index.exists():
        return dist_index
    builtin_index = BUILTIN_STATIC_DIR / "index.html"
    if builtin_index.exists():
        return builtin_index
    return None


if (FRONTEND_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="frontend-assets")
app.mount("/static", StaticFiles(directory=str(BUILTIN_STATIC_DIR)), name="builtin-static")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if full_path.startswith(("api/", "uploads/", "docs", "redoc", "openapi.json")):
        raise HTTPException(status_code=404, detail="Endpoint not found")
    index_file = _resolve_web_index()
    if index_file is None:
        return {"message": "GRUHASEVA API running. Visit /docs for OpenAPI documentation."}
    return FileResponse(
        index_file,
        headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
    )
