"""End-to-end multi-actor workflow tests (Communication, WebSocket, Complaints, Appliances)."""

import os
from pathlib import Path
import sys
import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TEST_DB = ROOT_DIR / "tests" / "end_to_end" / "test_e2e_gruhaseva.db"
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


def test_e2e_messaging_complaints_and_maintenance(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    prov_token = _login(client, "ramesh.plumbing@gruhaseva.in", "Provider@123")
    admin_token = _login(client, "admin@gruhaseva.in", "Admin@123")

    # 1. Start conversation between customer and provider using provider_id (no User.id collision)
    provs = client.get("/api/providers?category_slug=plumbing").json()
    prov_id = provs[0]["id"]
    conv = client.post(
        "/api/conversations",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"provider_id": prov_id},
    )
    assert conv.status_code == 201
    conv_id = conv.json()["id"]

    msg = client.post(
        f"/api/conversations/{conv_id}/messages",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"content": "Can you bring a spare brass angle valve?"},
    )
    assert msg.status_code == 201

    prov_msgs = client.get(
        f"/api/conversations/{conv_id}/messages",
        headers={"Authorization": f"Bearer {prov_token}"},
    )
    assert prov_msgs.status_code == 200
    assert len(prov_msgs.json()) >= 1

    prov_notifs = client.get(
        "/api/notifications",
        headers={"Authorization": f"Bearer {prov_token}"},
    ).json()
    assert any(n["notification_type"] == "chat" for n in prov_notifs)

    # 2. Submit complaint with automatic NLP categorization
    comp = client.post(
        "/api/complaints",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"complaint_text": "MCB keeps tripping when geyser runs", "severity": "high"},
    )
    assert comp.status_code == 201
    assert comp.json()["predicted_category"] is not None

    # 3. Register appliance & log maintenance
    app_res = client.post(
        "/api/customers/appliances",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "name": "Kitchen RO Purifier",
            "appliance_type": "water_purifier",
            "brand": "Kent",
            "installation_date": "2025-01-15",
            "usage_hours_per_day": 4.0,
        },
    )
    assert app_res.status_code == 201

    # 4. Admin AI monitoring & audit logs reflect predictions and actions
    mon = client.get("/api/admin/ai-monitoring", headers={"Authorization": f"Bearer {admin_token}"})
    assert mon.status_code == 200
    aud = client.get("/api/admin/audit-logs", headers={"Authorization": f"Bearer {admin_token}"})
    assert aud.status_code == 200
    assert len(aud.json()) >= 1


def test_websocket_connection(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    with client.websocket_connect(f"/api/ws/{cust_token}") as ws:
        ws.send_text("ping")
