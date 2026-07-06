"""Regression tests for Revenue Leakage + IFRS 16 stub adapter."""
import os
import requests

API = os.environ.get("REACT_APP_BACKEND_URL")
if not API:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                API = line.split("=", 1)[1].strip()


def _token(email="admin@rera-os.com"):
    r = requests.post(f"{API}/api/auth/login", json={"email": email, "password": "demo1234"})
    return r.json()["token"]


def test_leakage_scan_returns_summary():
    r = requests.get(
        f"{API}/api/leakage/scan?window_days=14",
        headers={"Authorization": f"Bearer {_token()}"},
    )
    assert r.status_code == 200
    body = r.json()
    assert "summary" in body and "flagged" in body
    s = body["summary"]
    assert s["window_days"] == 14
    assert s["currency"] == "AED"
    assert s["scanned_spas"] >= 1


def test_leakage_flags_expected_demo_case():
    """Demo seed contains SPA-DEMO-001 with 'structure' milestone triggered ~30d ago and no payment."""
    r = requests.get(
        f"{API}/api/leakage/scan?window_days=14",
        headers={"Authorization": f"Bearer {_token()}"},
    )
    body = r.json()
    matched = [f for f in body["flagged"] if f["spa_id"] == "SPA-DEMO-001" and f["milestone_ref"] == "structure"]
    assert len(matched) == 1, f"Expected 'structure' leakage on SPA-DEMO-001, got: {body['flagged']}"
    assert matched[0]["days_overdue"] > 0
    assert matched[0]["expected_amount"] == 640000.0


def test_leakage_role_restriction():
    sales_tok = _token("sales@rera-os.com")
    r = requests.get(f"{API}/api/leakage/scan", headers={"Authorization": f"Bearer {sales_tok}"})
    assert r.status_code == 403


def test_leakage_invalid_window():
    r = requests.get(
        f"{API}/api/leakage/scan?window_days=999",
        headers={"Authorization": f"Bearer {_token()}"},
    )
    assert r.status_code == 422


def test_ifrs16_status_shows_stub_mode():
    r = requests.get(f"{API}/api/ifrs16/status", headers={"Authorization": f"Bearer {_token()}"})
    assert r.status_code == 200
    assert r.json()["mode"] == "stub"
    assert "STUB" in (r.json()["notice"] or "")


def test_ifrs16_leases_list():
    r = requests.get(f"{API}/api/ifrs16/leases", headers={"Authorization": f"Bearer {_token()}"})
    assert r.status_code == 200
    body = r.json()
    assert body["count"] >= 1
    assert all("lease_commencement" in l for l in body["leases"])


def test_ifrs16_lease_detail_has_schedule():
    r = requests.get(f"{API}/api/ifrs16/leases/SPA-LEASE-001", headers={"Authorization": f"Bearer {_token()}"})
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "stub"
    assert body["computation"]["term_months"] == 60
    assert len(body["computation"]["schedule"]) == 60
    # Sanity: opening liability decreases over time
    sched = body["computation"]["schedule"]
    assert sched[0]["opening_liability"] > sched[-1]["closing_liability"]


def test_ifrs16_missing_lease_404():
    r = requests.get(f"{API}/api/ifrs16/leases/NONEXISTENT", headers={"Authorization": f"Bearer {_token()}"})
    assert r.status_code == 404


def test_leakage_csv_export():
    r = requests.get(
        f"{API}/api/leakage/scan.csv?window_days=14",
        headers={"Authorization": f"Bearer {_token()}"},
    )
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers.get("content-disposition", "")
    body = r.text
    assert "# Gnanova RERA OS — Revenue Leakage Export" in body
    assert "SPA ID,Contract ID,Unit Ref,Milestone" in body
    assert "SPA-DEMO-001" in body
    assert "structure" in body


def test_leakage_csv_role_restriction():
    sales_tok = _token("sales@rera-os.com")
    r = requests.get(f"{API}/api/leakage/scan.csv", headers={"Authorization": f"Bearer {sales_tok}"})
    assert r.status_code == 403
