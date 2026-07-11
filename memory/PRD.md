# RERA Finance & Compliance OS — PRD

## Original Problem Statement
Build a professional, business-grade "Real Estate RERA Finance & Compliance OS" — a marketing landing page + a working authenticated web app for Indian real estate developers, CFOs, and CA firms. Solve three pain points: (1) fragmented Excel/Tally/WhatsApp, (2) manual QPR chasing, (3) blind escrow withdrawals. Provide CFO dashboard, Accounts (GST/TDS auto-calc), Compliance (RERA project setup, QPR draft), Sales (bookings, payment schedule), Settings, and an AI compliance copilot.

## Stack
- Backend: FastAPI + Motor (async MongoDB) + JWT auth + emergentintegrations for Claude Sonnet 4.5 streaming
- Frontend: React 19 + Tailwind + Shadcn UI + Recharts + lucide-react + framer-motion
- DB: MongoDB (Emergent-managed)
- LLM: Anthropic Claude Sonnet 4.5 (claude-sonnet-4-5-20250929) via Emergent Universal LLM key

## User Personas & Roles
- Admin — full access + reseed
- CFO — dashboard, all-modules read
- Accounts — payments, GST/TDS ledger
- Compliance — QPR generation, checklist, risk flags
- Sales — bookings, payment schedules

## What's Implemented (2026-02-04)
### Backend (`/app/backend/server.py`)
- JWT auth with bcrypt password hashing; 5 seeded demo users (all password `demo1234`)
- Endpoints:
  - `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/demo-users`
  - `GET /api/projects`, `GET /api/projects/{id}`
  - `GET/POST /api/bookings` (auto-generates 4-step payment schedule)
  - `GET/POST /api/payments` (auto GST 5% + TDS 1% + 70% escrow split; updates project totals)
  - `GET /api/escrow/transactions`
  - `GET /api/qpr`, `POST /api/qpr/generate/{project_id}`
  - `GET /api/risk-flags`
  - `GET /api/dashboard/cfo` (aggregated KPIs + chart data)
  - `POST /api/ai/chat` (SSE streaming Claude Sonnet 4.5 grounded in live data)
  - `POST /api/admin/reseed`
- Auto-seed on startup: 3 projects, 12 bookings, 36 payments, escrow txns, 3 QPRs, 5 risk flags

### Frontend
- Public landing: hero, problem, how-it-works, features grid, dark dashboard preview, personas, trust, pricing, footer
- Auth: LoginPage with demo user quick-select
- App shell: dark navy sidebar (Dashboard/Accounts/Compliance/Sales/Settings, role-filtered), crystal-glass topbar, mobile sheet nav
- CFO Dashboard: 4 KPI cards, escrow-vs-withdrawal BarChart, progress-vs-utilization LineChart, project rows, risk flag panel
- Accounts: totals strip, tabbed ledger (Payment/GST/TDS), new-payment dialog with live GST/TDS preview
- Compliance: QPR tab, Project Setup tab, Document Checklist tab, Risk Flags tab
- Sales: bookings table + Sheet drawer with payment schedule; new booking dialog
- Settings: projects list, users list, tax rules, re-seed button
- AI Chat Panel (Sheet): Ask Copilot toggle from topbar, streaming SSE messages, suggested prompts

## Test Results (iteration_1.json)
- Backend: 100% (14/14 checks)
- Frontend: 100% (5/5 flows)
- AI streaming verified with delta+done events

## Prioritized Backlog
### P1 (next iterations)
- CSV/PDF export for ledger + QPR draft download
- Filters/sort on tables + pagination
- Recharts drilldown on click (project-level charts)
- Push-style browser notifications for risk flags
- Voice input for AI chat (mic → whisper → chat)

### P2
- Multi-tenancy (developer org accounts)
- Actual RERA state-wise rule library
- E-sign integration for compliance officer sign-off on QPR
- Stripe/Razorpay for subscription billing
- Import from Tally/Excel

## Test Credentials
See `/app/memory/test_credentials.md`

## Changelog

### 2026-02-04 — Expanded demo portfolio (v2) for the Task-01 event stream
- Extracted the seed data into `/app/backend/routers/demo_seed.py` (~450 lines) — cleanly separated from `server.py`.
- Slimmed `seed_webhook_events()` in `server.py` down to a ~30-line orchestrator that:
  1. On every startup, deletes pytest artefact SPAs (`SPA-TEST-*`, `SPA-2026-*`, `SPA-PYTEST-*`) — they should never live in demo data.
  2. Skips if `source: "demo_seed_v2"` already present (idempotent).
  3. Otherwise wipes any legacy `demo_seed` v1 docs and inserts the v2 portfolio.
- **v2 portfolio** (13 UAE-market SPAs, all `source: "demo_seed_v2"`):
  - **5 leakage SPAs** (spread from 15d → 91d overdue, AED 5.7M total at risk, 9 flagged milestones): Marina Heights Residences, Downtown Views Tower, Palm Retail Plaza, Business Bay Tower, JBR Coastal Suites.
  - **3 clean SPAs** (all milestones paid): Al Reem Gardens, Sky Residences DIFC, Creek Harbour Views.
  - **5 lease SPAs** (IFRS 16 view — 12/24/36/60/120-month terms across retail/office/warehouse): Palm Retail 12m, Business Bay Office 24m, JAFZA Warehouse 36m, City Walk Retail 60m, Media City Office 120m.
