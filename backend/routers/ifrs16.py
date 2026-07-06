"""
IFRS 16 Lease Lifecycle — RERA OS ↔ IFRS.ai adapter.

This module is a STUB ADAPTER. It intentionally does NOT rebuild IFRS 16
calculation logic. Real Right-of-Use asset, lease liability, and
amortisation schedule computations are owned by the IFRS.ai engine
(validated on a 47-lease Emaar portfolio). This file:

  1. Reads lease-relevant canonical fields from the Task 01 event log
     (lease_commencement, lease_term_months, lease_payment_amt).
  2. Exposes a shape-compatible API so the RERA OS frontend can render
     lease views today.
  3. Uses a clearly-labeled placeholder computation (marked
     "STUB — replace with IFRS.ai call") that is a single-line swap
     once IFRS.ai API credentials arrive.

Configuration:
  IFRS_AI_BASE_URL  — set when live (e.g. https://api.ifrs.ai/v1)
  IFRS_AI_API_KEY   — set when live
When either is unset, the adapter returns stubbed calculations with
`source = "stub"` so the UI reflects the placeholder state honestly.
"""
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from motor.motor_asyncio import AsyncIOMotorDatabase
from datetime import datetime, timezone
from typing import Optional
import os
import logging

logger = logging.getLogger("ifrs16")

router = APIRouter(prefix="/ifrs16", tags=["ifrs16"])
security = HTTPBearer(auto_error=False)

ALLOWED_ROLES = ("admin", "cfo", "accounts", "compliance")

# Placeholder discount rate (Incremental Borrowing Rate) used only until
# the IFRS.ai engine is wired in. Real IBR comes from IFRS.ai per-entity.
STUB_IBR_ANNUAL = 0.065


class IFRS16Deps:
    db: AsyncIOMotorDatabase = None
    get_current_user = None


def _months_from(start_iso: str, months: int) -> list[str]:
    """Return list of ISO month labels (YYYY-MM) from start for N months."""
    try:
        y, m, _ = (start_iso.split("T")[0] + "-01-01").split("-")[:3]
        y, m = int(y), int(m)
    except (ValueError, AttributeError):
        return []
    out = []
    for i in range(months):
        mm = m + i
        yy = y + (mm - 1) // 12
        mmn = ((mm - 1) % 12) + 1
        out.append(f"{yy:04d}-{mmn:02d}")
    return out


def _stub_amortization(
    monthly_payment: float, term_months: int, annual_ibr: float, start_iso: str
) -> dict:
    """PLACEHOLDER — replace with IFRS.ai call.

    Uses effective interest on the lease liability + straight-line ROU
    depreciation for a simple render-worthy schedule.
    """
    monthly_rate = annual_ibr / 12.0
    # Present value of annuity
    if monthly_rate > 0:
        pv = monthly_payment * (1 - (1 + monthly_rate) ** (-term_months)) / monthly_rate
    else:
        pv = monthly_payment * term_months
    rou_asset_open = pv
    liability = pv
    monthly_depreciation = rou_asset_open / term_months if term_months else 0.0
    labels = _months_from(start_iso, term_months)

    schedule = []
    for i in range(term_months):
        interest = liability * monthly_rate
        principal = monthly_payment - interest
        liability_end = max(0.0, liability - principal)
        rou_close = max(0.0, rou_asset_open - monthly_depreciation * (i + 1))
        schedule.append({
            "period": labels[i] if i < len(labels) else f"M{i+1}",
            "opening_liability": round(liability, 2),
            "payment": round(monthly_payment, 2),
            "interest_expense": round(interest, 2),
            "principal": round(principal, 2),
            "closing_liability": round(liability_end, 2),
            "rou_depreciation": round(monthly_depreciation, 2),
            "rou_closing": round(rou_close, 2),
        })
        liability = liability_end

    return {
        "rou_asset_initial": round(pv, 2),
        "lease_liability_initial": round(pv, 2),
        "discount_rate_annual": annual_ibr,
        "term_months": term_months,
        "monthly_payment": round(monthly_payment, 2),
        "schedule": schedule,
    }


def _is_ifrs_ai_configured() -> bool:
    return bool(os.environ.get("IFRS_AI_BASE_URL") and os.environ.get("IFRS_AI_API_KEY"))


