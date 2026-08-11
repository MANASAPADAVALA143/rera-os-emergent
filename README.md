# Gnanova RERA OS

**Real-time RERA Finance & Compliance Operating System for Real Estate Developers**

> One OS for escrow, GST/TDS, QPR filings, and every rupee (or AED) that flows through your projects.
> Purpose-built for RERA-registered developers who need audit-grade compliance without the audit-time surprises.

Built by **Gnanova AI** for the **Emergent × Hub71 competition submission (Feb 2026)**.

---

## Live Demo

| | |
|---|---|
| **Live URL** | https://gnanova-rera-os.emergent.host |
| **Demo password** | `demo1234` (all roles) |
| **Try as CFO** | `cfo@rera-os.com` |
| **Try as Admin** | `admin@rera-os.com` |
| **Try as Compliance Officer** | `compliance@rera-os.com` |
| **Try as Accounts** | `accounts@rera-os.com` |
| **Try as Sales** | `sales@rera-os.com` |

The login page has one-click "Use →" buttons under the "Demo Accounts" panel — click any role to auto-fill and sign in.

---

## What it does

Fragmented Excel, delayed QPRs, and blind escrow withdrawals turn ₹100 Cr projects into ₹5 Cr penalties. Gnanova RERA OS closes the loop between collections, escrow, GST/TDS, and quarterly filings — in real time.

### Modules

- **CFO Dashboard** — real-time KPIs, escrow utilization, RERA compliance heat map, colour-coded risk alerts, Revenue Leakage detection.
- **Accounts** — collections, receipts, GST/TDS ledgers, escrow reconciliation.
- **Compliance** — QPR draft tracking, project setup with DIN/PAN validation, document checklists, risk-flag board, **Revenue Leakage tab** with CSV export.
- **Sales & Bookings** — unit inventory, booking lifecycle, buyer KYC.
- **ConstructionCFO** — 6-tab construction finance module (cost-to-complete, POC schedules, cash-flow forecasts) with 9 PDF exports.
- **IFRS 16 Leases** — Right-of-use asset, lease liability, and amortisation schedule per unit (currently a stub adapter — swaps to the real IFRS.ai engine when credentials are wired).
- **AI Assistant** — natural-language Q&A over the compliance state (powered by Claude / GPT / Gemini via the Emergent LLM key).

### Task 01 — Zoho CRM → MongoDB Webhook Bridge

Canonical 20-field event ingestion from Zoho CRM (Deals module) with:

- HMAC-SHA256 signature verification (`X-Zoho-Signature`)
- Idempotency key: `{spa_id}:{event_type}:{event_timestamp}` (unique index)
- Dead-letter queue for schema failures + admin-only replay
- Polling fallback endpoint (`POST /api/webhooks/zoho/poll`)
- Full field mapping documented in [`memory/task01_field_mapping.md`](memory/task01_field_mapping.md)

Reference: canonical schema in [`backend/routers/webhooks.py`](backend/routers/webhooks.py).

---

## Tech stack

| Layer | Tech |
|-------|------|
| Frontend | React 19 (CRA + craco), TailwindCSS, Shadcn UI, Recharts, Lucide icons |
| Backend | FastAPI, Motor (async MongoDB), Pydantic v2, PyJWT, ReportLab (PDF) |
| Database | MongoDB (managed by Emergent in production) |
| AI | Claude Sonnet / OpenAI / Gemini via `emergentintegrations` universal LLM key |
| Deployment | Emergent Kubernetes (managed) — supervisor-managed FastAPI + React |

---

## Local development

### Prerequisites
- Python 3.11+, Node 20+, MongoDB 6+, yarn

### Backend