- Regression: `test_demo_portfolio_v2_shape` added — asserts exact 5-SPA leakage set, ~AED 5.7M at risk, 13 scanned SPAs, 5 lease deals with terms [12,24,36,60,120], and zero pytest artefacts. Full suite 17/17 passing.
- Pytest SPA prefix renamed `SPA-TEST-` → `SPA-PYTEST-` so test artefacts are distinguishable from the legacy artefact pattern (and swept by the same startup cleanup).

### 2026-02-04 — CSV Export on Revenue Leakage tab
- Backend: `GET /api/leakage/scan.csv?window_days=14&spa_id=?` — returns text/csv with `Content-Disposition: attachment`, metadata rows (`# scanned_at`, window, count, at-risk total, scanned SPAs), followed by the flagged rows.
- Frontend: "Export CSV" button (`data-testid="leakage-export-csv"`) at the top of the Compliance → Revenue Leakage tab. Disabled when `flagged_count = 0`. Fetches with bearer token, uses server-provided filename.
- Regression: `test_leakage_csv_export` + `test_leakage_csv_role_restriction` added — 16/16 pytest passing.

### 2026-02-04 — Revenue Leakage View + IFRS 16 Stub Adapter (Steps 1 & 2 of Fork Job)
- **Step 1: Revenue Leakage** — new backend router `/app/backend/routers/leakage.py` with `GET /api/leakage/scan?window_days=14&spa_id=?`. Detects `payment_schedule[].milestone_ref` rows where the milestone has been triggered (via `construction.progress` or `milestone.event` events) but no matching billing signal (`payment.received` event OR matching `installment_receipt` row) exists within the configured window. Returns summary (flagged_count, total_at_risk in AED, oldest_days_overdue, window_days, scanned_spas) + flagged list. Role-gated to admin/cfo/compliance/accounts. Frontend: `LeakageCard` on CFO Dashboard + full `LeakageTable` as new "Revenue Leakage" tab in Compliance.
- **Step 2: IFRS 16 Lease Adapter (STUB)** — new backend router `/app/backend/routers/ifrs16.py` with `GET /api/ifrs16/status | /leases | /leases/{spa_id}`. Reads lease fields from Task 01 event stream (`lease_commencement`, `lease_term_months`, `lease_payment_amt`), returns amortisation schedule using effective-interest + straight-line ROU depreciation at 6.5% IBR — clearly labeled `source: stub` with UI banner. Ready for single-line swap to real IFRS.ai API call once `IFRS_AI_BASE_URL` + `IFRS_AI_API_KEY` env vars are set. New sidebar item "IFRS 16 Leases" at `/app/ifrs16`.
- Demo seed events added in `server.py::seed_webhook_events()`: SPA-DEMO-001 (2 leakage cases), SPA-DEMO-002 (clean), SPA-LEASE-001 & 002 (lease deals). Marker `source: demo_seed` for idempotency.
- Regression: `/app/backend/tests/test_leakage_ifrs16.py` — 8/8 passing. Combined suite 14/14. Testing agent iteration_5 confirms end-to-end (backend + frontend) working, no regressions.

### 2026-02-04 — Task 01: Construction Progress API Bridge (Zoho → MongoDB)
- Extracted 20 canonical fields from Section 4 of `Gnanova_RERA_OS_Architecture.docx` and produced authoritative field mapping at `/app/memory/task01_field_mapping.md` (Canonical → Zoho Deals field → Gap flag).
- Added `/app/backend/routers/webhooks.py` (modular router pattern — first step of server.py refactor).
- New endpoints (all prefixed `/api`):
  - `POST /webhooks/zoho` — HMAC-SHA256 verified receiver (`X-Zoho-Signature`), Pydantic canonical-schema validation, idempotency key `{spa_id}:{event_type}:{event_timestamp}` (unique index on `events`).
  - `GET /webhooks/events` — admin/cfo/compliance list, filterable by `spa_id`/`event_type`.
  - `GET /webhooks/dead-letter` — DLQ inspection for invalid payloads (schema failure, invalid JSON, insert error).
  - `POST /webhooks/dead-letter/{id}/replay` — admin-only reprocess after upstream fix.
  - `POST /webhooks/zoho/poll` — polling fallback watermark (stubbed until real Zoho API creds provided).
  - `GET /webhooks/zoho/status` — counts & HMAC-configured flag.
- New env var: `ZOHO_WEBHOOK_SECRET` in `/app/backend/.env`.
- New MongoDB collections: `events`, `dead_letter_queue`, `webhook_watermark`.
- Regression suite at `/app/backend/tests/test_webhooks.py` — 6/6 passing (HMAC required, valid+duplicate, schema→DLQ, invalid JSON→DLQ, role restrictions, poll admin-only).

