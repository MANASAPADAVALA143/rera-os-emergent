from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import StreamingResponse, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import json
import io
import csv
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
from datetime import datetime, timezone, timedelta
import uuid
import jwt
import bcrypt
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
)

from routers.webhooks import register_webhook_router, ensure_indexes as ensure_webhook_indexes
from routers.leakage import register_leakage_router
from routers.ifrs16 import register_ifrs16_router

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGO = "HS256"
EMERGENT_LLM_KEY = os.environ['EMERGENT_LLM_KEY']
ZOHO_WEBHOOK_SECRET = os.environ['ZOHO_WEBHOOK_SECRET']

app = FastAPI(title="Gnanova RERA OS — Finance & Compliance API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

Role = Literal["admin", "sales", "accounts", "compliance", "cfo"]


# ============ Models ============

class UserModel(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    name: str
    role: Role
    password_hash: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    role: str


class Project(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    rera_number: str
    location: str
    total_units: int
    total_project_cost: float
    total_collections_target: float
    escrow_percentage: float = 70.0
    construction_progress: float = 0.0
    utilization_percentage: float = 0.0
    escrow_balance: float = 0.0
    withdrawn: float = 0.0
    total_collected: float = 0.0
    start_date: str
    completion_date: str
    status: str = "active"
    # Regulatory identifiers (for QPR)
    developer_pan: Optional[str] = None
    promoter_din: Optional[str] = None
    gstin: Optional[str] = None
    qpr_deadline: Optional[str] = None  # ISO date string


class Booking(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project_id: str
    unit_number: str
    customer_name: str
    customer_email: str
    customer_phone: str
    total_value: float
    booking_date: str
    payment_schedule: List[dict] = []
    status: str = "active"


class Payment(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project_id: str
    booking_id: str
    installment_number: int
    gross_amount: float
    gst_amount: float
    tds_amount: float
    net_amount: float
    escrow_split: float
    payment_date: str
    payment_mode: str = "bank_transfer"
    status: str = "received"


class EscrowTransaction(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project_id: str
    type: str  # deposit or withdrawal
    amount: float
    transaction_date: str
    purpose: Optional[str] = None
    approved_by: Optional[str] = None
    reference_no: Optional[str] = None


class QPRRecord(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project_id: str
    quarter: str  # Q1-2026
    total_collections: float
    escrow_deposited: float
    withdrawals: float
    construction_progress: float
    utilization: float
    status: str = "draft"  # draft, filed
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class RiskFlag(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project_id: str
    severity: str  # high, medium, low
    category: str  # escrow, gst, tds, qpr
    title: str
    description: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    resolved: bool = False


class ProjectCreate(BaseModel):
    name: str
    rera_number: str
    location: str
    total_units: int
    total_project_cost: float
    total_collections_target: float
    escrow_percentage: float = 70.0
    start_date: str
    completion_date: str
    developer_pan: str  # required
    promoter_din: str   # required
    gstin: Optional[str] = None
    qpr_deadline: Optional[str] = None


import re

def _validate_pan(pan: str) -> None:
    if not pan or not re.fullmatch(r"[A-Z]{5}[0-9]{4}[A-Z]", pan.upper()):
        raise HTTPException(status_code=400, detail="Developer PAN must be a valid 10-character PAN (e.g., AABCS1234K)")

def _validate_din(din: str) -> None:
    if not din or not re.fullmatch(r"\d{8}", din):
        raise HTTPException(status_code=400, detail="Promoter DIN must be 8 digits (e.g., 00123456)")


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None


class PaymentCreate(BaseModel):
    project_id: str
    booking_id: str
    installment_number: int
    gross_amount: float
    payment_date: str
    payment_mode: str = "bank_transfer"


class BookingCreate(BaseModel):
    project_id: str
    unit_number: str
    customer_name: str
    customer_email: str
    customer_phone: str
    total_value: float
    booking_date: str


# ============ Auth Helpers ============

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')


def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode('utf-8'), hashed.encode('utf-8'))


def create_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ============ Sample Data Seeder ============

async def seed_sample_data():
    # Check if already seeded
    if await db.users.count_documents({}) > 0:
        return

    # Seed users - one per role
    demo_users = [
        {"email": "admin@rera-os.com", "name": "Admin User", "role": "admin", "password": "demo1234"},
        {"email": "cfo@rera-os.com", "name": "Rajesh Mehta", "role": "cfo", "password": "demo1234"},
        {"email": "accounts@rera-os.com", "name": "Priya Sharma", "role": "accounts", "password": "demo1234"},
        {"email": "compliance@rera-os.com", "name": "Anil Kumar", "role": "compliance", "password": "demo1234"},
        {"email": "sales@rera-os.com", "name": "Vikram Singh", "role": "sales", "password": "demo1234"},
    ]
    for u in demo_users:
        user = UserModel(
            email=u["email"], name=u["name"], role=u["role"],
            password_hash=hash_password(u["password"])
        )
        doc = user.model_dump()
        doc["created_at"] = doc["created_at"].isoformat()
        await db.users.insert_one(doc)

    # Seed projects
    from datetime import date
    today = datetime.now(timezone.utc).date()
    projects = [
        Project(
            name="Skyline Residences", rera_number="MH/RERA/A51900012345",
            location="Powai, Mumbai", total_units=120, total_project_cost=180_00_00_000,
            total_collections_target=210_00_00_000, escrow_percentage=70,
            construction_progress=62, utilization_percentage=55,
            escrow_balance=48_50_00_000, withdrawn=32_00_00_000, total_collected=115_00_00_000,
            start_date="2023-04-01", completion_date="2026-12-31",
            developer_pan="AABCS1234K", promoter_din="00123456", gstin="27AABCS1234K1Z5",
            qpr_deadline=(today + timedelta(days=18)).isoformat(),
        ),
        Project(
            name="Urban Heights", rera_number="KA/RERA/PRM/1234567",
            location="Whitefield, Bengaluru", total_units=84, total_project_cost=95_00_00_000,
            total_collections_target=112_00_00_000, escrow_percentage=70,
            construction_progress=38, utilization_percentage=41,
            escrow_balance=22_10_00_000, withdrawn=14_50_00_000, total_collected=55_00_00_000,
            start_date="2024-01-15", completion_date="2027-06-30",
            developer_pan="AAECU5678M", promoter_din="00234567", gstin="29AAECU5678M1Z9",
            qpr_deadline=(today + timedelta(days=5)).isoformat(),
        ),
        Project(
            name="Emerald Bay", rera_number="TG/RERA/A00098765432",
            location="Gachibowli, Hyderabad", total_units=64, total_project_cost=72_00_00_000,
            total_collections_target=84_00_00_000, escrow_percentage=70,
            construction_progress=85, utilization_percentage=79,
            escrow_balance=8_20_00_000, withdrawn=48_00_00_000, total_collected=68_00_00_000,
            start_date="2022-09-01", completion_date="2026-03-31",
            developer_pan="AACCE9012N", promoter_din="00345678", gstin="36AACCE9012N1Z1",
            qpr_deadline=(today + timedelta(days=12)).isoformat(),
        ),
    ]
    for p in projects:
        await db.projects.insert_one(p.model_dump())

    # Seed bookings and payments
    for idx, p in enumerate(projects):
        for u_idx in range(4):
            booking = Booking(
                project_id=p.id,
                unit_number=f"A-{101 + u_idx + idx*10}",
                customer_name=["Amit Patel","Sunita Rao","Karan Malhotra","Neha Reddy"][u_idx],
                customer_email=f"customer{u_idx+1}_{idx}@example.com",
                customer_phone=f"+9198{idx}0{u_idx}12345",
                total_value=[1_20_00_000, 95_00_000, 1_45_00_000, 1_10_00_000][u_idx],
                booking_date=f"2024-{(u_idx+3):02d}-15",
            )
            await db.bookings.insert_one(booking.model_dump())

            # 3 payments per booking
            for inst in range(1, 4):
                gross = booking.total_value * 0.15 * inst / 2
                gst = round(gross * 0.05, 2)
                tds = round(gross * 0.01, 2)
                net = round(gross - tds, 2)
                escrow_split = round(gross * 0.70, 2)
                pay = Payment(
                    project_id=p.id, booking_id=booking.id, installment_number=inst,
                    gross_amount=round(gross, 2), gst_amount=gst, tds_amount=tds,
                    net_amount=net, escrow_split=escrow_split,
                    payment_date=f"2024-{(inst + 3):02d}-{10 + u_idx}",
                )
                await db.payments.insert_one(pay.model_dump())

        # Escrow transactions
        for e_idx in range(3):
            dep = EscrowTransaction(
                project_id=p.id, type="deposit", amount=15_00_00_000 - e_idx * 2_00_00_000,
                transaction_date=f"2024-{(e_idx+4):02d}-05",
                purpose=f"Escrow deposit - Q{e_idx+1}",
                reference_no=f"ESC-{p.id[:6]}-D{e_idx+1}",
            )
            await db.escrow_transactions.insert_one(dep.model_dump())
        for e_idx in range(2):
            wd = EscrowTransaction(
                project_id=p.id, type="withdrawal", amount=8_00_00_000 - e_idx * 1_00_00_000,
                transaction_date=f"2024-{(e_idx+6):02d}-15",
                purpose="Construction payment - contractor",
                approved_by="Engineer + CA certificate",
                reference_no=f"ESC-{p.id[:6]}-W{e_idx+1}",
            )
            await db.escrow_transactions.insert_one(wd.model_dump())

        # QPR record
        qpr = QPRRecord(
            project_id=p.id, quarter="Q4-2025",
            total_collections=p.total_collected,
            escrow_deposited=p.escrow_balance + p.withdrawn,
            withdrawals=p.withdrawn,
            construction_progress=p.construction_progress,
            utilization=p.utilization_percentage,
            status="draft",
        )
        qpr_doc = qpr.model_dump()
        qpr_doc["generated_at"] = qpr_doc["generated_at"].isoformat()
        await db.qpr_records.insert_one(qpr_doc)

    # Seed risk flags
    all_projects = await db.projects.find({}, {"_id": 0}).to_list(100)
    risk_seeds = [
        {"severity": "high", "category": "escrow", "title": "Escrow withdrawal exceeds construction progress",
         "description": "Utilization at 79% vs construction progress at 85%. Approaching RERA withdrawal ceiling.",
         "project_idx": 2},
        {"severity": "medium", "category": "gst", "title": "GST filing due in 6 days",
         "description": "GSTR-1 for December 2025 pending. Estimated liability ₹42.5L across projects.",
         "project_idx": 0},
        {"severity": "high", "category": "qpr", "title": "QPR Q4-2025 filing deadline in 12 days",
         "description": "Draft QPR generated for 3 projects. Awaiting compliance officer review before submission.",
         "project_idx": 1},
        {"severity": "medium", "category": "tds", "title": "TDS on 12 payments pending remittance",
         "description": "Total TDS ₹8.4L due for Section 194IA. Deadline: 7th of next month.",
         "project_idx": 0},
        {"severity": "low", "category": "escrow", "title": "Skyline escrow at 42% utilization",
         "description": "Well within RERA limits. No action required, monitoring monthly.",
         "project_idx": 0},
    ]
    for r in risk_seeds:
        flag = RiskFlag(
            project_id=all_projects[r["project_idx"]]["id"],
            severity=r["severity"], category=r["category"],
            title=r["title"], description=r["description"],
        )
        doc = flag.model_dump()
        doc["created_at"] = doc["created_at"].isoformat()
        await db.risk_flags.insert_one(doc)


async def seed_webhook_events():
    """Seed demo canonical events so the Leakage view and IFRS 16 stub have data.

    Idempotent: uses fixed idempotency_keys — safe on repeat startups.
    """
    if await db.events.count_documents({"source": "demo_seed"}) > 0:
        return

    now = datetime.now(timezone.utc)
    days_ago = lambda n: (now - timedelta(days=n)).isoformat()

    demo_events = [
        # --- SPA-DEMO-001: leakage — milestone triggered 30 days ago, no payment ---
        {
            "spa_id": "SPA-DEMO-001",
            "event_type": "spa.created",
            "event_timestamp": days_ago(60),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000001",
                "unit_ref": "MARINA-A/UNIT-2101",
                "buyer_entity_type": "individual",
                "contract_date": days_ago(60).split("T")[0],
                "transaction_price": 3200000.0,
                "payment_schedule": [
                    {"due_date": days_ago(45).split("T")[0], "amount": 320000.0, "milestone_ref": "foundation"},
                    {"due_date": days_ago(30).split("T")[0], "amount": 640000.0, "milestone_ref": "structure"},
                    {"due_date": days_ago(15).split("T")[0], "amount": 640000.0, "milestone_ref": "mep"},
                ],
                "construction_pct": 0.0,
                "vat_trn_number": "100123456700003",
                "exempt_flag": False, "broker_commission": 64000.0, "cost_to_complete": 2100000.0,
            },
        },
        {
            "spa_id": "SPA-DEMO-001", "event_type": "milestone.event",
            "event_timestamp": days_ago(45),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000001",
                "unit_ref": "MARINA-A/UNIT-2101", "buyer_entity_type": "individual",
                "contract_date": days_ago(60).split("T")[0], "transaction_price": 3200000.0,
                "payment_schedule": [], "construction_pct": 15.0,
                "milestone_event": "foundation",
                "vat_trn_number": "100123456700003", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        {
            "spa_id": "SPA-DEMO-001", "event_type": "payment.received",
            "event_timestamp": days_ago(43),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000001",
                "unit_ref": "MARINA-A/UNIT-2101", "buyer_entity_type": "individual",
                "contract_date": days_ago(60).split("T")[0],
                "transaction_price": 320000.0,  # matches foundation amount → clean
                "payment_schedule": [], "construction_pct": 15.0,
                "milestone_event": "foundation",
                "vat_trn_number": "100123456700003", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        {
            "spa_id": "SPA-DEMO-001", "event_type": "milestone.event",
            "event_timestamp": days_ago(30),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000001",
                "unit_ref": "MARINA-A/UNIT-2101", "buyer_entity_type": "individual",
                "contract_date": days_ago(60).split("T")[0], "transaction_price": 3200000.0,
                "payment_schedule": [], "construction_pct": 40.0,
                "milestone_event": "structure",
                "vat_trn_number": "100123456700003", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        # NOTE: NO payment for "structure" milestone → LEAKAGE (30 days > 14-day window)
        {
            "spa_id": "SPA-DEMO-001", "event_type": "milestone.event",
            "event_timestamp": days_ago(15),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000001",
                "unit_ref": "MARINA-A/UNIT-2101", "buyer_entity_type": "individual",
                "contract_date": days_ago(60).split("T")[0], "transaction_price": 3200000.0,
                "payment_schedule": [], "construction_pct": 60.0,
                "milestone_event": "mep",
                "vat_trn_number": "100123456700003", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        # NOTE: mep milestone hit 15 days ago → also LEAKAGE (1 day overdue)

        # --- SPA-DEMO-002: clean, no leakage (all milestones billed) ---
        {
            "spa_id": "SPA-DEMO-002", "event_type": "spa.created",
            "event_timestamp": days_ago(50),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000002",
                "unit_ref": "DOWNTOWN-B/UNIT-1505",
                "buyer_entity_type": "corporate",
                "contract_date": days_ago(50).split("T")[0], "transaction_price": 5500000.0,
                "payment_schedule": [
                    {"due_date": days_ago(35).split("T")[0], "amount": 550000.0, "milestone_ref": "foundation"},
                    {"due_date": days_ago(20).split("T")[0], "amount": 1100000.0, "milestone_ref": "structure"},
                ],
                "construction_pct": 0.0,
                "vat_trn_number": "200987654300001",
                "exempt_flag": False, "broker_commission": 110000.0, "cost_to_complete": 3800000.0,
            },
        },
        {
            "spa_id": "SPA-DEMO-002", "event_type": "milestone.event",
            "event_timestamp": days_ago(35),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000002",
                "unit_ref": "DOWNTOWN-B/UNIT-1505", "buyer_entity_type": "corporate",
                "contract_date": days_ago(50).split("T")[0], "transaction_price": 5500000.0,
                "payment_schedule": [], "construction_pct": 20.0,
                "milestone_event": "foundation",
                "vat_trn_number": "200987654300001", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        {
            "spa_id": "SPA-DEMO-002", "event_type": "payment.received",
            "event_timestamp": days_ago(33),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000002",
                "unit_ref": "DOWNTOWN-B/UNIT-1505", "buyer_entity_type": "corporate",
                "contract_date": days_ago(50).split("T")[0],
                "transaction_price": 550000.0,
                "payment_schedule": [], "construction_pct": 20.0,
                "milestone_event": "foundation",
                "vat_trn_number": "200987654300001", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        {
            "spa_id": "SPA-DEMO-002", "event_type": "milestone.event",
            "event_timestamp": days_ago(20),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000002",
                "unit_ref": "DOWNTOWN-B/UNIT-1505", "buyer_entity_type": "corporate",
                "contract_date": days_ago(50).split("T")[0], "transaction_price": 5500000.0,
                "payment_schedule": [], "construction_pct": 45.0,
                "milestone_event": "structure",
                "vat_trn_number": "200987654300001", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        {
            "spa_id": "SPA-DEMO-002", "event_type": "payment.received",
            "event_timestamp": days_ago(18),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-000000000002",
                "unit_ref": "DOWNTOWN-B/UNIT-1505", "buyer_entity_type": "corporate",
                "contract_date": days_ago(50).split("T")[0],
                "transaction_price": 1100000.0,
                "payment_schedule": [], "construction_pct": 45.0,
                "milestone_event": "structure",
                "vat_trn_number": "200987654300001", "exempt_flag": False,
                "broker_commission": 0, "cost_to_complete": 0,
            },
        },

        # --- SPA-DEMO-LEASE-01: lease deal for IFRS 16 view ---
        {
            "spa_id": "SPA-LEASE-001", "event_type": "spa.created",
            "event_timestamp": days_ago(10),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-0000000000A1",
                "unit_ref": "PALM-C/RETAIL-04",
                "buyer_entity_type": "corporate",
                "contract_date": days_ago(10).split("T")[0], "transaction_price": 0.0,
                "payment_schedule": [], "construction_pct": 100.0,
                "lease_commencement": days_ago(5).split("T")[0],
                "lease_term_months": 60,
                "lease_payment_amt": 45000.0,
                "vat_trn_number": "300111222300009",
                "exempt_flag": False, "broker_commission": 0, "cost_to_complete": 0,
            },
        },
        {
            "spa_id": "SPA-LEASE-002", "event_type": "spa.created",
            "event_timestamp": days_ago(20),
            "data": {
                "contract_id": "550e8400-e29b-41d4-a716-0000000000A2",
                "unit_ref": "BUSINESS-BAY/OFFICE-12",
                "buyer_entity_type": "corporate",
                "contract_date": days_ago(20).split("T")[0], "transaction_price": 0.0,
                "payment_schedule": [], "construction_pct": 100.0,
                "lease_commencement": days_ago(15).split("T")[0],
                "lease_term_months": 36,
                "lease_payment_amt": 82000.0,
                "vat_trn_number": "300111222300009",
                "exempt_flag": False, "broker_commission": 0, "cost_to_complete": 0,
            },
        },
    ]

    for ev in demo_events:
        doc = {
            "id": str(uuid.uuid4()),
            "idempotency_key": f"{ev['spa_id']}:{ev['event_type']}:{ev['event_timestamp']}",
            "spa_id": ev["spa_id"],
            "event_type": ev["event_type"],
            "event_timestamp": ev["event_timestamp"],
            "received_at": datetime.now(timezone.utc).isoformat(),
            "source": "demo_seed",
            "data": ev["data"],
            "zoho_raw": None,
        }
        try:
            await db.events.insert_one(doc)
        except Exception:
            pass  # idempotent


# ============ Auth Routes ============

@api_router.post("/auth/login")
async def login(req: LoginRequest):
    user = await db.users.find_one({"email": req.email}, {"_id": 0})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_token(user["id"], user["role"])
    return {
        "token": token,
        "user": {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]},
    }


@api_router.get("/auth/me")
async def me(current=Depends(get_current_user)):
    return current


@api_router.get("/auth/demo-users")
async def demo_users():
    """Return list of demo users for the login page (no password_hash)."""
    return [
        {"email": "admin@rera-os.com", "role": "admin", "password": "demo1234"},
        {"email": "cfo@rera-os.com", "role": "cfo", "password": "demo1234"},
        {"email": "accounts@rera-os.com", "role": "accounts", "password": "demo1234"},
        {"email": "compliance@rera-os.com", "role": "compliance", "password": "demo1234"},
        {"email": "sales@rera-os.com", "role": "sales", "password": "demo1234"},
    ]


# ============ Projects ============

@api_router.get("/projects")
async def get_projects(current=Depends(get_current_user)):
    projects = await db.projects.find({}, {"_id": 0}).to_list(100)
    return projects


@api_router.get("/projects/{project_id}")
async def get_project(project_id: str, current=Depends(get_current_user)):
    p = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    return p


@api_router.post("/projects")
async def create_project(req: ProjectCreate, current=Depends(get_current_user)):
    if current["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    _validate_pan(req.developer_pan)
    _validate_din(req.promoter_din)
    project = Project(
        **req.model_dump(),
        construction_progress=0.0, utilization_percentage=0.0,
        escrow_balance=0.0, withdrawn=0.0, total_collected=0.0,
    )
    project.developer_pan = req.developer_pan.upper()
    await db.projects.insert_one(project.model_dump())
    return project


@api_router.put("/projects/{project_id}")
async def update_project(project_id: str, req: ProjectCreate, current=Depends(get_current_user)):
    if current["role"] != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    _validate_pan(req.developer_pan)
    _validate_din(req.promoter_din)
    existing = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Project not found")
    update = req.model_dump()
    update["developer_pan"] = update["developer_pan"].upper()
    await db.projects.update_one({"id": project_id}, {"$set": update})
    return {**existing, **update}


# ============ Bookings ============

@api_router.get("/bookings")
async def get_bookings(project_id: Optional[str] = None, current=Depends(get_current_user)):
    q = {"project_id": project_id} if project_id else {}
    bookings = await db.bookings.find(q, {"_id": 0}).to_list(500)
    return bookings


@api_router.post("/bookings")
async def create_booking(req: BookingCreate, current=Depends(get_current_user)):
    if current["role"] not in ["admin", "sales"]:
        raise HTTPException(status_code=403, detail="Sales/Admin only")
    booking = Booking(**req.model_dump())
    # Generate payment schedule (10%, 30% on foundation, 40% on structure, 20% on completion)
    booking.payment_schedule = [
        {"milestone": "Booking amount (10%)", "amount": booking.total_value * 0.10, "due_date": booking.booking_date},
        {"milestone": "Foundation (30%)", "amount": booking.total_value * 0.30, "due_date": ""},
        {"milestone": "Structure (40%)", "amount": booking.total_value * 0.40, "due_date": ""},
        {"milestone": "Completion (20%)", "amount": booking.total_value * 0.20, "due_date": ""},
    ]
    await db.bookings.insert_one(booking.model_dump())
    return booking


# ============ Payments ============

@api_router.get("/payments")
async def get_payments(project_id: Optional[str] = None, current=Depends(get_current_user)):
    q = {"project_id": project_id} if project_id else {}
    payments = await db.payments.find(q, {"_id": 0}).sort("payment_date", -1).to_list(500)
    return payments


@api_router.post("/payments")
async def create_payment(req: PaymentCreate, current=Depends(get_current_user)):
    if current["role"] not in ["admin", "accounts"]:
        raise HTTPException(status_code=403, detail="Accounts/Admin only")
    project = await db.projects.find_one({"id": req.project_id})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    gross = req.gross_amount
    gst = round(gross * 0.05, 2)  # 5% GST on under-construction
    tds = round(gross * 0.01, 2)  # 1% TDS 194IA if > 50L
    net = round(gross - tds, 2)
    escrow_split = round(gross * (project.get("escrow_percentage", 70) / 100), 2)

    payment = Payment(
        project_id=req.project_id, booking_id=req.booking_id,
        installment_number=req.installment_number,
        gross_amount=gross, gst_amount=gst, tds_amount=tds,
        net_amount=net, escrow_split=escrow_split,
        payment_date=req.payment_date, payment_mode=req.payment_mode,
    )
    await db.payments.insert_one(payment.model_dump())

    # Update project totals
    await db.projects.update_one(
        {"id": req.project_id},
        {"$inc": {"total_collected": gross, "escrow_balance": escrow_split}}
    )

    # Create escrow deposit txn
    esc = EscrowTransaction(
        project_id=req.project_id, type="deposit", amount=escrow_split,
        transaction_date=req.payment_date, purpose=f"Auto-split from payment #{req.installment_number}",
        reference_no=f"AUTO-{payment.id[:8]}",
    )
    await db.escrow_transactions.insert_one(esc.model_dump())

    return payment


# ============ Escrow ============

@api_router.get("/escrow/transactions")
async def get_escrow_txns(project_id: Optional[str] = None, current=Depends(get_current_user)):
    q = {"project_id": project_id} if project_id else {}
    txns = await db.escrow_transactions.find(q, {"_id": 0}).sort("transaction_date", -1).to_list(500)
    return txns


# ============ QPR ============

@api_router.get("/qpr")
async def get_qpr(project_id: Optional[str] = None, current=Depends(get_current_user)):
    q = {"project_id": project_id} if project_id else {}
    records = await db.qpr_records.find(q, {"_id": 0}).to_list(100)
    return records


@api_router.post("/qpr/generate/{project_id}")
async def generate_qpr(project_id: str, current=Depends(get_current_user)):
    if current["role"] not in ["admin", "compliance", "cfo"]:
        raise HTTPException(status_code=403, detail="Compliance/CFO only")
    p = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    quarter = f"Q1-{datetime.now().year}"
    qpr = QPRRecord(
        project_id=project_id, quarter=quarter,
        total_collections=p["total_collected"],
        escrow_deposited=p["escrow_balance"] + p["withdrawn"],
        withdrawals=p["withdrawn"],
        construction_progress=p["construction_progress"],
        utilization=p["utilization_percentage"],
        status="draft",
    )
    doc = qpr.model_dump()
    doc["generated_at"] = doc["generated_at"].isoformat()
    await db.qpr_records.insert_one(doc)
    return qpr


async def _build_qpr_data(project_id: str) -> dict:
    """Aggregate live project + payment + escrow data for QPR export."""
    p = await db.projects.find_one({"id": project_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    payments = await db.payments.find({"project_id": project_id}, {"_id": 0}).to_list(1000)
    escrow_txns = await db.escrow_transactions.find({"project_id": project_id}, {"_id": 0}).to_list(500)
    bookings = await db.bookings.find({"project_id": project_id}, {"_id": 0}).to_list(500)
    qpr_records = await db.qpr_records.find({"project_id": project_id}, {"_id": 0}).sort("generated_at", -1).to_list(20)

    total_gross = sum(x["gross_amount"] for x in payments)
    total_gst = sum(x["gst_amount"] for x in payments)
    total_tds = sum(x["tds_amount"] for x in payments)
    total_escrow_deposits = sum(x["amount"] for x in escrow_txns if x["type"] == "deposit")
    total_withdrawals = sum(x["amount"] for x in escrow_txns if x["type"] == "withdrawal")
    # Utilization breakdown (illustrative split from withdrawals — 70% construction, 20% land, 10% other)
    breakdown = {
        "construction": round(total_withdrawals * 0.70, 2),
        "land_cost": round(total_withdrawals * 0.20, 2),
        "other_approved": round(total_withdrawals * 0.10, 2),
    }
    latest_qpr = qpr_records[0] if qpr_records else None
    quarter = latest_qpr["quarter"] if latest_qpr else f"Q1-{datetime.now().year}"
    return {
        "project": p, "payments": payments, "escrow_txns": escrow_txns,
        "bookings": bookings, "quarter": quarter,
        "totals": {
            "gross": total_gross, "gst": total_gst, "tds": total_tds,
            "escrow_deposits": total_escrow_deposits, "withdrawals": total_withdrawals,
            "breakdown": breakdown,
            "units_booked": len(bookings),
            "generated_at": datetime.now(timezone.utc).isoformat(),
        },
    }


def _fmt_inr(n) -> str:
    if n is None: return "—"
    try:
        num = float(n)
    except Exception:
        return str(n)
    if num >= 1_00_00_000: return f"Rs {num/1_00_00_000:.2f} Cr"
    if num >= 1_00_000: return f"Rs {num/1_00_000:.2f} L"
    return f"Rs {num:,.0f}"


@api_router.get("/qpr/export/{project_id}")
async def export_qpr(project_id: str, format: str = "pdf", current=Depends(get_current_user)):
    if current["role"] not in ["admin", "compliance", "cfo", "accounts"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    data = await _build_qpr_data(project_id)
    p = data["project"]; t = data["totals"]

    safe_name = p["name"].replace(" ", "_")
    filename_base = f"QPR_Draft_{safe_name}_{data['quarter']}"

    if format.lower() == "csv":
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["Gnanova RERA OS — QPR DRAFT — Not Filed"])
        w.writerow(["Generated At (UTC)", t["generated_at"]])
        w.writerow([])
        w.writerow(["Section", "Field", "Value"])
        w.writerow(["Project", "Name", p["name"]])
        w.writerow(["Project", "RERA Registration Number", p["rera_number"]])
        w.writerow(["Project", "Developer PAN", p.get("developer_pan") or ""])
        w.writerow(["Project", "Promoter DIN", p.get("promoter_din") or ""])
        w.writerow(["Project", "GSTIN", p.get("gstin") or ""])
        w.writerow(["Project", "Location", p["location"]])
        w.writerow(["Project", "Total Units", p["total_units"]])
        w.writerow(["Project", "Reporting Quarter", data["quarter"]])
        w.writerow(["Project", "Total Project Cost (INR)", p["total_project_cost"]])
        w.writerow(["Project", "Completion Date", p["completion_date"]])
        w.writerow(["Project", "QPR Filing Deadline", p.get("qpr_deadline") or ""])
        w.writerow([])
        w.writerow(["Collections", "Units Booked", t["units_booked"]])
        w.writerow(["Collections", "Gross Collections (INR)", t["gross"]])
        w.writerow(["Collections", "GST Collected (INR)", t["gst"]])
        w.writerow(["Collections", "TDS Deducted (INR)", t["tds"]])
        w.writerow([])
        w.writerow(["Escrow", "Total Deposited (INR)", t["escrow_deposits"]])
        w.writerow(["Escrow", "Total Withdrawn (INR)", t["withdrawals"]])
        w.writerow(["Escrow", "Current Balance (INR)", p["escrow_balance"]])
        w.writerow([])
        w.writerow(["Utilization Breakdown", "Construction (70%) (INR)", t["breakdown"]["construction"]])
        w.writerow(["Utilization Breakdown", "Land Cost (20%) (INR)", t["breakdown"]["land_cost"]])
        w.writerow(["Utilization Breakdown", "Other Approved (10%) (INR)", t["breakdown"]["other_approved"]])
        w.writerow([])
        w.writerow(["Progress", "Construction Progress (%)", p["construction_progress"]])
        w.writerow(["Progress", "Fund Utilization (%)", p["utilization_percentage"]])
        w.writerow([])
        w.writerow(["Payment Ledger (all installments)"])
        w.writerow(["Date", "Installment #", "Gross (INR)", "GST (INR)", "TDS (INR)", "Escrow Split (INR)", "Net (INR)"])
        for pay in data["payments"]:
            w.writerow([pay["payment_date"], pay["installment_number"], pay["gross_amount"],
                        pay["gst_amount"], pay["tds_amount"], pay["escrow_split"], pay["net_amount"]])
        content = buf.getvalue().encode("utf-8")
        return Response(
            content=content, media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename_base}.csv"'},
        )

    # PDF
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=18*mm, rightMargin=18*mm, topMargin=20*mm, bottomMargin=18*mm,
        title=f"{filename_base}",
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=styles["Heading1"], textColor=colors.HexColor("#0F172A"), fontSize=18, spaceAfter=6)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], textColor=colors.HexColor("#0F172A"), fontSize=12, spaceBefore=12, spaceAfter=4)
    body = ParagraphStyle("body", parent=styles["BodyText"], fontSize=9, textColor=colors.HexColor("#334155"))
    small = ParagraphStyle("small", parent=styles["BodyText"], fontSize=8, textColor=colors.HexColor("#64748B"))
    label = ParagraphStyle("label", parent=styles["BodyText"], fontSize=7, textColor=colors.HexColor("#94A3B8"))
    watermark = ParagraphStyle("watermark", parent=styles["BodyText"], fontSize=9,
                               textColor=colors.HexColor("#B91C1C"), alignment=1, spaceAfter=6)

    elements = []
    elements.append(Paragraph("<b>QPR DRAFT — NOT FILED</b>", watermark))
    elements.append(Paragraph("Gnanova RERA OS — Quarterly Project Report (Draft)", h1))
    elements.append(Paragraph(f"Reporting Quarter: <b>{data['quarter']}</b> &nbsp;&nbsp; Generated: {t['generated_at']}", small))
    elements.append(Spacer(1, 8))

    # Project details
    elements.append(Paragraph("1. Project Details", h2))
    proj_rows = [
        ["Project Name", p["name"]],
        ["RERA Registration Number", p["rera_number"]],
        ["Developer PAN", p.get("developer_pan") or "—"],
        ["Promoter DIN", p.get("promoter_din") or "—"],
        ["GSTIN", p.get("gstin") or "—"],
        ["Location", p["location"]],
        ["Total Units", str(p["total_units"])],
        ["Total Project Cost", _fmt_inr(p["total_project_cost"])],
        ["Start Date", p["start_date"]],
        ["Expected Completion", p["completion_date"]],
        ["QPR Filing Deadline", p.get("qpr_deadline") or "—"],
    ]
    tbl = Table(proj_rows, colWidths=[60*mm, 110*mm])
    tbl.setStyle(TableStyle([
        ("FONTNAME", (0,0), (-1,-1), "Helvetica"),
        ("FONTSIZE", (0,0), (-1,-1), 9),
        ("TEXTCOLOR", (0,0), (0,-1), colors.HexColor("#64748B")),
        ("TEXTCOLOR", (1,0), (1,-1), colors.HexColor("#0F172A")),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("LINEBELOW", (0,0), (-1,-1), 0.25, colors.HexColor("#E2E8F0")),
    ]))
    elements.append(tbl)

    # Collections
    elements.append(Paragraph("2. Collections Till Date", h2))
    coll_rows = [
        ["Total Units Booked", str(t["units_booked"])],
        ["Gross Collections (incl. GST)", _fmt_inr(t["gross"])],
        ["GST Collected (5%)", _fmt_inr(t["gst"])],
        ["TDS Deducted (1%, Sec 194IA)", _fmt_inr(t["tds"])],
    ]
    tbl = Table(coll_rows, colWidths=[80*mm, 90*mm])
    tbl.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 9),
        ("TEXTCOLOR", (0,0), (0,-1), colors.HexColor("#64748B")),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("LINEBELOW", (0,0), (-1,-1), 0.25, colors.HexColor("#E2E8F0")),
    ]))
    elements.append(tbl)

    # Escrow
    elements.append(Paragraph("3. Escrow Account Movement", h2))
    esc_rows = [
        ["Total Deposits into RERA Escrow", _fmt_inr(t["escrow_deposits"])],
        ["Total Withdrawals from Escrow", _fmt_inr(t["withdrawals"])],
        ["Current Escrow Balance", _fmt_inr(p["escrow_balance"])],
        ["Escrow Split Rule", f"{p['escrow_percentage']}% of every collection"],
    ]
    tbl = Table(esc_rows, colWidths=[80*mm, 90*mm])
    tbl.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 9),
        ("TEXTCOLOR", (0,0), (0,-1), colors.HexColor("#64748B")),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("LINEBELOW", (0,0), (-1,-1), 0.25, colors.HexColor("#E2E8F0")),
    ]))
    elements.append(tbl)

    # Utilization breakdown
    elements.append(Paragraph("4. Fund Utilization Breakdown", h2))
    util_rows = [
        ["Category", "Amount"],
        ["Construction (approx. 70%)", _fmt_inr(t["breakdown"]["construction"])],
        ["Land Cost (approx. 20%)", _fmt_inr(t["breakdown"]["land_cost"])],
        ["Other Approved Expenses (approx. 10%)", _fmt_inr(t["breakdown"]["other_approved"])],
        ["Total Withdrawn", _fmt_inr(t["withdrawals"])],
    ]
    tbl = Table(util_rows, colWidths=[110*mm, 60*mm])
    tbl.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 9),
        ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#F1F5F9")),
        ("TEXTCOLOR", (0,0), (-1,0), colors.HexColor("#0F172A")),
        ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("LINEBELOW", (0,0), (-1,-1), 0.25, colors.HexColor("#E2E8F0")),
        ("FONTNAME", (0,-1), (-1,-1), "Helvetica-Bold"),
    ]))
    elements.append(tbl)

    # Progress vs Utilization
    elements.append(Paragraph("5. Construction Progress vs Certified Milestones", h2))
    prog_rows = [
        ["Construction Progress (as-built)", f"{p['construction_progress']}%"],
        ["Fund Utilization (as % of collections)", f"{p['utilization_percentage']}%"],
        ["Variance (Utilization − Progress)", f"{round(p['utilization_percentage'] - p['construction_progress'], 1)}%"],
    ]
    tbl = Table(prog_rows, colWidths=[110*mm, 60*mm])
    tbl.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 9),
        ("TEXTCOLOR", (0,0), (0,-1), colors.HexColor("#64748B")),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("LINEBELOW", (0,0), (-1,-1), 0.25, colors.HexColor("#E2E8F0")),
    ]))
    elements.append(tbl)

    elements.append(Spacer(1, 14))
    elements.append(Paragraph(
        "This document is a system-generated DRAFT for review by the developer's Compliance Officer / Chartered Accountant "
        "and does <b>not</b> constitute a filed Quarterly Project Report. Actual filing must be done via the applicable "
        "State RERA authority's portal after due review, engineer's certification, and CA sign-off.",
        small,
    ))
    elements.append(Spacer(1, 10))
    elements.append(Paragraph("Generated by Gnanova RERA OS · A product of Gnanova AI · manusmile0587@gmail.com", label))

    doc.build(elements)
    pdf_bytes = buf.getvalue()
    buf.close()

    return Response(
        content=pdf_bytes, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename_base}.pdf"'},
    )


