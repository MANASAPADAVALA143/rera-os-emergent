"""
Task 01 — Construction Progress API Bridge
Zoho CRM → Canonical MongoDB events with HMAC-SHA256 verification,
idempotency, dead-letter queue, and polling fallback.

Field mapping source of truth: /app/memory/task01_field_mapping.md
"""
from fastapi import APIRouter, Request, HTTPException, Depends, Header, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, Field, ValidationError, field_validator
from typing import Optional, Literal, Any
from datetime import datetime, timezone
import hmac
import hashlib
import json
import uuid
import re
import os
import logging

logger = logging.getLogger("webhooks.zoho")

router = APIRouter(prefix="/webhooks", tags=["webhooks"])
security = HTTPBearer(auto_error=False)

EventType = Literal[
    "spa.created",
    "construction.progress",
    "milestone.event",
    "handover.completed",
    "payment.received",
]

MilestoneEvent = Literal[
    "foundation", "structure", "mep", "finishing", "handover_ready"
]

BuyerEntityType = Literal["individual", "corporate", "vat_exempt"]

TRN_RE = re.compile(r"^\d{15}$")


# ============ Canonical Payload Models (20 fields per Section 4) ============

class PaymentScheduleRow(BaseModel):
    due_date: str  # ISO
    amount: float
    milestone_ref: Optional[str] = None


class InstallmentReceipt(BaseModel):
    receipt_date: str
    amount: float
    vat_amount: float = 0.0


class PenaltyClause(BaseModel):
    type: Literal["percent", "fixed"]
    value: float
    trigger: Optional[str] = None


class CanonicalData(BaseModel):
    """20 canonical fields — Section 4 of MAD-v1."""
    contract_id: str
    unit_ref: str
    buyer_entity_type: BuyerEntityType
    contract_date: str
    transaction_price: float
    payment_schedule: list[PaymentScheduleRow] = Field(default_factory=list)
    construction_pct: float = 0.0
    milestone_event: Optional[MilestoneEvent] = None
    handover_date: Optional[str] = None
    lease_commencement: Optional[str] = None
    lease_term_months: Optional[int] = None
    lease_payment_amt: Optional[float] = None
    vat_trn_number: str
    supply_date: Optional[str] = None
    exempt_flag: bool = False
    installment_receipt: Optional[list[InstallmentReceipt]] = None
    broker_commission: float = 0.0
    cost_to_complete: float = 0.0
    penalty_clause: Optional[PenaltyClause] = None
    disclosure_period: Optional[Literal["FY", "HY", "Q"]] = None

    @field_validator("vat_trn_number")
    @classmethod
    def _validate_trn(cls, v: str) -> str:
        if not TRN_RE.match(v):
            raise ValueError("vat_trn_number must be a 15-digit numeric TRN")
        return v

    @field_validator("construction_pct")
    @classmethod
    def _validate_pct(cls, v: float) -> float:
        if v < 0 or v > 100:
            raise ValueError("construction_pct must be between 0 and 100")
        return v


class WebhookPayload(BaseModel):
    event_type: EventType
    event_timestamp: str  # ISO 8601
    spa_id: str
    data: CanonicalData
    zoho_raw: Optional[dict[str, Any]] = None


class DLQReplayRequest(BaseModel):
    force: bool = False


# ============ HMAC verification ============

def _compute_hmac(body: bytes, secret: str) -> str:
    return "sha256=" + hmac.new(
        secret.encode("utf-8"), body, hashlib.sha256
    ).hexdigest()


def _verify_signature(body: bytes, signature_header: Optional[str], secret: str) -> bool:
    if not signature_header:
        return False
    expected = _compute_hmac(body, secret)
    return hmac.compare_digest(expected, signature_header)


# ============ Dependencies wired at include time ============

class WebhookDeps:
    """Filled in by register_webhook_router()."""
    db: AsyncIOMotorDatabase = None
    get_current_user = None
    zoho_secret: str = ""


def _admin_or_cfo(user: dict) -> None:
    if user.get("role") not in ("admin", "cfo", "compliance"):
        raise HTTPException(status_code=403, detail="Insufficient role")


# ============ Routes ============

