"""Tests for Kannada chatbot responses, health check DB probe, and deployment config helpers."""

import io
import os
from pathlib import Path
import sys
from PIL import Image
import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TEST_DB = ROOT_DIR / "tests" / "backend" / "test_i18n_deploy.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

from app.config.settings import Settings, normalize_database_url  # noqa: E402
from app.main import app  # noqa: E402
from app.database.base import Base  # noqa: E402
from app.database.session import engine, SessionLocal  # noqa: E402
from app.database.seed import seed_database  # noqa: E402


@pytest.fixture(scope="module")
def client():
    if TEST_DB.exists():
        TEST_DB.unlink()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_database(db)
    db.close()

    with TestClient(app) as c:
        yield c

    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()


def _login(client: TestClient, email: str, password: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _has_kannada(text: str) -> bool:
    return any("\u0c80" <= ch <= "\u0cff" for ch in text)


def test_health_includes_database_and_storage_info(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert data["database"] == "connected"
    assert "upload_storage" in data
    assert "ephemeral_uploads" in data


def test_database_url_normalization():
    assert (
        normalize_database_url("postgres://user:pass@host:5432/db?sslmode=require")
        == "postgresql+psycopg2://user:pass@host:5432/db?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql://user:pass@host:5432/db")
        == "postgresql+psycopg2://user:pass@host:5432/db"
    )
    assert (
        normalize_database_url("postgresql+psycopg2://user:pass@host:5432/db")
        == "postgresql+psycopg2://user:pass@host:5432/db"
    )
    assert normalize_database_url("sqlite:///./gruhaseva.db") == "sqlite:///./gruhaseva.db"


def test_cors_origins_strips_trailing_slash():
    s = Settings(CORS_ORIGINS="https://gruhaseva.onrender.com/, http://localhost:5173/ , ")
    assert s.cors_origins_list == [
        "https://gruhaseva.onrender.com",
        "http://localhost:5173",
    ]


def test_chatbot_kannada_and_english_responses(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    headers = {"Authorization": f"Bearer {cust_token}"}

    # Default English booking lookup
    en_res = client.post("/api/ai/chat", headers=headers, json={"message": "What is my booking status?"})
    assert en_res.status_code == 200
    assert "booking" in en_res.json()["reply"].lower()
    assert not _has_kannada(en_res.json()["reply"])

    # Kannada booking lookup (retains booking code)
    kn_booking = client.post(
        "/api/ai/chat",
        headers=headers,
        json={"message": "ನನ್ನ ಬುಕಿಂಗ್ ಸ್ಥಿತಿ ಏನು?", "language": "kn"},
    )
    assert kn_booking.status_code == 200
    reply = kn_booking.json()["reply"]
    assert _has_kannada(reply)
    assert "GS-" in reply  # database booking code preserved untranslated

    # Kannada pricing catalog
    kn_price = client.post(
        "/api/ai/chat",
        headers=headers,
        json={"message": "ಸೇವೆಗಳ ದರ ಎಷ್ಟು?", "language": "kn"},
    )
    assert kn_price.status_code == 200
    assert _has_kannada(kn_price.json()["reply"])
    assert kn_price.json()["intent"] == "service_catalog_lookup"

    # Kannada provider lookup (retains provider names)
    kn_prov = client.post(
        "/api/ai/chat",
        headers=headers,
        json={"message": "ಪರಿಶೀಲಿಸಿದ ಪೂರೈಕೆದಾರರು ಯಾರು?", "language": "kn"},
    )
    assert kn_prov.status_code == 200
    assert _has_kannada(kn_prov.json()["reply"])
    assert kn_prov.json()["intent"] == "provider_lookup"

    # Kannada KB retrieval
    kn_kb = client.post(
        "/api/ai/chat",
        headers=headers,
        json={"message": "ರದ್ದತಿ ನೀತಿ ಏನು?", "language": "kn"},
    )
    assert kn_kb.status_code == 200
    assert _has_kannada(kn_kb.json()["reply"])
    assert "kb:kb_cancellation_policy" in kn_kb.json()["sources"]

    # Kannada fallback
    kn_fb = client.post(
        "/api/ai/chat",
        headers=headers,
        json={"message": "hello xyz123", "language": "kn"},
    )
    assert kn_fb.status_code == 200
    assert _has_kannada(kn_fb.json()["reply"])

    # Invalid language rejected
    bad_lang = client.post("/api/ai/chat", json={"message": "hi", "language": "fr"})
    assert bad_lang.status_code == 422


def test_damage_upload_reports_storage_metadata(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    img = Image.new("RGB", (32, 32), color=(120, 140, 160))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    res = client.post(
        "/api/bookings/upload-damage",
        headers={"Authorization": f"Bearer {cust_token}"},
        files={"file": ("test.png", buf, "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["image_path"].startswith("/uploads/damage/")
    assert "storage_backend" in data
    assert "persistent" in data

    # Cleanup uploaded test file
    uploaded_file = ROOT_DIR / "backend" / "uploads" / "damage" / data["filename"]
    if uploaded_file.exists():
        uploaded_file.unlink()
