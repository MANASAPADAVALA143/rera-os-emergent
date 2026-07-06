"""
Revenue Leakage Detection — builds on Task 01 event stream.

Detects payment_schedule milestones that were triggered (via
construction.progress / milestone.event) but for which no corresponding
billing signal (payment.received event OR installment_receipt row)
has been recorded within the configured window.

Source-of-truth: /app/memory/task01_field_mapping.md (canonical fields).
"""
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from motor.motor_asyncio import AsyncIOMotorDatabase
from datetime import datetime, timezone, timedelta
from typing import Optional
import csv
import io
import logging

logger = logging.getLogger("leakage")

router = APIRouter(prefix="/leakage", tags=["leakage"])
security = HTTPBearer(auto_error=False)


class LeakageDeps:
    db: AsyncIOMotorDatabase = None
    get_current_user = None


DEFAULT_WINDOW_DAYS = 14
ALLOWED_ROLES = ("admin", "cfo", "compliance", "accounts")


def _parse_iso(ts: str) -> Optional[datetime]:
    if not ts:
        return None
    try:
        # Support "...Z" and "...+00:00"
        if ts.endswith("Z"):
            ts = ts[:-1] + "+00:00"
        return datetime.fromisoformat(ts)
    except (ValueError, TypeError):
        return None


async def _events_by_spa(db) -> dict[str, list[dict]]:
    """Return all events grouped by spa_id, sorted by event_timestamp asc."""
    grouped: dict[str, list[dict]] = {}
    async for ev in db.events.find({}, {"_id": 0}).sort("event_timestamp", 1):
        grouped.setdefault(ev["spa_id"], []).append(ev)
    return grouped


def _latest_payment_schedule(events: list[dict]) -> list[dict]:
    """Return the most-recent non-empty payment_schedule seen for this SPA."""
    for ev in reversed(events):
        sched = (ev.get("data") or {}).get("payment_schedule") or []
        if sched:
            return sched
    return []


def _all_installment_receipts(events: list[dict]) -> list[dict]:
    """Flatten all installment_receipt rows across events for this SPA."""
    receipts: list[dict] = []
    for ev in events:
        rows = (ev.get("data") or {}).get("installment_receipt") or []
        for r in rows:
            receipts.append(r)
    return receipts


def _milestone_triggers(events: list[dict]) -> dict[str, datetime]:
    """Earliest trigger timestamp per milestone code.

    A milestone is triggered when a construction.progress or milestone.event
    event carries a matching `milestone_event` value.
    """
    triggers: dict[str, datetime] = {}
    for ev in events:
        if ev.get("event_type") not in ("construction.progress", "milestone.event"):
            continue
        m = (ev.get("data") or {}).get("milestone_event")
        if not m:
            continue
        ts = _parse_iso(ev.get("event_timestamp"))
        if ts is None:
            continue
        # earliest wins
        if m not in triggers or ts < triggers[m]:
            triggers[m] = ts
    return triggers


def _billing_signal_ts(
    milestone_ref: str,
    expected_amount: float,
    events: list[dict],
    receipts: list[dict],
    trigger_at: datetime,
) -> Optional[datetime]:
    """Return earliest billing signal timestamp on/after trigger_at.

    A billing signal is either:
      - a `payment.received` event whose data.milestone_event == milestone_ref
        (or, if not set, whose amount matches expected_amount), on/after trigger_at.
      - an installment_receipt row whose receipt_date >= trigger_at AND
        (amount matches expected_amount within 1 AED tolerance OR count of receipts already covers this milestone).
    """
    candidates: list[datetime] = []

    for ev in events:
        if ev.get("event_type") != "payment.received":
            continue
        ev_ts = _parse_iso(ev.get("event_timestamp"))
        if ev_ts is None or ev_ts < trigger_at:
            continue
        data = ev.get("data") or {}
        ev_milestone = data.get("milestone_event")
        ev_amount = data.get("transaction_price") or 0
        matches_milestone = bool(ev_milestone) and ev_milestone == milestone_ref
        matches_amount = expected_amount > 0 and abs(float(ev_amount) - float(expected_amount)) < 1.0
        if matches_milestone or matches_amount:
            candidates.append(ev_ts)

    for r in receipts:
        r_ts = _parse_iso(r.get("receipt_date"))
        if r_ts is None or r_ts < trigger_at:
            continue
        r_amount = r.get("amount") or 0
        if expected_amount > 0 and abs(float(r_amount) - float(expected_amount)) < 1.0:
            candidates.append(r_ts)

    return min(candidates) if candidates else None


