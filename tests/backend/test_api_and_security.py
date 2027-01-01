"""Functional, Security, RBAC, and Database Integrity Tests for GRUHASEVA Backend."""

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

# Use isolated test SQLite database
TEST_DB = ROOT_DIR / "tests" / "backend" / "test_gruhaseva.db"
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
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_health_and_database_tables(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"
    assert len(Base.metadata.tables) == 28


def test_auth_register_login_and_me(client: TestClient):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "newcust@gruhaseva.in",
            "password": "Password@123",
            "full_name": "Test Customer",
            "phone": "9988776655",
            "role": "customer",
            "city": "Bengaluru",
        },
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["role"] == "customer"

    bad = client.post(
        "/api/auth/login", json={"email": "newcust@gruhaseva.in", "password": "wrong"}
    )
    assert bad.status_code == 401


def test_rbac_security_boundaries(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    prov_token = _login(client, "ramesh.plumbing@gruhaseva.in", "Provider@123")
    admin_token = _login(client, "admin@gruhaseva.in", "Admin@123")

    # Unauthenticated access rejected
    assert client.get("/api/bookings").status_code == 401

    # Customer cannot access admin dashboard
    assert (
        client.get("/api/admin/dashboard", headers={"Authorization": f"Bearer {cust_token}"}).status_code
        == 403
    )

    # Provider cannot access admin dashboard
    assert (
        client.get("/api/admin/dashboard", headers={"Authorization": f"Bearer {prov_token}"}).status_code
        == 403
    )

    # Admin succeeds
    adm = client.get("/api/admin/dashboard", headers={"Authorization": f"Bearer {admin_token}"})
    assert adm.status_code == 200
    assert adm.json()["total_providers"] >= 6


def test_full_booking_payment_and_review_workflow(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    prov_token = _login(client, "ramesh.plumbing@gruhaseva.in", "Provider@123")
    other_prov_token = _login(client, "suresh.electrical@gruhaseva.in", "Provider@123")

    svcs = client.get("/api/services?category_slug=plumbing").json()
    assert len(svcs) >= 1
    svc_id = svcs[0]["id"]

    provs = client.get("/api/providers?category_slug=plumbing&verified_only=true").json()
    assert len(provs) >= 1
    prov_id = provs[0]["id"]

    # Create booking
    create_res = client.post(
        "/api/bookings",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "service_id": svc_id,
            "provider_id": prov_id,
            "service_address": "14 Indiranagar, Bengaluru",
            "city": "Bengaluru",
            "scheduled_at": "2026-12-25T10:00:00Z",
            "issue_description": "Leaking kitchen tap needs washer replacement",
        },
    )
    assert create_res.status_code == 201, create_res.text
    booking_id = create_res.json()["id"]
    assert create_res.json()["location_map_url"].startswith(
        "https://www.google.com/maps/search/?api=1&query="
    )

    # Conflict check on overlapping slot
    conflict_res = client.post(
        "/api/bookings",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "service_id": svc_id,
            "provider_id": prov_id,
            "service_address": "14 Indiranagar, Bengaluru",
            "city": "Bengaluru",
            "scheduled_at": "2026-12-25T10:15:00Z",
        },
    )
    assert conflict_res.status_code == 409

    # Another provider cannot modify this booking
    forbid = client.put(
        f"/api/bookings/{booking_id}/status",
        headers={"Authorization": f"Bearer {other_prov_token}"},
        json={"status": "confirmed"},
    )
    assert forbid.status_code == 403

    # Assigned provider confirms -> in_progress -> completed
    for st in ("confirmed", "in_progress", "completed"):
        up = client.put(
            f"/api/bookings/{booking_id}/status",
            headers={"Authorization": f"Bearer {prov_token}"},
            json={"status": st},
        )
        assert up.status_code == 200
        assert up.json()["status"] == st

    # Accepting booking sends provider a notification with customer location & Google Maps link
    prov_notifs = client.get(
        "/api/notifications",
        headers={"Authorization": f"Bearer {prov_token}"},
    )
    assert prov_notifs.status_code == 200
    accepted_notifs = [n for n in prov_notifs.json() if "Job Accepted" in n["title"]]
    assert len(accepted_notifs) >= 1
    assert "14 Indiranagar, Bengaluru" in accepted_notifs[0]["message"]
    assert "https://www.google.com/maps/search/?api=1&query=" in accepted_notifs[0]["message"]

    # Customer pays
    pay = client.post(
        f"/api/bookings/{booking_id}/pay",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"booking_id": booking_id, "payment_method": "upi"},
    )
    assert pay.status_code == 200
    assert pay.json()["payment_status"] == "paid"

    # Customer submits review -> notifies provider and marks booking reviewed
    rev = client.post(
        "/api/reviews",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"booking_id": booking_id, "rating": 5, "comment": "Excellent plumbing work!"},
    )
    assert rev.status_code == 201
    assert rev.json()["rating"] == 5

    bk_detail = client.get(
        f"/api/bookings/{booking_id}",
        headers={"Authorization": f"Bearer {cust_token}"},
    ).json()
    assert bk_detail["has_review"] is True
    assert bk_detail["review_rating"] == 5

    prov_notifs = client.get(
        "/api/notifications",
        headers={"Authorization": f"Bearer {prov_token}"},
    ).json()
    assert any(n["notification_type"] == "review" and "5-star" in n["message"] for n in prov_notifs)