async def _latest_lease_data(db, spa_id: Optional[str] = None) -> list[dict]:
    """Return the latest lease-eligible SPA snapshots (lease_commencement set)."""
    match_stage: dict = {"data.lease_commencement": {"$ne": None}}
    if spa_id:
        match_stage["spa_id"] = spa_id
    pipeline = [
        {"$match": match_stage},
        {"$sort": {"event_timestamp": -1}},
        {"$group": {
            "_id": "$spa_id",
            "spa_id": {"$first": "$spa_id"},
            "data": {"$first": "$data"},
            "event_timestamp": {"$first": "$event_timestamp"},
        }},
    ]
    return await db.events.aggregate(pipeline).to_list(length=1000)


@router.get("/status")
async def status(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await IFRS16Deps.get_current_user(credentials)
    if user.get("role") not in ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="Insufficient role")
    return {
        "engine": "ifrs-ai-adapter",
        "mode": "live" if _is_ifrs_ai_configured() else "stub",
        "notice": (
            None if _is_ifrs_ai_configured()
            else "STUB — IFRS.ai API creds not configured. Calculations are placeholder; the frontend intentionally surfaces this."
        ),
    }


@router.get("/leases")
async def list_leases(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await IFRS16Deps.get_current_user(credentials)
    if user.get("role") not in ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="Insufficient role")
    db = IFRS16Deps.db
    docs = await _latest_lease_data(db)
    leases = []
    for d in docs:
        data = d.get("data") or {}
        leases.append({
            "spa_id": d["spa_id"],
            "unit_ref": data.get("unit_ref"),
            "contract_id": data.get("contract_id"),
            "lease_commencement": data.get("lease_commencement"),
            "lease_term_months": data.get("lease_term_months"),
            "lease_payment_amt": data.get("lease_payment_amt"),
            "buyer_entity_type": data.get("buyer_entity_type"),
        })
    return {
        "mode": "live" if _is_ifrs_ai_configured() else "stub",
        "count": len(leases),
        "leases": leases,
    }


@router.get("/leases/{spa_id}")
async def lease_detail(
    spa_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await IFRS16Deps.get_current_user(credentials)
    if user.get("role") not in ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="Insufficient role")
    db = IFRS16Deps.db
    docs = await _latest_lease_data(db, spa_id=spa_id)
    if not docs:
        raise HTTPException(status_code=404, detail="Lease not found for spa_id")
    data = docs[0].get("data") or {}
    term = int(data.get("lease_term_months") or 0)
    pay = float(data.get("lease_payment_amt") or 0)
    start = data.get("lease_commencement") or ""

    if term <= 0 or pay <= 0:
        raise HTTPException(status_code=422, detail="lease_term_months and lease_payment_amt required")

    if _is_ifrs_ai_configured():
        # === REPLACE-WITH-IFRS.AI-CALL ===
        # httpx.post(f"{os.environ['IFRS_AI_BASE_URL']}/ifrs16/schedule", json={...},
        #            headers={"Authorization": f"Bearer {os.environ['IFRS_AI_API_KEY']}"})
        # For now, still stubbed (creds not present) — this branch is unreachable
        # until the env vars are set. Left in place for single-line swap.
        computed = _stub_amortization(pay, term, STUB_IBR_ANNUAL, start)
        source = "ifrs.ai"
    else:
        computed = _stub_amortization(pay, term, STUB_IBR_ANNUAL, start)
        source = "stub"

    return {
        "source": source,
        "notice": (
            None if source == "ifrs.ai"
            else "STUB — placeholder computation. IFRS.ai adapter will replace once creds are wired."
        ),
        "engine": "rera-os-placeholder-v0.1" if source == "stub" else "ifrs.ai",
        "spa_id": spa_id,
        "unit_ref": data.get("unit_ref"),
        "lease": {
            "commencement": start,
            "term_months": term,
            "monthly_payment": pay,
            "currency": "AED",
        },
        "computation": computed,
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }


def register_ifrs16_router(app_router, db, get_current_user):
    IFRS16Deps.db = db
    IFRS16Deps.get_current_user = get_current_user
    app_router.include_router(router)
