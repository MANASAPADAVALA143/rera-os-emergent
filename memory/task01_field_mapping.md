# Task 01 — Field Mapping: Canonical Schema → Zoho CRM (Deals)

**Source**: `Gnanova_RERA_OS_Architecture.docx` — Section 4 "CRM-to-Finance Data Handshake"
**Target Zoho Module**: `Deals` (with linked `Contacts`, `Accounts`)
**Storage Adaptation**: MongoDB (per user directive — Option B, replaces Supabase in original architecture)
**Idempotency Key**: `{spa_id}:{event_type}:{event_timestamp_iso}`

---

## Legend

| Gap Flag | Meaning |
|----------|---------|
| ✅ NATIVE | Zoho Deals/Contacts/Accounts stock field — direct one-to-one mapping |
| 🟡 PARTIAL | A close stock field exists but semantics differ — needs transformation or supplemental custom field |
| 🔴 CUSTOM | No stock field — a Zoho custom field must be created in Deals/Contacts/Accounts |
| ⚫ NON-CRM | Field is generated outside Zoho (site progress module, finance layer, reporting config) — Zoho only holds a reference or is not the source |

---

## 20 Canonical Fields Mapping

| # | Canonical Field | Source Layer (per Section 4) | Zoho Deals Field (or linked module) | Data Type | IFRS / VAT Trigger | Gap Flag | Notes |
|---|-----------------|------------------------------|-------------------------------------|-----------|--------------------|----------|-------|
| 1 | `contract_id` | SPA / Booking Module | `Deals.id` (Zoho system record ID) — mirrored to custom `Contract_ID` (UUID) for cross-system stable key | UUID / String | POB identification — IFRS 15.22 | 🟡 PARTIAL | Zoho record ID works, but we mint a canonical UUID `contract_id` and store back on `Deals.Contract_ID` for portability. |
| 2 | `unit_ref` | Property Inventory | Custom Deals field `Unit_Ref` (lookup → custom `Units` module if enabled, else text) | String | Underlying asset mapping (IFRS 16) | 🔴 CUSTOM | Zoho has no property inventory module OOTB. Recommend a custom `Units` module or standardised text like `TWR-A / UNIT-1204`. |
| 3 | `buyer_entity_type` | Lead / KYC Module | Custom `Contacts.Buyer_Entity_Type` — Enum: `individual / corporate / vat_exempt` | Enum | VAT registrant vs. consumer check | 🔴 CUSTOM | Add picklist on Contact. Optionally derive automatically from `Contacts.Account_Name` presence + `TRN` presence. |
| 4 | `contract_date` | SPA Module | Custom Deals field `SPA_Contract_Date` (Date) — distinct from `Closing_Date` (pipeline stage close) | ISO 8601 Date | Contract inception for POB timeline | 🟡 PARTIAL | `Closing_Date` is Zoho's default — but represents pipeline close, not legal SPA signature. Use dedicated `SPA_Contract_Date`. |
| 5 | `transaction_price` | SPA / Booking | `Deals.Amount` (stock currency field) | Decimal (AED) | Total consideration allocation | ✅ NATIVE | Currency must be AED-locked at organisation level. |
| 6 | `payment_schedule` | Booking / Finance | Custom subform `Payment_Schedule` on Deals — array of `{due_date, amount, milestone_ref}` | JSON Array | Variable consideration & financing | 🔴 CUSTOM | Zoho subforms serialise to JSON on API — one row per installment. |
| 7 | `construction_pct` | Site Progress Module | Custom Deals field `Construction_Pct` (Decimal 0-100) — **populated by webhook from site tool, not manually in Zoho** | Decimal (%) | POC method — % completion trigger | ⚫ NON-CRM | Zoho is a mirror only. Source of truth is the site tool (Procore/custom) that fires the webhook. |
| 8 | `milestone_event` | Site Progress Module | Custom Deals field `Milestone_Event` (picklist: `foundation, structure, mep, finishing, handover_ready`) + timestamp | Enum + Date | Event-based POB fulfilment | ⚫ NON-CRM | Same as above — mirrored from site tool. |
| 9 | `handover_date` | Handover / Delivery | Custom Deals field `Handover_Date` (Date) | ISO 8601 Date | Point-in-time revenue recognition | 🔴 CUSTOM | Set when Handover stage reached in Zoho pipeline; final POB trigger. |
| 10 | `lease_commencement` | Lease / Rental Module | Custom Deals field `Lease_Commencement` (Date) — only populated when `Product = Lease/Rental` | ISO 8601 Date | Right-of-use asset start date | 🔴 CUSTOM | If Zoho org uses `Deal_Type`, add a picklist value `Lease`. |
| 11 | `lease_term_months` | Lease / Rental Module | Custom Deals field `Lease_Term_Months` (Integer) | Integer | Lease liability amortisation | 🔴 CUSTOM | — |
| 12 | `lease_payment_amt` | Lease / Rental Module | Custom Deals field `Lease_Payment_Amt` (Currency AED) — monthly lease rent | Decimal (AED) | PV of lease payments | 🔴 CUSTOM | For sale deals, leave null. |
| 13 | `vat_trn_number` | Developer / Company Profile | `Accounts.VAT_TRN` (custom field on Account/Developer entity) | String (15-digit TRN) | Tax Invoice obligation (5% VAT) | 🔴 CUSTOM | Store on the *developer's* Zoho Account, not the buyer's. Validate `^\d{15}$`. |
| 14 | `supply_date` | SPA / Delivery Module | Custom Deals field `Supply_Date` (Date) | ISO 8601 Date | Tax point for VAT return (Box 1) | 🔴 CUSTOM | Often same as `Handover_Date` but not guaranteed — separate field. |
| 15 | `exempt_flag` | Property Type Config | Custom Deals field `VAT_Exempt` (Boolean) — auto-derived from Unit_Ref → Property Type (residential = exempt, commercial = 5%) | Boolean | Residential exempt vs. commercial 5% | 🔴 CUSTOM | Automation rule in Zoho can set this from Unit's Property_Type. |
| 16 | `installment_receipt` | Finance / Collections | Custom subform `Installment_Receipts` on Deals — one row per receipt with `{receipt_date, amount, vat_amount}` | Decimal (AED) | VAT on each installment (advance) | 🔴 CUSTOM | Payment/receipts are typically in Zoho Books — if Books is integrated, prefer sourcing from Books via linked module. |
| 17 | `broker_commission` | CRM / Agent Module | Custom Deals field `Broker_Commission` (Currency) OR Zoho Partners commission if enabled | Decimal (AED) | Incremental cost of obtaining contract (IFRS 15.91) | 🟡 PARTIAL | Zoho has a "Partners" module — commission can be attributed there. Simpler: custom currency field on Deal. |
| 18 | `cost_to_complete` | Construction Estimator | Custom Deals field `Cost_To_Complete` (Currency) — synced from cost estimator, not entered manually | Decimal (AED) | POC cost input / margin validation | ⚫ NON-CRM | Zoho mirrors; source is the construction estimator. |
| 19 | `penalty_clause` | SPA Module | Custom Deals field `Penalty_Clause` — JSON `{type: percent\|fixed, value: decimal, trigger: string}` | Decimal / % | Variable consideration — constraint (IFRS 15.56) | 🔴 CUSTOM | Store as short JSON string for flexibility, or use two fields `Penalty_Type` + `Penalty_Value`. |
| 20 | `disclosure_period` | Reporting Config | ⚫ Not stored in Zoho — set by RERA OS reporting engine at IFRS Note generation time (`FY / HY / Q`) | Enum (FY/HY/Q) | Comparative period for Note disclosure | ⚫ NON-CRM | Purely a reporting-layer concern. |

