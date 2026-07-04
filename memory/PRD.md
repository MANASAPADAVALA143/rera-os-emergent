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
