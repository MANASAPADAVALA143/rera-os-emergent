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