@router.post("/zoho", status_code=200)
async def zoho_webhook(
    request: Request,
    x_zoho_signature: Optional[str] = Header(default=None, alias="X-Zoho-Signature"),
):
    """Receive a Zoho CRM event.

    - Verifies HMAC-SHA256 signature over the raw request body.
    - Validates payload against the 20-field canonical schema.
    - Idempotency key: `{spa_id}:{event_type}:{event_timestamp}`.
    - Duplicates return 200 with status=duplicate (no reprocessing).
    - Schema/validation failures go to `dead_letter_queue` and return 202.
    """
    db = WebhookDeps.db
    body = await request.body()

    if not _verify_signature(body, x_zoho_signature, WebhookDeps.zoho_secret):
        raise HTTPException(status_code=401, detail="Invalid HMAC signature")

    # Parse JSON
    try:
        raw = json.loads(body.decode("utf-8"))
    except json.JSONDecodeError as e:
        await _write_dlq(db, None, body.decode("utf-8", errors="replace"), f"invalid_json: {e}")
        return {"status": "dead_lettered", "reason": "invalid_json"}

    # Validate against canonical schema
    try:
        payload = WebhookPayload(**raw)
    except ValidationError as e:
        errors = [{"loc": err["loc"], "msg": err["msg"], "type": err["type"]} for err in e.errors()]
        await _write_dlq(db, raw, None, f"schema_validation: {errors}")
        return {"status": "dead_lettered", "reason": "schema_validation", "errors": errors}

    idem_key = f"{payload.spa_id}:{payload.event_type}:{payload.event_timestamp}"

    # Idempotency check
    existing = await db.events.find_one({"idempotency_key": idem_key}, {"_id": 0, "id": 1})
    if existing:
        return {"status": "duplicate", "idempotency_key": idem_key, "event_id": existing.get("id")}

    doc = {
        "id": str(uuid.uuid4()),
        "idempotency_key": idem_key,
        "spa_id": payload.spa_id,
        "event_type": payload.event_type,
        "event_timestamp": payload.event_timestamp,
        "received_at": datetime.now(timezone.utc).isoformat(),
        "source": "zoho_webhook",
        "data": payload.data.model_dump(),
        "zoho_raw": payload.zoho_raw or raw,
    }
    try:
        await db.events.insert_one(doc)
    except Exception as e:
        # Likely duplicate on unique index — treat as duplicate
        if "duplicate" in str(e).lower() or "E11000" in str(e):
            return {"status": "duplicate", "idempotency_key": idem_key}
        logger.exception("events insert failed")
        await _write_dlq(db, raw, None, f"insert_error: {e}")
        return {"status": "dead_lettered", "reason": "insert_error"}

    return {
        "status": "accepted",
        "event_id": doc["id"],
        "idempotency_key": idem_key,
    }