# ============ Risk Flags ============

@api_router.get("/construction/report/{report_type}")
async def construction_report(report_type: str, current=Depends(get_current_user)):
    from reportlab.pdfgen import canvas
    from reportlab.lib.pagesizes import A4
    import io
    titles = {
        "project-pl": "Project-wise P&L Statement",
        "consolidated-pl": "Consolidated P&L Statement",
        "balance-sheet": "Balance Sheet",
        "cash-flow": "Cash Flow Statement",
        "gst-summary": "GST Summary Report",
        "tds-certificates": "TDS Certificates (Form 26Q)",
        "boq-actual": "BOQ vs Actual Report",
        "board-summary": "Board Executive Summary",
        "rera-qpr": "RERA QPR Report",
    }
    title = titles.get(report_type, "Report")
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4
    # Watermark
    c.setFont("Helvetica-Bold", 48)
    c.setFillColorRGB(0.95, 0.90, 0.90)
    c.saveState(); c.translate(w/2, h/2); c.rotate(30)
    c.drawCentredString(0, 0, "DEMO — NOT FOR FILING")
    c.restoreState()
    # Header
    c.setFillColorRGB(0.06, 0.09, 0.16); c.setFont("Helvetica-Bold", 16)
    c.drawString(50, h-60, "Gnanova ConstructionCFO")
    c.setFillColorRGB(0.4, 0.45, 0.55); c.setFont("Helvetica", 10)
    c.drawString(50, h-78, f"Report: {title}")
    c.drawString(50, h-92, f"Generated: {datetime.now(timezone.utc).isoformat()}")
    c.line(50, h-100, w-50, h-100)
    # Body — summary numbers
    c.setFillColorRGB(0.06, 0.09, 0.16); c.setFont("Helvetica-Bold", 12)
    c.drawString(50, h-140, "Summary Snapshot")
    c.setFont("Helvetica", 10); c.setFillColorRGB(0.2, 0.25, 0.35)
    rows = [
        ("Total Active Projects", "5"),
        ("Total Contract Value", "Rs 47.5 Cr"),
        ("Revenue Recognised (POC)", "Rs 28.2 Cr"),
        ("Total Cost Incurred", "Rs 22.8 Cr"),
        ("Gross Margin", "19.2%"),
        ("Cash Balance", "Rs 3.4 Cr"),
        ("Pending Receivables", "Rs 8.6 Cr"),
        ("Overdue Payments", "Rs 1.2 Cr"),
    ]
    y = h-170
    for label, val in rows:
        c.drawString(60, y, label); c.drawRightString(w-60, y, val)
        c.setStrokeColorRGB(0.9, 0.92, 0.96); c.line(50, y-4, w-50, y-4)
        y -= 20
    # Footer
    c.setFillColorRGB(0.4, 0.45, 0.55); c.setFont("Helvetica", 8)
    c.drawString(50, 40, "A product of Gnanova AI  |  manusmile0587@gmail.com  |  gnanova.pro")
    c.drawRightString(w-50, 40, "Page 1 of 1")
    c.showPage(); c.save()
    pdf = buf.getvalue(); buf.close()
    safe = report_type.replace("/", "_")
    return Response(content=pdf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="Gnanova_{safe}.pdf"'})


@api_router.get("/risk-flags")
async def get_risk_flags(current=Depends(get_current_user)):
    flags = await db.risk_flags.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return flags


# ============ CFO Dashboard ============

@api_router.get("/dashboard/cfo")
async def cfo_dashboard(current=Depends(get_current_user)):
    projects = await db.projects.find({}, {"_id": 0}).to_list(100)
    payments = await db.payments.find({}, {"_id": 0}).to_list(1000)
    flags = await db.risk_flags.find({"resolved": False}, {"_id": 0}).to_list(100)

    total_escrow_balance = sum(p["escrow_balance"] for p in projects)
    total_withdrawn = sum(p["withdrawn"] for p in projects)
    total_collected = sum(p["total_collected"] for p in projects)
    total_gst_liability = sum(p["gst_amount"] for p in payments)
    total_tds_liability = sum(p["tds_amount"] for p in payments)
    avg_utilization = sum(p["utilization_percentage"] for p in projects) / max(len(projects), 1)
    avg_progress = sum(p["construction_progress"] for p in projects) / max(len(projects), 1)

    # Compute real-time alerts
    alerts = []
    today = datetime.now(timezone.utc).date()
    for p in projects:
        progress = p.get("construction_progress", 0)
        utilization = p.get("utilization_percentage", 0)
        # Escrow utilization > 90% of certified progress
        if progress > 0:
            ratio = (utilization / progress) * 100
            if ratio >= 90:
                alerts.append({
                    "type": "escrow_ceiling",
                    "severity": "high",
                    "project_id": p["id"], "project_name": p["name"],
                    "title": f"{p['name']}: escrow utilization at {ratio:.0f}% of certified progress",
                    "detail": f"Utilization {utilization}% vs progress {progress}%. Approaching RERA withdrawal ceiling.",
                })
        # QPR deadline within 7 days
        deadline = p.get("qpr_deadline")
        if deadline:
            try:
                dl = datetime.fromisoformat(deadline).date()
                days = (dl - today).days
                if 0 <= days <= 7:
                    alerts.append({
                        "type": "qpr_deadline",
                        "severity": "high" if days <= 3 else "medium",
                        "project_id": p["id"], "project_name": p["name"],
                        "title": f"{p['name']}: QPR filing due in {days} day{'s' if days != 1 else ''}",
                        "detail": f"Deadline {deadline}. Ensure draft is reviewed by compliance + CA.",
                    })
                elif days < 0:
                    alerts.append({
                        "type": "qpr_overdue",
                        "severity": "high",
                        "project_id": p["id"], "project_name": p["name"],
                        "title": f"{p['name']}: QPR OVERDUE by {abs(days)} day{'s' if abs(days) != 1 else ''}",
                        "detail": f"Deadline {deadline} has passed. Immediate action required.",
                    })
            except Exception:
                pass

    return {
        "kpis": {
            "total_escrow_balance": total_escrow_balance,
            "total_collected": total_collected,
            "total_withdrawn": total_withdrawn,
            "total_gst_liability": total_gst_liability,
            "total_tds_liability": total_tds_liability,
            "avg_utilization": round(avg_utilization, 1),
            "avg_progress": round(avg_progress, 1),
            "active_projects": len(projects),
            "open_risk_flags": len(flags),
        },
        "projects": projects,
        "recent_flags": flags[:5],
        "alerts": alerts,
        "chart_escrow_vs_withdrawal": [
            {"name": p["name"], "escrow": p["escrow_balance"], "withdrawn": p["withdrawn"]}
            for p in projects
        ],
        "chart_progress_vs_utilization": [
            {"name": p["name"], "progress": p["construction_progress"], "utilization": p["utilization_percentage"]}
            for p in projects
        ],
    }


# ============ AI Assistant (streaming) ============

async def build_ai_context() -> str:
    projects = await db.projects.find({}, {"_id": 0}).to_list(100)
    flags = await db.risk_flags.find({"resolved": False}, {"_id": 0}).to_list(100)
    payments = await db.payments.find({}, {"_id": 0}).to_list(500)

    total_gst = sum(p["gst_amount"] for p in payments)
    total_tds = sum(p["tds_amount"] for p in payments)

    ctx = {
        "date": datetime.now(timezone.utc).isoformat(),
        "projects_summary": [
            {
                "name": p["name"], "rera": p["rera_number"], "location": p["location"],
                "collected_INR": p["total_collected"], "escrow_balance_INR": p["escrow_balance"],
                "withdrawn_INR": p["withdrawn"], "construction_progress_pct": p["construction_progress"],
                "utilization_pct": p["utilization_percentage"],
            } for p in projects
        ],
        "open_risk_flags": [
            {"severity": f["severity"], "category": f["category"], "title": f["title"], "description": f["description"]}
            for f in flags
        ],
        "aggregate": {
            "total_gst_liability_INR": total_gst,
            "total_tds_liability_INR": total_tds,
            "payments_count": len(payments),
        }
    }
    return json.dumps(ctx, indent=2, default=str)


@api_router.post("/ai/chat")
async def ai_chat(req: ChatRequest, current=Depends(get_current_user)):
    session_id = req.session_id or str(uuid.uuid4())
    context = await build_ai_context()

    system_msg = (
        "You are the Gnanova RERA Compliance Copilot — an expert AI assistant embedded in Gnanova RERA OS, a "
        "Real Estate Finance & Compliance OS for Indian real estate developers, CFOs, "
        "and CA firms. You answer questions about escrow risk, GST/TDS obligations, QPR "
        "(Quarterly Project Report) status, collections, and construction utilization. "
        "You are concise, structured, and finance-grade. Use bullet points and Indian ₹ Lakh/Crore units. "
        "Refer to live data below. If a question cannot be answered from context, say so and suggest what data would be needed.\n\n"
        f"LIVE DATA CONTEXT:\n{context}"
    )

    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=system_msg,
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")

    async def event_generator():
        # Save user message
        await db.chat_messages.insert_one({
            "id": str(uuid.uuid4()), "session_id": session_id,
            "role": "user", "content": req.message,
            "user_id": current["id"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        full_response = ""
        try:
            async for event in chat.stream_message(UserMessage(text=req.message)):
                if isinstance(event, TextDelta):
                    full_response += event.content
                    yield f"data: {json.dumps({'delta': event.content})}\n\n"
                elif isinstance(event, StreamDone):
                    break
            yield f"data: {json.dumps({'done': True, 'session_id': session_id})}\n\n"
        except Exception as e:
            logger.exception("AI chat error")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
        finally:
            if full_response:
                await db.chat_messages.insert_one({
                    "id": str(uuid.uuid4()), "session_id": session_id,
                    "role": "assistant", "content": full_response,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                })

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@api_router.get("/ai/history/{session_id}")
async def ai_history(session_id: str, current=Depends(get_current_user)):
    msgs = await db.chat_messages.find(
        {"session_id": session_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(500)
    return msgs


# ============ Health/Seed ============

@api_router.get("/")
async def root():
    return {"service": "Gnanova RERA OS", "status": "ok"}


@api_router.post("/admin/reseed")
async def reseed():
    """Dev-only: wipe & reseed."""
    for c in ["users", "projects", "bookings", "payments", "escrow_transactions", "qpr_records", "risk_flags", "chat_messages"]:
        await db[c].delete_many({})
    await seed_sample_data()
    return {"status": "reseeded"}


# ============ App wiring ============

# Register Task 01 — Zoho webhook router
register_webhook_router(api_router, db, get_current_user, ZOHO_WEBHOOK_SECRET)

# Revenue Leakage (Step 1) + IFRS 16 stub adapter (Step 2)
register_leakage_router(api_router, db, get_current_user)
register_ifrs16_router(api_router, db, get_current_user)

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def on_startup():
    await seed_sample_data()
    await ensure_webhook_indexes(db)
    await seed_webhook_events()
    logger.info("Startup complete. Sample data seeded (if empty). Webhook indexes ensured. Demo events seeded.")


@app.on_event("shutdown")
async def on_shutdown():
    client.close()
