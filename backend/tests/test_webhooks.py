"""Regression tests for Task 01 — Zoho webhook bridge."""
import hmac
import hashlib
import json
import os
import pytest
import requests

API = os.environ.get("REACT_APP_BACKEND_URL")
if not API:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                API = line.split("=", 1)[1].strip()

SECRET = "zoho_gnanova_hmac_shared_secret_2026_demo"


def _sig(body: bytes) -> str:
    return "sha256=" + hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()


def _admin_token() -> str:
    r = requests.post(f"{API}/api/auth/login", json={"email": "admin@rera-os.com", "password": "demo1234"})
    return r.json()["token"]


def _valid_payload(spa_id: str, ts: str, event="construction.progress") -> dict:
    return {
        "event_type": event,
        "event_timestamp": ts,
        "spa_id": spa_id,
        "data": {
            "contract_id": "550e8400-e29b-41d4-a716-446655440099",
            "unit_ref": "TWR-Z/UNIT-9",
            "buyer_entity_type": "individual",
            "contract_date": "2026-01-15",
            "transaction_price": 1000000.0,
            "payment_schedule": [],
            "construction_pct": 20.0,
            "vat_trn_number": "100000000000001",
            "exempt_flag": False,
            "broker_commission": 0,
            "cost_to_complete": 500000,
        },
    }


def test_hmac_required():
    body = json.dumps(_valid_payload("SPA-PYTEST-401", "2026-03-01T00:00:00Z")).encode()
    r = requests.post(f"{API}/api/webhooks/zoho", data=body, headers={"Content-Type": "application/json"})
    assert r.status_code == 401


def test_valid_and_duplicate():
    import time
    unique_ts = f"2026-03-02T00:00:{int(time.time()) % 60:02d}Z"
    body = json.dumps(_valid_payload(f"SPA-PYTEST-OK-{int(time.time())}", unique_ts)).encode()
    h = {"Content-Type": "application/json", "X-Zoho-Signature": _sig(body)}
    r1 = requests.post(f"{API}/api/webhooks/zoho", data=body, headers=h)
    assert r1.status_code == 200
    assert r1.json()["status"] == "accepted"
    r2 = requests.post(f"{API}/api/webhooks/zoho", data=body, headers=h)
    assert r2.json()["status"] == "duplicate"


def test_schema_failure_goes_to_dlq():
    payload = _valid_payload("SPA-PYTEST-DLQ", "2026-03-03T00:00:00Z")
    payload["data"]["vat_trn_number"] = "BAD"
    body = json.dumps(payload).encode()
    h = {"Content-Type": "application/json", "X-Zoho-Signature": _sig(body)}
    r = requests.post(f"{API}/api/webhooks/zoho", data=body, headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "dead_lettered"
    assert r.json()["reason"] == "schema_validation"


def test_invalid_json_dlq():
    body = b"{not json"
    h = {"Content-Type": "application/json", "X-Zoho-Signature": _sig(body)}
    r = requests.post(f"{API}/api/webhooks/zoho", data=body, headers=h)
    assert r.status_code == 200
    assert r.json()["reason"] == "invalid_json"


def test_role_restrictions():
    admin = _admin_token()
    sales = requests.post(f"{API}/api/auth/login", json={"email": "sales@rera-os.com", "password": "demo1234"}).json()["token"]
    r_admin = requests.get(f"{API}/api/webhooks/zoho/status", headers={"Authorization": f"Bearer {admin}"})
    r_sales = requests.get(f"{API}/api/webhooks/zoho/status", headers={"Authorization": f"Bearer {sales}"})
    assert r_admin.status_code == 200
    assert r_sales.status_code == 403


def test_poll_admin_only():
    admin = _admin_token()
    cfo = requests.post(f"{API}/api/auth/login", json={"email": "cfo@rera-os.com", "password": "demo1234"}).json()["token"]
    r = requests.post(f"{API}/api/webhooks/zoho/poll", headers={"Authorization": f"Bearer {admin}"})
    assert r.status_code == 200 and r.json()["status"] == "polled"
    r2 = requests.post(f"{API}/api/webhooks/zoho/poll", headers={"Authorization": f"Bearer {cfo}"})
    assert r2.status_code == 403