def test_admin_provider_verification_workflow(client: TestClient):
    admin_token = _login(client, "admin@gruhaseva.in", "Admin@123")
    provs = client.get("/api/admin/providers", headers={"Authorization": f"Bearer {admin_token}"}).json()
    pending = [p for p in provs if p["verification_status"] == "pending"]
    assert len(pending) >= 1

    target_id = pending[0]["provider_id"]
    res = client.put(
        f"/api/admin/providers/{target_id}/verification",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"status": "approved", "review_notes": "Documents verified cleanly"},
    )
    assert res.status_code == 200
    assert res.json()["verification_status"] == "approved"


def test_website_serving_reschedule_and_admin_transactions(client: TestClient):
    # Static SPA website routes
    home = client.get("/")
    assert home.status_code == 200
    assert "GRUHASEVA" in home.text

    js = client.get("/static/app.js")
    assert js.status_code == 200
    assert "routeAndRender" in js.text

    css = client.get("/static/styles.css")
    assert css.status_code == 200

    logo = client.get("/static/logo.png")
    assert logo.status_code == 200
    assert logo.headers["content-type"].startswith("image/png")

    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    admin_token = _login(client, "admin@gruhaseva.in", "Admin@123")

    # Add saved location & set default
    loc = client.post(
        "/api/customers/locations",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "label": "Office",
            "address_line1": "MG Road Tower 2",
            "city": "Bengaluru",
            "postal_code": "560001",
        },
    )
    assert loc.status_code == 201
    loc_id = loc.json()["id"]
    set_def = client.put(
        f"/api/customers/locations/{loc_id}/default",
        headers={"Authorization": f"Bearer {cust_token}"},
    )
    assert set_def.status_code == 200

    svcs = client.get("/api/services").json()
    provs = client.get("/api/providers?verified_only=true").json()
    bk = client.post(
        "/api/bookings",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "service_id": svcs[0]["id"],
            "provider_id": provs[0]["id"],
            "service_address": "14 Indiranagar, Bengaluru",
            "city": "Bengaluru",
            "scheduled_at": "2026-12-28T10:00:00Z",
        },
    )
    assert bk.status_code == 201
    bk_id = bk.json()["id"]

    resched = client.put(
        f"/api/bookings/{bk_id}/reschedule",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"scheduled_at": "2026-12-29T11:00:00Z", "reason": "Schedule change"},
    )
    assert resched.status_code == 200
    assert "2026-12-29" in resched.json()["scheduled_at"]

    txs = client.get("/api/admin/transactions", headers={"Authorization": f"Bearer {admin_token}"})
    assert txs.status_code == 200
    assert len(txs.json()) >= 1

    cust_act = client.get("/api/admin/customer-activity", headers={"Authorization": f"Bearer {admin_token}"})
    assert cust_act.status_code == 200
    assert len(cust_act.json()) >= 3