---

## Summary — Zoho Setup Effort

| Gap Flag | Count | Fields |
|----------|-------|--------|
| ✅ NATIVE | 1 | transaction_price |
| 🟡 PARTIAL | 3 | contract_id, contract_date, broker_commission |
| 🔴 CUSTOM (must create) | 12 | unit_ref, buyer_entity_type, contract_date (SPA), payment_schedule, handover_date, lease_commencement, lease_term_months, lease_payment_amt, vat_trn_number, supply_date, exempt_flag, installment_receipt, penalty_clause |
| ⚫ NON-CRM (mirrored/reporting) | 4 | construction_pct, milestone_event, cost_to_complete, disclosure_period |

**Total new Zoho custom fields required**: ~12 on Deals, 1 on Contacts (`Buyer_Entity_Type`), 1 on Accounts (`VAT_TRN`), plus 2 subforms (`Payment_Schedule`, `Installment_Receipts`).

---

## Canonical MongoDB Storage (Option B)

Collection: `events`

```json
{
  "_id": ObjectId(...),
  "idempotency_key": "SPA-2026-001:construction.progress:2026-02-04T10:00:00Z",
  "spa_id": "SPA-2026-001",
  "event_type": "spa.created | construction.progress | milestone.event | handover.completed | payment.received",
  "event_timestamp": "2026-02-04T10:00:00Z",
  "received_at": "2026-02-04T10:00:03Z",
  "source": "zoho_webhook | zoho_polling",
  "data": {
    "contract_id": "...",
    "unit_ref": "...",
    "buyer_entity_type": "individual",
    "contract_date": "...",
    "transaction_price": 2500000.00,
    "payment_schedule": [...],
    "construction_pct": 45.5,
    "milestone_event": "structure",
    "handover_date": null,
    "lease_commencement": null,
    "lease_term_months": null,
    "lease_payment_amt": null,
    "vat_trn_number": "100123456700003",
    "supply_date": null,
    "exempt_flag": false,
    "installment_receipt": null,
    "broker_commission": 50000.00,
    "cost_to_complete": 1200000.00,
    "penalty_clause": {"type": "percent", "value": 2.0},
    "disclosure_period": null
  },
  "zoho_raw": { ... verbatim payload for audit ... }
}
```