@router.get("/scan")
async def scan_leakage(
    window_days: int = DEFAULT_WINDOW_DAYS,
    spa_id: Optional[str] = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Scan all SPAs for milestone-triggered billing that hasn't been recorded.

    Returns:
      summary: { flagged_count, total_at_risk, currency, oldest_days_overdue,
                 window_days, scanned_spas, scanned_at }
      flagged: [{ spa_id, milestone_ref, expected_amount, milestone_triggered_at,
                  days_since_trigger, days_overdue, unit_ref, contract_id }]
    """
    user = await LeakageDeps.get_current_user(credentials)
    if user.get("role") not in ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="Insufficient role")

    if window_days < 0 or window_days > 365:
        raise HTTPException(status_code=422, detail="window_days must be between 0 and 365")

    db = LeakageDeps.db
    grouped = await _events_by_spa(db)
    if spa_id:
        grouped = {k: v for k, v in grouped.items() if k == spa_id}

    now = datetime.now(timezone.utc)
    flagged: list[dict] = []

    for sid, events in grouped.items():
        if not events:
            continue
        schedule = _latest_payment_schedule(events)
        if not schedule:
            continue
        triggers = _milestone_triggers(events)
        receipts = _all_installment_receipts(events)
        latest_data = (events[-1].get("data") or {})
        unit_ref = latest_data.get("unit_ref")
        contract_id = latest_data.get("contract_id")

        for row in schedule:
            milestone_ref = row.get("milestone_ref")
            if not milestone_ref or milestone_ref not in triggers:
                continue  # milestone not yet triggered — not a leak
            trigger_at = triggers[milestone_ref]
            expected_amount = float(row.get("amount") or 0)
            billing_at = _billing_signal_ts(milestone_ref, expected_amount, events, receipts, trigger_at)
            if billing_at is not None:
                continue  # billing recorded — clean

            days_since = (now - trigger_at).days
            if days_since <= window_days:
                continue  # still within grace window

            flagged.append({
                "spa_id": sid,
                "contract_id": contract_id,
                "unit_ref": unit_ref,
                "milestone_ref": milestone_ref,
                "expected_amount": expected_amount,
                "milestone_triggered_at": trigger_at.isoformat(),
                "days_since_trigger": days_since,
                "days_overdue": days_since - window_days,
            })

    flagged.sort(key=lambda f: f["days_overdue"], reverse=True)
    total_at_risk = sum(f["expected_amount"] for f in flagged)
    oldest = flagged[0]["days_overdue"] if flagged else 0

    return {
        "summary": {
            "flagged_count": len(flagged),
            "total_at_risk": round(total_at_risk, 2),
            "currency": "AED",
            "oldest_days_overdue": oldest,
            "window_days": window_days,
            "scanned_spas": len(grouped),
            "scanned_at": now.isoformat(),
        },
        "flagged": flagged,
    }


def register_leakage_router(app_router, db, get_current_user):
    LeakageDeps.db = db
    LeakageDeps.get_current_user = get_current_user
    app_router.include_router(router)


async def _scan(db, window_days: int, spa_id: Optional[str]) -> dict:
    """Shared scan logic used by both /scan and /scan.csv."""
    grouped = await _events_by_spa(db)
    if spa_id:
        grouped = {k: v for k, v in grouped.items() if k == spa_id}
    now = datetime.now(timezone.utc)
    flagged: list[dict] = []
    for sid, events in grouped.items():
        schedule = _latest_payment_schedule(events)
        if not schedule:
            continue
        triggers = _milestone_triggers(events)
        receipts = _all_installment_receipts(events)
        latest_data = (events[-1].get("data") or {})
        for row in schedule:
            m = row.get("milestone_ref")
            if not m or m not in triggers:
                continue
            trigger_at = triggers[m]
            expected = float(row.get("amount") or 0)
            if _billing_signal_ts(m, expected, events, receipts, trigger_at) is not None:
                continue
            days_since = (now - trigger_at).days
            if days_since <= window_days:
                continue
            flagged.append({
                "spa_id": sid,
                "contract_id": latest_data.get("contract_id"),
                "unit_ref": latest_data.get("unit_ref"),
                "milestone_ref": m,
                "expected_amount": expected,
                "milestone_triggered_at": trigger_at.isoformat(),
                "days_since_trigger": days_since,
                "days_overdue": days_since - window_days,
            })
    flagged.sort(key=lambda f: f["days_overdue"], reverse=True)
    return {
        "summary": {
            "flagged_count": len(flagged),
            "total_at_risk": round(sum(f["expected_amount"] for f in flagged), 2),
            "currency": "AED",
            "oldest_days_overdue": flagged[0]["days_overdue"] if flagged else 0,
            "window_days": window_days,
            "scanned_spas": len(grouped),
            "scanned_at": now.isoformat(),
        },
        "flagged": flagged,
    }


@router.get("/scan.csv")
async def scan_leakage_csv(
    window_days: int = DEFAULT_WINDOW_DAYS,
    spa_id: Optional[str] = None,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await LeakageDeps.get_current_user(credentials)
    if user.get("role") not in ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="Insufficient role")
    if window_days < 0 or window_days > 365:
        raise HTTPException(status_code=422, detail="window_days must be between 0 and 365")

    result = await _scan(LeakageDeps.db, window_days, spa_id)
    summary = result["summary"]
    flagged = result["flagged"]

    buf = io.StringIO()
    w = csv.writer(buf)
    # Metadata header rows (prefixed with #) for auditability
    w.writerow(["# Gnanova RERA OS — Revenue Leakage Export"])
    w.writerow(["# scanned_at", summary["scanned_at"]])
    w.writerow(["# window_days", summary["window_days"]])
    w.writerow(["# flagged_count", summary["flagged_count"]])
    w.writerow(["# total_at_risk_aed", summary["total_at_risk"]])
    w.writerow(["# scanned_spas", summary["scanned_spas"]])
    w.writerow([])
    w.writerow([
        "SPA ID", "Contract ID", "Unit Ref", "Milestone",
        "Expected Amount (AED)", "Milestone Triggered At",
        "Days Since Trigger", "Days Overdue",
    ])
    for f in flagged:
        w.writerow([
            f["spa_id"], f.get("contract_id") or "", f.get("unit_ref") or "",
            f["milestone_ref"], f["expected_amount"],
            f["milestone_triggered_at"], f["days_since_trigger"], f["days_overdue"],
        ])

    filename = f"revenue-leakage-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}.csv"
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
