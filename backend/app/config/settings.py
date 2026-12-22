"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]
DEFAULT_SQLITE_PATH = ROOT_DIR / "backend" / "gruhaseva.db"
DEV_DEFAULT_JWT_SECRET = "gruhaseva-dev-secret-key-change-in-production-min-32-chars"


def normalize_database_url(url: str) -> str:
    """Normalize hosted PostgreSQL connection strings for SQLAlchemy 2 + psycopg2."""
    cleaned = (url or "").strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg2://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://") and "+psycopg" not in cleaned.split("://", 1)[0]:
        return "postgresql+psycopg2://" + cleaned[len("postgresql://") :]
    return cleaned


class Settings(BaseSettings):
    """Centralized settings with environment variable overrides."""

    APP_NAME: str = "GRUHASEVA"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_PREFIX: str = "/api"
    PORT: int = 8000

    JWT_SECRET_KEY: str = DEV_DEFAULT_JWT_SECRET
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120

    DATABASE_URL: str = f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"
    AUTO_SEED_DEMO_DATA: bool = True

    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:3000,http://localhost:8080,http://127.0.0.1:8080"
    )

    UPLOAD_DIR: str = str((ROOT_DIR / "backend" / "uploads").as_posix())
    UPLOAD_STORAGE_BACKEND: str = "local"  # "local" (ephemeral on free PaaS) or "external"
    MAX_UPLOAD_SIZE_MB: int = 10

    RATE_LIMIT_REQUESTS: int = 120
    RATE_LIMIT_WINDOW_SECONDS: int = 60

    # Optional third-party APIs (never required for core functionality)
    OPENAI_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    STRIPE_SECRET_KEY: str = ""
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    MAPS_API_KEY: str = ""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def normalized_database_url(self) -> str:
        return normalize_database_url(self.DATABASE_URL)

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.lower() in ("production", "prod")

    @property
    def cors_origins_list(self) -> List[str]:
        origins = []
        for raw in self.CORS_ORIGINS.split(","):
            cleaned = raw.strip().rstrip("/")
            if cleaned:
                origins.append(cleaned)
        return origins

    @property
    def using_default_jwt_secret(self) -> bool:
        return self.JWT_SECRET_KEY == DEV_DEFAULT_JWT_SECRET or "change-this" in self.JWT_SECRET_KEY.lower()


@lru_cache
def get_settings() -> Settings:
    return Settings()
