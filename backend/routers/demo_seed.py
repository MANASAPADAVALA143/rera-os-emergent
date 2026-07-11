"""
Task 01 canonical event stream — expanded demo portfolio (v2).

13 UAE-market demo SPAs:
  - 5 leakage cases (mixed overdue days, 1-3 flagged milestones each, ~AED 5.7M at risk)
  - 3 clean SPAs (all milestones billed within window)
  - 5 lease SPAs (retail/office/warehouse, terms 12/24/36/60/120 months)

All tagged `source: "demo_seed_v2"` for idempotent seeding. When the fork
agent adds v3 or when real Zoho data arrives, wipe on this marker.
"""
from datetime import datetime, timezone, timedelta
from typing import Callable


def _days_ago(now: datetime) -> Callable[[int], str]:
    return lambda n: (now - timedelta(days=n)).isoformat()


def _date_ago(now: datetime) -> Callable[[int], str]:
    return lambda n: (now - timedelta(days=n)).date().isoformat()


def _base_data(**overrides) -> dict:
    """Sensible defaults for the 20-field canonical schema."""
    d = {
        "contract_id": None,
        "unit_ref": None,
        "buyer_entity_type": "individual",
        "contract_date": None,
        "transaction_price": 0.0,
        "payment_schedule": [],
        "construction_pct": 0.0,
        "milestone_event": None,
        "handover_date": None,
        "lease_commencement": None,
        "lease_term_months": None,
        "lease_payment_amt": None,
        "vat_trn_number": "100123456700003",
        "supply_date": None,
        "exempt_flag": False,
        "installment_receipt": None,
        "broker_commission": 0.0,
        "cost_to_complete": 0.0,
        "penalty_clause": None,
        "disclosure_period": None,
    }
    d.update(overrides)
    return d