def test_provider_rejection_autocancels_and_notifies_customer(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    prov_token = _login(client, "ramesh.plumbing@gruhaseva.in", "Provider@123")

    svcs = client.get("/api/services?category_slug=plumbing").json()
    provs = client.get("/api/providers?category_slug=plumbing&verified_only=true").json()
    bk = client.post(
        "/api/bookings",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "service_id": svcs[0]["id"],
            "provider_id": provs[0]["id"],
            "service_address": "88 Koramangala 4th Block",
            "city": "Bengaluru",
            "scheduled_at": "2027-01-20T14:00:00Z",
        },
    )
    assert bk.status_code == 201
    bid = bk.json()["id"]
    bcode = bk.json()["booking_code"]

    rej = client.put(
        f"/api/bookings/{bid}/status",
        headers={"Authorization": f"Bearer {prov_token}"},
        json={"status": "rejected", "notes": "Out of town on selected time"},
    )
    assert rej.status_code == 200
    data = rej.json()
    assert data["status"] == "cancelled"
    assert "rejected by service provider" in (data["cancellation_reason"] or "").lower()
    hist_statuses = [h["to_status"] for h in data["status_history"]]
    assert "rejected" in hist_statuses and "cancelled" in hist_statuses

    cust_notifs = client.get(
        "/api/notifications",
        headers={"Authorization": f"Bearer {cust_token}"},
    ).json()
    assert any(
        bcode in n["title"] and "Rejected" in n["title"] and "rejected by service provider" in n["message"].lower()
        for n in cust_notifs
    )


def test_complaints_board_and_universal_customer_review(client: TestClient):
    cust_token = _login(client, "ananya@gruhaseva.in", "Customer@123")
    prov_token = _login(client, "ramesh.plumbing@gruhaseva.in", "Provider@123")
    admin_token = _login(client, "admin@gruhaseva.in", "Admin@123")

    # Both customer and provider register complaints
    c_comp = client.post(
        "/api/complaints",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"complaint_text": "Pipe joint still dripping after visit", "severity": "high"},
    )
    assert c_comp.status_code == 201
    assert c_comp.json()["submitter_role"] == "customer"

    p_comp = client.post(
        "/api/complaints",
        headers={"Authorization": f"Bearer {prov_token}"},
        json={"complaint_text": "Customer unreachable at gate for 30 mins", "severity": "medium"},
    )
    assert p_comp.status_code == 201
    assert p_comp.json()["submitter_role"] == "provider"

    # Admin sees both and resolves provider complaint
    adm_list = client.get(
        "/api/admin/complaints",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    roles_seen = {c["submitter_role"] for c in adm_list}
    assert {"customer", "provider"}.issubset(roles_seen)

    res = client.put(
        f"/api/admin/complaints/{p_comp.json()['id']}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"status": "resolved", "admin_resolution_notes": "Contacted customer and updated guidelines"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "resolved"

    # Any customer can review a confirmed/in-progress/completed provider job
    svcs = client.get("/api/services?category_slug=plumbing").json()
    provs = client.get("/api/providers?category_slug=plumbing&verified_only=true").json()
    bk = client.post(
        "/api/bookings",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "service_id": svcs[0]["id"],
            "provider_id": provs[0]["id"],
            "service_address": "14 Indiranagar",
            "city": "Bengaluru",
            "scheduled_at": "2027-01-22T12:00:00Z",
        },
    )
    assert bk.status_code == 201
    bid = bk.json()["id"]
    assert client.put(
        f"/api/bookings/{bid}/status",
        headers={"Authorization": f"Bearer {prov_token}"},
        json={"status": "confirmed"},
    ).status_code == 200

    rev = client.post(
        "/api/reviews",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"booking_id": bid, "rating": 4, "comment": "Prompt response and clean work"},
    )
    assert rev.status_code == 201
    assert rev.json()["rating"] == 4