**Indexes**:
- `idempotency_key` — UNIQUE (prevents replay)
- `spa_id` — for fast SPA lookup
- `event_timestamp` — for time-window queries
- `received_at` — for polling watermark

Collection: `dead_letter_queue` — same shape but with `error` field and no unique constraint.

---

## Event Types (from Section 3, 9-step flow)

| Event Type | Trigger in Zoho | IFRS/VAT Downstream |
|------------|-----------------|---------------------|
| `spa.created` | Deal moves to `SPA_Signed` stage | IFRS 15 contract object created |
| `construction.progress` | `Construction_Pct` field update (from site tool) | IFRS 15 POC journal fired |
| `milestone.event` | `Milestone_Event` field change | Event-based POB fulfilment |
| `handover.completed` | Deal reaches `Handover` stage + `Handover_Date` set | Point-in-time revenue + final VAT invoice |
| `payment.received` | `Installment_Receipts` subform row added | VAT on installment (Box 1) |

---

## Security & Ingestion Contract

- **Auth**: HMAC-SHA256 signature — `X-Zoho-Signature: sha256=<hex>` — computed over raw request body using shared secret `ZOHO_WEBHOOK_SECRET`.
- **Idempotency**: Duplicate `idempotency_key` returns `200 OK` with `{"status": "duplicate"}` — no re-processing.
- **Validation Failure**: Any schema failure (missing required field, wrong type) → `202 Accepted` + write to `dead_letter_queue` with error detail. Never a hard 4xx that Zoho would retry blindly.
- **Polling Fallback**: `POST /api/webhooks/zoho/poll` (admin/scheduler) — pulls Deals modified since watermark, emits same canonical events.

---

_Generated 2026-02-04 from Section 4 of the Architecture Document (MAD-v1). Locked as the single source of truth for Task 01 — Construction Progress API Bridge._