def build_demo_events(now: datetime | None = None) -> list[dict]:
    """Return list of canonical event payloads (no idempotency_key, no id).

    Caller wraps each with envelope fields.
    """
    now = now or datetime.now(timezone.utc)
    ago = _days_ago(now)
    dago = _date_ago(now)
    events: list[dict] = []

    # ============ LEAKAGE SPAs (5) ============
    # Pattern per SPA: spa.created → milestone.event(s) → optional payment.received.
    # A milestone is a leak if construction.progress/milestone.event fired but no
    # matching payment.received (by milestone_ref or amount) or installment_receipt
    # within the 14-day window.

    # 1) Marina Heights Residences — 1 flagged (structure), 15d overdue, low value
    events += [
        {
            "spa_id": "SPA-MAR-001", "event_type": "spa.created",
            "event_timestamp": ago(60),
            "data": _base_data(
                contract_id="a1000000-e29b-41d4-a716-000000000001",
                unit_ref="MARINA-HEIGHTS/APT-1802",
                buyer_entity_type="individual",
                contract_date=dago(60),
                transaction_price=1_800_000.0,
                payment_schedule=[
                    {"due_date": dago(45), "amount": 180_000.0, "milestone_ref": "foundation"},
                    {"due_date": dago(30), "amount": 240_000.0, "milestone_ref": "structure"},
                ],
                broker_commission=36_000.0, cost_to_complete=1_100_000.0,
            ),
        },
        {
            "spa_id": "SPA-MAR-001", "event_type": "milestone.event",
            "event_timestamp": ago(45),
            "data": _base_data(
                contract_id="a1000000-e29b-41d4-a716-000000000001",
                unit_ref="MARINA-HEIGHTS/APT-1802", contract_date=dago(60),
                transaction_price=1_800_000.0, construction_pct=20.0,
                milestone_event="foundation",
            ),
        },
        {
            "spa_id": "SPA-MAR-001", "event_type": "payment.received",
            "event_timestamp": ago(43),
            "data": _base_data(
                contract_id="a1000000-e29b-41d4-a716-000000000001",
                unit_ref="MARINA-HEIGHTS/APT-1802", contract_date=dago(60),
                transaction_price=180_000.0, milestone_event="foundation",
            ),
        },
        {
            "spa_id": "SPA-MAR-001", "event_type": "milestone.event",
            "event_timestamp": ago(29),
            "data": _base_data(
                contract_id="a1000000-e29b-41d4-a716-000000000001",
                unit_ref="MARINA-HEIGHTS/APT-1802", contract_date=dago(60),
                transaction_price=1_800_000.0, construction_pct=45.0,
                milestone_event="structure",
            ),
        },
        # NO payment for structure → LEAK (29 days since trigger, 15d overdue)
    ]

    # 2) Downtown Views Tower — 2 flagged (structure 45d, mep 30d)
    events += [
        {
            "spa_id": "SPA-DWN-001", "event_type": "spa.created",
            "event_timestamp": ago(80),
            "data": _base_data(
                contract_id="a2000000-e29b-41d4-a716-000000000002",
                unit_ref="DOWNTOWN-VIEWS/PENTHOUSE-4001",
                buyer_entity_type="corporate",
                contract_date=dago(80),
                transaction_price=8_500_000.0,
                payment_schedule=[
                    {"due_date": dago(65), "amount": 850_000.0, "milestone_ref": "foundation"},
                    {"due_date": dago(59), "amount": 800_000.0, "milestone_ref": "structure"},
                    {"due_date": dago(44), "amount": 900_000.0, "milestone_ref": "mep"},
                ],
                vat_trn_number="200987654300001",
                broker_commission=170_000.0, cost_to_complete=5_400_000.0,
            ),
        },
        {
            "spa_id": "SPA-DWN-001", "event_type": "milestone.event",
            "event_timestamp": ago(65),
            "data": _base_data(
                contract_id="a2000000-e29b-41d4-a716-000000000002",
                unit_ref="DOWNTOWN-VIEWS/PENTHOUSE-4001", buyer_entity_type="corporate",
                contract_date=dago(80), transaction_price=8_500_000.0, construction_pct=18.0,
                milestone_event="foundation",
                vat_trn_number="200987654300001",
            ),
        },
        {
            "spa_id": "SPA-DWN-001", "event_type": "payment.received",
            "event_timestamp": ago(63),
            "data": _base_data(
                contract_id="a2000000-e29b-41d4-a716-000000000002",
                unit_ref="DOWNTOWN-VIEWS/PENTHOUSE-4001", buyer_entity_type="corporate",
                contract_date=dago(80), transaction_price=850_000.0,
                milestone_event="foundation",
                vat_trn_number="200987654300001",
            ),
        },
        {
            "spa_id": "SPA-DWN-001", "event_type": "milestone.event",
            "event_timestamp": ago(59),
            "data": _base_data(
                contract_id="a2000000-e29b-41d4-a716-000000000002",
                unit_ref="DOWNTOWN-VIEWS/PENTHOUSE-4001", buyer_entity_type="corporate",
                contract_date=dago(80), transaction_price=8_500_000.0, construction_pct=40.0,
                milestone_event="structure",
                vat_trn_number="200987654300001",
            ),
        },
        {
            "spa_id": "SPA-DWN-001", "event_type": "milestone.event",
            "event_timestamp": ago(44),
            "data": _base_data(
                contract_id="a2000000-e29b-41d4-a716-000000000002",
                unit_ref="DOWNTOWN-VIEWS/PENTHOUSE-4001", buyer_entity_type="corporate",
                contract_date=dago(80), transaction_price=8_500_000.0, construction_pct=62.0,
                milestone_event="mep",
                vat_trn_number="200987654300001",
            ),
        },
        # structure + mep unpaid → 2 leaks
    ]

    # 3) Palm Retail Plaza — 3 flagged (foundation 91d, structure 61d, mep 31d overdue)
    events += [
        {
            "spa_id": "SPA-PLM-001", "event_type": "spa.created",
            "event_timestamp": ago(120),
            "data": _base_data(
                contract_id="a3000000-e29b-41d4-a716-000000000003",
                unit_ref="PALM-RETAIL/RTL-G07",
                buyer_entity_type="corporate",
                contract_date=dago(120),
                transaction_price=6_500_000.0,
                payment_schedule=[
                    {"due_date": dago(105), "amount": 500_000.0, "milestone_ref": "foundation"},
                    {"due_date": dago(75), "amount": 750_000.0, "milestone_ref": "structure"},
                    {"due_date": dago(45), "amount": 950_000.0, "milestone_ref": "mep"},
                ],
                vat_trn_number="300111222300009",
                broker_commission=130_000.0, cost_to_complete=4_200_000.0,
            ),
        },
        {
            "spa_id": "SPA-PLM-001", "event_type": "milestone.event",
            "event_timestamp": ago(105),
            "data": _base_data(
                contract_id="a3000000-e29b-41d4-a716-000000000003",
                unit_ref="PALM-RETAIL/RTL-G07", buyer_entity_type="corporate",
                contract_date=dago(120), transaction_price=6_500_000.0, construction_pct=15.0,
                milestone_event="foundation",
                vat_trn_number="300111222300009",
            ),
        },
        {
            "spa_id": "SPA-PLM-001", "event_type": "milestone.event",
            "event_timestamp": ago(75),
            "data": _base_data(
                contract_id="a3000000-e29b-41d4-a716-000000000003",
                unit_ref="PALM-RETAIL/RTL-G07", buyer_entity_type="corporate",
                contract_date=dago(120), transaction_price=6_500_000.0, construction_pct=38.0,
                milestone_event="structure",
                vat_trn_number="300111222300009",
            ),
        },
        {
            "spa_id": "SPA-PLM-001", "event_type": "milestone.event",
            "event_timestamp": ago(45),
            "data": _base_data(
                contract_id="a3000000-e29b-41d4-a716-000000000003",
                unit_ref="PALM-RETAIL/RTL-G07", buyer_entity_type="corporate",
                contract_date=dago(120), transaction_price=6_500_000.0, construction_pct=58.0,
                milestone_event="mep",
                vat_trn_number="300111222300009",
            ),
        },
        # All 3 milestones unpaid → 3 leaks (worst SPA)
    ]

    # 4) Business Bay Tower — 1 flagged (structure), 30d overdue
    events += [
        {
            "spa_id": "SPA-BBT-001", "event_type": "spa.created",
            "event_timestamp": ago(70),
            "data": _base_data(
                contract_id="a4000000-e29b-41d4-a716-000000000004",
                unit_ref="BUSINESS-BAY/OFC-2210",
                buyer_entity_type="corporate",
                contract_date=dago(70),
                transaction_price=4_100_000.0,
                payment_schedule=[
                    {"due_date": dago(55), "amount": 410_000.0, "milestone_ref": "foundation"},
                    {"due_date": dago(44), "amount": 620_000.0, "milestone_ref": "structure"},
                ],
                vat_trn_number="400555666700007",
                broker_commission=82_000.0, cost_to_complete=2_800_000.0,
            ),
        },
        {
            "spa_id": "SPA-BBT-001", "event_type": "milestone.event",
            "event_timestamp": ago(55),
            "data": _base_data(
                contract_id="a4000000-e29b-41d4-a716-000000000004",
                unit_ref="BUSINESS-BAY/OFC-2210", buyer_entity_type="corporate",
                contract_date=dago(70), transaction_price=4_100_000.0, construction_pct=22.0,
                milestone_event="foundation",
                vat_trn_number="400555666700007",
            ),
        },
        {
            "spa_id": "SPA-BBT-001", "event_type": "payment.received",
            "event_timestamp": ago(53),
            "data": _base_data(
                contract_id="a4000000-e29b-41d4-a716-000000000004",
                unit_ref="BUSINESS-BAY/OFC-2210", buyer_entity_type="corporate",
                contract_date=dago(70), transaction_price=410_000.0,
                milestone_event="foundation",
                vat_trn_number="400555666700007",
            ),
        },
        {
            "spa_id": "SPA-BBT-001", "event_type": "milestone.event",
            "event_timestamp": ago(44),
            "data": _base_data(
                contract_id="a4000000-e29b-41d4-a716-000000000004",
                unit_ref="BUSINESS-BAY/OFC-2210", buyer_entity_type="corporate",
                contract_date=dago(70), transaction_price=4_100_000.0, construction_pct=44.0,
                milestone_event="structure",
                vat_trn_number="400555666700007",
            ),
        },
        # structure unpaid → 1 leak
    ]

    # 5) JBR Coastal Suites — 2 flagged (foundation 60d, structure 30d)
    events += [
        {
            "spa_id": "SPA-JBR-001", "event_type": "spa.created",
            "event_timestamp": ago(90),
            "data": _base_data(
                contract_id="a5000000-e29b-41d4-a716-000000000005",
                unit_ref="JBR-COASTAL/APT-1204",
                buyer_entity_type="individual",
                contract_date=dago(90),
                transaction_price=2_900_000.0,
                payment_schedule=[
                    {"due_date": dago(74), "amount": 380_000.0, "milestone_ref": "foundation"},
                    {"due_date": dago(44), "amount": 560_000.0, "milestone_ref": "structure"},
                ],
                broker_commission=58_000.0, cost_to_complete=1_950_000.0,
            ),
        },
        {
            "spa_id": "SPA-JBR-001", "event_type": "milestone.event",
            "event_timestamp": ago(74),
            "data": _base_data(
                contract_id="a5000000-e29b-41d4-a716-000000000005",
                unit_ref="JBR-COASTAL/APT-1204", contract_date=dago(90),
                transaction_price=2_900_000.0, construction_pct=22.0,
                milestone_event="foundation",
            ),
        },
        {
            "spa_id": "SPA-JBR-001", "event_type": "milestone.event",
            "event_timestamp": ago(44),
            "data": _base_data(
                contract_id="a5000000-e29b-41d4-a716-000000000005",
                unit_ref="JBR-COASTAL/APT-1204", contract_date=dago(90),
                transaction_price=2_900_000.0, construction_pct=48.0,
                milestone_event="structure",
            ),
        },
        # Both unpaid → 2 leaks
    ]

    # ============ CLEAN SPAs (3) — all milestones billed within window ============

    # 6) Al Reem Gardens — 2 milestones, both paid
    events += [
        {
            "spa_id": "SPA-ARM-001", "event_type": "spa.created",
            "event_timestamp": ago(55),
            "data": _base_data(
                contract_id="b1000000-e29b-41d4-a716-000000000006",
                unit_ref="AL-REEM-GARDENS/APT-905",
                buyer_entity_type="individual",
                contract_date=dago(55),
                transaction_price=2_200_000.0,
                payment_schedule=[
                    {"due_date": dago(40), "amount": 220_000.0, "milestone_ref": "foundation"},
                    {"due_date": dago(20), "amount": 330_000.0, "milestone_ref": "structure"},
                ],
                broker_commission=44_000.0, cost_to_complete=1_350_000.0,
            ),
        },
        {
            "spa_id": "SPA-ARM-001", "event_type": "milestone.event",
            "event_timestamp": ago(40),
            "data": _base_data(
                contract_id="b1000000-e29b-41d4-a716-000000000006",
                unit_ref="AL-REEM-GARDENS/APT-905", contract_date=dago(55),
                transaction_price=2_200_000.0, construction_pct=25.0,
                milestone_event="foundation",
            ),
        },
        {
            "spa_id": "SPA-ARM-001", "event_type": "payment.received",
            "event_timestamp": ago(38),
            "data": _base_data(
                contract_id="b1000000-e29b-41d4-a716-000000000006",
                unit_ref="AL-REEM-GARDENS/APT-905", contract_date=dago(55),
                transaction_price=220_000.0, milestone_event="foundation",
            ),
        },
        {
            "spa_id": "SPA-ARM-001", "event_type": "milestone.event",
            "event_timestamp": ago(20),
            "data": _base_data(
                contract_id="b1000000-e29b-41d4-a716-000000000006",
                unit_ref="AL-REEM-GARDENS/APT-905", contract_date=dago(55),
                transaction_price=2_200_000.0, construction_pct=48.0,
                milestone_event="structure",
            ),
        },
        {
            "spa_id": "SPA-ARM-001", "event_type": "payment.received",
            "event_timestamp": ago(15),
            "data": _base_data(
                contract_id="b1000000-e29b-41d4-a716-000000000006",
                unit_ref="AL-REEM-GARDENS/APT-905", contract_date=dago(55),
                transaction_price=330_000.0, milestone_event="structure",
            ),
        },
    ]

    # 7) Sky Residences DIFC — 1 milestone, paid
    events += [
        {
            "spa_id": "SPA-SKY-001", "event_type": "spa.created",
            "event_timestamp": ago(35),
            "data": _base_data(
                contract_id="b2000000-e29b-41d4-a716-000000000007",
                unit_ref="SKY-DIFC/APT-3312",
                buyer_entity_type="corporate",
                contract_date=dago(35),
                transaction_price=5_800_000.0,
                payment_schedule=[
                    {"due_date": dago(20), "amount": 580_000.0, "milestone_ref": "foundation"},
                ],
                vat_trn_number="200987654300001",
                broker_commission=116_000.0, cost_to_complete=3_600_000.0,
            ),
        },
        {
            "spa_id": "SPA-SKY-001", "event_type": "milestone.event",
            "event_timestamp": ago(20),
            "data": _base_data(
                contract_id="b2000000-e29b-41d4-a716-000000000007",
                unit_ref="SKY-DIFC/APT-3312", buyer_entity_type="corporate",
                contract_date=dago(35), transaction_price=5_800_000.0, construction_pct=15.0,
                milestone_event="foundation",
                vat_trn_number="200987654300001",
            ),
        },
        {
            "spa_id": "SPA-SKY-001", "event_type": "payment.received",
            "event_timestamp": ago(18),
            "data": _base_data(
                contract_id="b2000000-e29b-41d4-a716-000000000007",
                unit_ref="SKY-DIFC/APT-3312", buyer_entity_type="corporate",
                contract_date=dago(35), transaction_price=580_000.0,
                milestone_event="foundation",
                vat_trn_number="200987654300001",
            ),
        },
    ]

    # 8) Creek Harbour Views — 3 milestones, all paid
    events += [
        {
            "spa_id": "SPA-CRK-001", "event_type": "spa.created",
            "event_timestamp": ago(85),
            "data": _base_data(
                contract_id="b3000000-e29b-41d4-a716-000000000008",
                unit_ref="CREEK-HARBOUR/APT-1801",
                buyer_entity_type="individual",
                contract_date=dago(85),
                transaction_price=3_400_000.0,
                payment_schedule=[
                    {"due_date": dago(70), "amount": 340_000.0, "milestone_ref": "foundation"},
                    {"due_date": dago(50), "amount": 510_000.0, "milestone_ref": "structure"},
                    {"due_date": dago(20), "amount": 680_000.0, "milestone_ref": "mep"},
                ],
                broker_commission=68_000.0, cost_to_complete=2_200_000.0,
            ),
        },
        {
            "spa_id": "SPA-CRK-001", "event_type": "milestone.event",
            "event_timestamp": ago(70),
            "data": _base_data(
                contract_id="b3000000-e29b-41d4-a716-000000000008",
                unit_ref="CREEK-HARBOUR/APT-1801", contract_date=dago(85),
                transaction_price=3_400_000.0, construction_pct=20.0,
                milestone_event="foundation",
            ),
        },
        {
            "spa_id": "SPA-CRK-001", "event_type": "payment.received",
            "event_timestamp": ago(68),
            "data": _base_data(
                contract_id="b3000000-e29b-41d4-a716-000000000008",
                unit_ref="CREEK-HARBOUR/APT-1801", contract_date=dago(85),
                transaction_price=340_000.0, milestone_event="foundation",
            ),
        },
        {
            "spa_id": "SPA-CRK-001", "event_type": "milestone.event",
            "event_timestamp": ago(50),
            "data": _base_data(
                contract_id="b3000000-e29b-41d4-a716-000000000008",
                unit_ref="CREEK-HARBOUR/APT-1801", contract_date=dago(85),
                transaction_price=3_400_000.0, construction_pct=42.0,
                milestone_event="structure",
            ),
        },
        {
            "spa_id": "SPA-CRK-001", "event_type": "payment.received",
            "event_timestamp": ago(47),
            "data": _base_data(
                contract_id="b3000000-e29b-41d4-a716-000000000008",
                unit_ref="CREEK-HARBOUR/APT-1801", contract_date=dago(85),
                transaction_price=510_000.0, milestone_event="structure",
            ),
        },
        {
            "spa_id": "SPA-CRK-001", "event_type": "milestone.event",
            "event_timestamp": ago(20),
            "data": _base_data(
                contract_id="b3000000-e29b-41d4-a716-000000000008",
                unit_ref="CREEK-HARBOUR/APT-1801", contract_date=dago(85),
                transaction_price=3_400_000.0, construction_pct=68.0,
                milestone_event="mep",
            ),
        },
        {
            "spa_id": "SPA-CRK-001", "event_type": "payment.received",
            "event_timestamp": ago(18),
            "data": _base_data(
                contract_id="b3000000-e29b-41d4-a716-000000000008",
                unit_ref="CREEK-HARBOUR/APT-1801", contract_date=dago(85),
                transaction_price=680_000.0, milestone_event="mep",
            ),
        },
    ]

    # ============ LEASE SPAs (5) — IFRS 16 view ============
    lease_specs = [
        # (spa_id, unit_ref, buyer_type, days_since_start, term_months, monthly, contract_uuid)
        ("SPA-LSE-PLM-12",  "PALM-RETAIL/RTL-A02",   "corporate",  10,  12,  65_000.0, "c1000000-e29b-41d4-a716-000000000009"),
        ("SPA-LSE-BBO-24",  "BUSINESS-BAY/OFC-1509", "corporate",  25,  24,  45_000.0, "c2000000-e29b-41d4-a716-000000000010"),
        ("SPA-LSE-JFZ-36",  "JAFZA/WAREHOUSE-14",    "corporate",  60,  36,  32_000.0, "c3000000-e29b-41d4-a716-000000000011"),
        ("SPA-LSE-CWK-60",  "CITY-WALK/RTL-B11",     "corporate",  90,  60,  55_000.0, "c4000000-e29b-41d4-a716-000000000012"),
        ("SPA-LSE-MDC-120", "MEDIA-CITY/OFC-2708",   "corporate", 150, 120,  72_000.0, "c5000000-e29b-41d4-a716-000000000013"),
    ]
    for spa_id, unit_ref, btype, dstart, term, monthly, cid in lease_specs:
        events.append({
            "spa_id": spa_id, "event_type": "spa.created",
            "event_timestamp": ago(dstart + 5),
            "data": _base_data(
                contract_id=cid,
                unit_ref=unit_ref,
                buyer_entity_type=btype,
                contract_date=dago(dstart + 5),
                transaction_price=0.0,
                construction_pct=100.0,
                lease_commencement=dago(dstart),
                lease_term_months=term,
                lease_payment_amt=monthly,
                vat_trn_number="300111222300009",
            ),
        })

    return events