@router.get("/events")
async def list_events(
    spa_id: Optional[str] = None,
    event_type: Optional[str] = None,
    limit: int = 50,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await WebhookDeps.get_current_user(credentials)
    _admin_or_cfo(user)
    db = WebhookDeps.db
    q: dict = {}
    if spa_id:
        q["spa_id"] = spa_id
    if event_type:
        q["event_type"] = event_type
    cur = db.events.find(q, {"_id": 0}).sort("received_at", -1).limit(min(limit, 500))
    return {"events": await cur.to_list(length=limit)}


@router.get("/dead-letter")
async def list_dlq(
    limit: int = 50,
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await WebhookDeps.get_current_user(credentials)
    _admin_or_cfo(user)
    db = WebhookDeps.db
    cur = db.dead_letter_queue.find({}, {"_id": 0}).sort("received_at", -1).limit(min(limit, 500))
    return {"dead_letters": await cur.to_list(length=limit)}


@router.post("/dead-letter/{dlq_id}/replay")
async def replay_dlq(
    dlq_id: str,
    req: DLQReplayRequest = DLQReplayRequest(),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await WebhookDeps.get_current_user(credentials)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admin can replay")
    db = WebhookDeps.db
    entry = await db.dead_letter_queue.find_one({"id": dlq_id}, {"_id": 0})
    if not entry:
        raise HTTPException(status_code=404, detail="DLQ entry not found")
    raw = entry.get("payload_json")
    if raw is None:
        raise HTTPException(status_code=400, detail="Original raw body missing; cannot replay")
    try:
        payload = WebhookPayload(**raw)
    except ValidationError as e:
        if not req.force:
            raise HTTPException(
                status_code=422,
                detail={"errors": [{"loc": err["loc"], "msg": err["msg"], "type": err["type"]} for err in e.errors()]},
            )
        raise HTTPException(status_code=422, detail="Replay force-ingest not implemented for invalid schema")

    idem_key = f"{payload.spa_id}:{payload.event_type}:{payload.event_timestamp}"
    existing = await db.events.find_one({"idempotency_key": idem_key}, {"_id": 0, "id": 1})
    if existing:
        return {"status": "duplicate", "event_id": existing["id"]}
    doc = {
        "id": str(uuid.uuid4()),
        "idempotency_key": idem_key,
        "spa_id": payload.spa_id,
        "event_type": payload.event_type,
        "event_timestamp": payload.event_timestamp,
        "received_at": datetime.now(timezone.utc).isoformat(),
        "source": "zoho_dlq_replay",
        "data": payload.data.model_dump(),
        "zoho_raw": payload.zoho_raw or raw,
    }
    await db.events.insert_one(doc)
    await db.dead_letter_queue.update_one(
        {"id": dlq_id}, {"$set": {"replayed_at": datetime.now(timezone.utc).isoformat(), "replayed_event_id": doc["id"]}}
    )
    return {"status": "replayed", "event_id": doc["id"]}


@router.post("/zoho/poll")
async def zoho_poll_fallback(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    """Polling fallback: returns polling watermark & count of events since last poll.

    In production this would call Zoho API `GET /crm/v2/Deals?modified_since=...`.
    Here we return the watermark state and next-poll suggestion. Admin-only.
    """
    user = await WebhookDeps.get_current_user(credentials)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admin can trigger poll")
    db = WebhookDeps.db
    watermark_doc = await db.webhook_watermark.find_one({"key": "zoho_poll"}, {"_id": 0})
    since = watermark_doc.get("watermark") if watermark_doc else None
    now_iso = datetime.now(timezone.utc).isoformat()
    q = {"source": "zoho_webhook"}
    if since:
        q["received_at"] = {"$gt": since}
    events_seen = await db.events.count_documents(q)
    await db.webhook_watermark.update_one(
        {"key": "zoho_poll"},
        {"$set": {"key": "zoho_poll", "watermark": now_iso, "last_poll_events_seen": events_seen}},
        upsert=True,
    )
    return {
        "status": "polled",
        "prev_watermark": since,
        "new_watermark": now_iso,
        "events_since_prev_watermark": events_seen,
        "note": "Zoho API polling is stubbed — wire real GET /crm/v2/Deals here when credentials provided.",
    }


@router.get("/zoho/status")
async def webhook_status(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    user = await WebhookDeps.get_current_user(credentials)
    _admin_or_cfo(user)
    db = WebhookDeps.db
    return {
        "total_events": await db.events.count_documents({}),
        "total_dead_letters": await db.dead_letter_queue.count_documents({}),
        "hmac_configured": bool(WebhookDeps.zoho_secret),
    }


# ============ helpers ============

async def _write_dlq(db, raw_json, raw_text, error: str) -> None:
    entry = {
        "id": str(uuid.uuid4()),
        "received_at": datetime.now(timezone.utc).isoformat(),
        "payload_json": raw_json,
        "payload_text": raw_text,
        "error": error,
        "source": "zoho_webhook",
    }
    await db.dead_letter_queue.insert_one(entry)


# ============ registration ============

async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    await db.events.create_index("idempotency_key", unique=True)
    await db.events.create_index("spa_id")
    await db.events.create_index("event_timestamp")
    await db.events.create_index("received_at")
    await db.dead_letter_queue.create_index("received_at")


def register_webhook_router(app_router, db, get_current_user, zoho_secret: str):
    """Wire the router into the main FastAPI app_router with shared deps."""
    WebhookDeps.db = db
    WebhookDeps.get_current_user = get_current_user
    WebhookDeps.zoho_secret = zoho_secret
    app_router.include_router(router)
