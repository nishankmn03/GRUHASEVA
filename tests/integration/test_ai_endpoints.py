"""Integration Tests for all 8 AI/ML Endpoints."""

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

TEST_DB = ROOT_DIR / "tests" / "integration" / "test_ai_gruhaseva.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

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
    assert res.status_code == 200
    return res.json()["access_token"]


def test_nlp_complaint_classification(client: TestClient):
    res = client.post(
        "/api/ai/classify-complaint",
        json={"text": "Kitchen sink pipe leaking continuously and drain blocked"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["category_slug"] == "plumbing"
    assert 0.0 < data["confidence"] <= 1.0


def test_provider_recommendation_ml_and_rule(client: TestClient):
    res_ml = client.get("/api/ai/recommend-providers?category_slug=plumbing&mode=ml")
    assert res_ml.status_code == 200
    assert res_ml.json()["algorithm_used"] == "gradient_boosted_ranking"
    assert len(res_ml.json()["recommendations"]) >= 1

    res_rule = client.get("/api/ai/recommend-providers?category_slug=plumbing&mode=rule")
    assert res_rule.status_code == 200
    assert res_rule.json()["algorithm_used"] == "weighted_rule_baseline"


def test_demand_forecasting_admin_only(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    assert (
        client.get("/api/ai/demand-forecast", headers={"Authorization": f"Bearer {cust_token}"}).status_code
        == 403
    )

    admin_token = _login(client, "admin@gruhaseva.in", "Admin@123")
    res = client.get(
        "/api/ai/demand-forecast?horizon_days=7",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["forecast_points"]) == 7
    assert "model_used" in data


def test_damage_classification_cv(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    img = Image.new("RGB", (128, 128), color=(200, 175, 145))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    res = client.post(
        "/api/ai/classify-damage",
        headers={"Authorization": f"Bearer {cust_token}"},
        files={"file": ("wall_test.png", buf, "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert "suggested_service_category" in data
    assert "structural" in data["disclaimer"].lower()
    assert data["image_id"] is not None
    assert data["image_path"].startswith("/api/ai/damage-images/")

    # Stored photo is listed and retrievable
    gallery = client.get(
        "/api/ai/damage-images",
        headers={"Authorization": f"Bearer {cust_token}"},
    )
    assert gallery.status_code == 200
    assert any(g["id"] == data["image_id"] for g in gallery.json())

    served = client.get(data["image_path"])
    assert served.status_code == 200
    assert served.headers["content-type"].startswith("image/")

    # Customer can delete their stored damage photo cleanly
    del_res = client.delete(
        data["image_path"],
        headers={"Authorization": f"Bearer {cust_token}"},
    )
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
    assert client.get(data["image_path"]).status_code == 404


def test_damage_portrait_rejection(client: TestClient, monkeypatch):
    from ai_services.damage_classification import service as cv_svc

    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    img = Image.new("RGB", (128, 128), color=(210, 170, 145))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    monkeypatch.setattr(cv_svc, "_contains_human_face", lambda _img: True)
    res = client.post(
        "/api/ai/classify-damage",
        headers={"Authorization": f"Bearer {cust_token}"},
        files={"file": ("selfie.png", buf, "image/png")},
    )
    assert res.status_code == 422
    assert "portrait" in res.json()["detail"].lower()


def test_chatbot_grounded_response(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    res = client.post(
        "/api/ai/chat",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"message": "What is my booking status?"},
    )
    assert res.status_code == 200
    assert "booking" in res.json()["reply"].lower()


def test_intelligent_scheduling(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    svcs = client.get("/api/services").json()
    res = client.post(
        "/api/ai/schedule",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"service_id": svcs[0]["id"], "preferred_date": "2026-12-26", "preferred_hour": 11},
    )
    assert res.status_code == 200
    assert res.json()["provider_confirmation_required"] is True


def test_anomaly_detection_and_predictive_maintenance(client: TestClient):
    admin_token = _login(client, "admin@gruhaseva.in", "Admin@123")
    anom = client.post(
        "/api/ai/detect-anomaly",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "bookings_last_24h": 12,
            "cancellations_last_7d": 7,
            "failed_payments_last_7d": 5,
            "distinct_addresses_last_24h": 6,
            "account_age_days": 1,
            "avg_booking_value": 4500.0,
        },
    )
    assert anom.status_code == 200
    assert anom.json()["is_anomalous"] is True

    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    maint = client.get(
        "/api/ai/maintenance-prediction",
        headers={"Authorization": f"Bearer {cust_token}"},
    )
    assert maint.status_code == 200
    assert len(maint.json()) >= 3
