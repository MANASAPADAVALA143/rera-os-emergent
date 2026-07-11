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
    """Demo v2 seed contains SPA-PLM-001 with 3 flagged milestones (worst SPA, 91d overdue)."""
    r = requests.get(
        f"{API}/api/leakage/scan?window_days=14",
        headers={"Authorization": f"Bearer {_token()}"},
    )
    body = r.json()
    matched = [f for f in body["flagged"] if f["spa_id"] == "SPA-PLM-001"]
    assert len(matched) == 3, f"Expected 3 leakage rows on SPA-PLM-001, got {len(matched)}"
    foundation = next(f for f in matched if f["milestone_ref"] == "foundation")
    assert foundation["expected_amount"] == 500000.0
    assert foundation["days_overdue"] >= 90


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
    assert body["count"] == 5, f"Expected 5 lease deals (v2 seed), got {body['count']}"
    assert all("lease_commencement" in l for l in body["leases"])
    # Verify term diversity: should have 12, 24, 36, 60, 120
    terms = sorted(l["lease_term_months"] for l in body["leases"])
    assert terms == [12, 24, 36, 60, 120], f"Expected diverse lease terms, got {terms}"


def test_ifrs16_lease_detail_has_schedule():
    r = requests.get(f"{API}/api/ifrs16/leases/SPA-LSE-CWK-60", headers={"Authorization": f"Bearer {_token()}"})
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
    assert "SPA-PLM-001" in body
    assert "foundation" in body


def test_leakage_csv_role_restriction():
    sales_tok = _token("sales@rera-os.com")
    r = requests.get(f"{API}/api/leakage/scan.csv", headers={"Authorization": f"Bearer {sales_tok}"})
    assert r.status_code == 403


def test_demo_portfolio_v2_shape():
    """Regression: the expanded UAE demo portfolio must have exactly 5+3+5 SPAs and no artefacts."""
    tok = _token()
    events = requests.get(f"{API}/api/webhooks/events?limit=200", headers={"Authorization": f"Bearer {tok}"}).json()["events"]
    spa_ids = set(e["spa_id"] for e in events)

    # No pytest artefacts leaked (only legacy prefixes — PYTEST- is used by the pytest
    # in-flight tests and is cleaned on next backend restart).
    artefacts = {s for s in spa_ids if s.startswith("SPA-TEST") or s.startswith("SPA-2026")}
    assert not artefacts, f"Pytest artefact SPAs still present: {artefacts}"

    # Leakage: exactly 5 SPAs flagged, 9 milestones, ~5.7M AED
    leakage = requests.get(f"{API}/api/leakage/scan?window_days=14", headers={"Authorization": f"Bearer {tok}"}).json()
    flagged_spas = set(f["spa_id"] for f in leakage["flagged"])
    assert flagged_spas == {"SPA-MAR-001", "SPA-DWN-001", "SPA-PLM-001", "SPA-BBT-001", "SPA-JBR-001"}, \
        f"Expected 5 leakage SPAs, got {flagged_spas}"
    assert leakage["summary"]["flagged_count"] == 9
    assert 5_600_000 <= leakage["summary"]["total_at_risk"] <= 5_800_000
    assert leakage["summary"]["scanned_spas"] >= 13, f"Expected at least 13 SPAs in event stream, got {leakage['summary']['scanned_spas']}"

    # Lease portfolio: exactly 5 leases with the expected terms
    leases = requests.get(f"{API}/api/ifrs16/leases", headers={"Authorization": f"Bearer {tok}"}).json()
    assert leases["count"] == 5
    assert sorted(l["lease_term_months"] for l in leases["leases"]) == [12, 24, 36, 60, 120]