```bash
cd backend
pip install -r requirements.txt
# Set env vars (see backend/.env.example if present, or copy from the .env in this repo)
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

### Frontend

```bash
cd frontend
yarn install
yarn start   # starts on port 3000, proxies /api to backend
```

### Required environment variables

**backend/.env**
```
MONGO_URL=mongodb://localhost:27017
DB_NAME=rera_os
CORS_ORIGINS=*
JWT_SECRET=<any-strong-secret>
EMERGENT_LLM_KEY=<from Emergent profile>
ZOHO_WEBHOOK_SECRET=<any-strong-secret>
```

**frontend/.env**
```
REACT_APP_BACKEND_URL=http://localhost:8001
```

### Seeded data

On first startup the backend seeds:
- 5 demo users (one per role)
- 4 residential projects (Mumbai / Bengaluru / Hyderabad / Ahmedabad)
- 13 UAE-market SPAs for the Task 01 event stream (5 with revenue leakage totalling AED 5.7M, 3 clean, 5 leases)

Seed is idempotent — safe on repeat startups. Marker: `source: "demo_seed_v2"`.

---

## Repository layout

```
/app
├── backend/
│   ├── server.py              # Main FastAPI app — auth, projects, QPR, PDF generation
│   ├── routers/
│   │   ├── webhooks.py        # Task 01 — Zoho CRM ingestion bridge
│   │   ├── leakage.py         # Revenue Leakage detection
│   │   ├── ifrs16.py          # IFRS 16 stub adapter
│   │   └── demo_seed.py       # 13-SPA UAE demo portfolio
│   ├── tests/                 # pytest regression suite (17/17 passing)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.js
│   │   ├── pages/             # LandingPage, LoginPage, Dashboard, Compliance, Accounts, Sales, ConstructionCFO, Ifrs16Leases, Settings
│   │   ├── components/        # RevenueLeakage, AIChatPanel, Shadcn UI primitives
│   │   ├── context/AuthContext.js
│   │   └── lib/api.js
│   └── package.json
├── memory/
│   ├── PRD.md                       # Product requirements & changelog
│   ├── task01_field_mapping.md      # 20 canonical fields ↔ Zoho Deals
│   └── test_credentials.md
└── test_reports/                    # Testing agent iteration reports (JSON)
```

---

## Testing

Backend regression suite:

```bash
cd backend
python -m pytest tests/ -q
# 17 passed
```

Coverage:
- Webhook: HMAC required, valid+duplicate, schema→DLQ, bad JSON→DLQ, role gating, poll admin-only
- Leakage: scan summary, expected flags, role restriction, invalid window, CSV export + headers
- IFRS 16: status mode, leases list, detail with schedule, 404
- Portfolio integrity: 5+3+5 SPA shape, AED 5.7M ± 100K, no test artefacts

---

## Known stubs (intentional — flagged in-UI)

| Integration | Status | How to go live |
|-------------|--------|----------------|
| **Zoho CRM webhook** | HMAC receiver live; polling stubbed | Set `ZOHO_WEBHOOK_SECRET` on Zoho side + wire real `GET /crm/v2/Deals?modified_since=...` polling |
| **IFRS.ai engine** | Adapter live with placeholder amortisation math (marked STUB in UI banner) | Set `IFRS_AI_BASE_URL` + `IFRS_AI_API_KEY` env vars; swap the one marked line in `backend/routers/ifrs16.py` |
| **PDF watermark** | "DEMO — NOT FOR FILING" watermark on every exported QPR / IFRS PDF | Set organisation-level `is_demo=false` (backlog item — trivial once first paying client signs) |

---

## Roadmap

- **P1** — IFRS 15 POB Automation Engine, UAE VAT Tax Invoice Engine, Unified IFRS Disclosure Engine
- **P2** — Configurable leakage window per project, e-signature on QPRs, email/push delivery for risk alerts, tenant `is_demo` flag to suppress watermark

Full backlog: [`memory/PRD.md`](memory/PRD.md).

---

## License

MIT — see [`LICENSE`](LICENSE).

---

## Contact

Built by **Gnanova AI** · `manusmile0587@gmail.com`

Product of research and product development. © Gnanova 2026. All rights reserved.
