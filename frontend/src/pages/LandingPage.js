import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck, FileText, PieChart, Users, Bot, LineChart,
  ArrowRight, Check, AlertTriangle, TrendingUp, Building2, Calculator
} from "lucide-react";

const NAV_LINKS = [
  { label: "Product", href: "#features" },
  { label: "How it works", href: "#how" },
  { label: "Who it's for", href: "#personas" },
  { label: "Pricing", href: "#pricing" },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F7F9FC] text-slate-900">
      {/* NAV */}
      <nav className="sticky top-0 z-50 bg-white/85 backdrop-blur-xl border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" data-testid="brand-logo" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-sm bg-slate-900 grid place-items-center">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <span className="font-heading font-bold tracking-tight text-lg">Gnanova RERA OS</span>
          </Link>
          <div className="hidden md:flex items-center gap-8">
            {NAV_LINKS.map(l => (
              <a key={l.href} href={l.href} data-testid={`nav-${l.label.toLowerCase().replace(/\s+/g,'-')}`} className="text-sm text-slate-600 hover:text-slate-900 transition-colors">{l.label}</a>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Link to="/login"><Button data-testid="nav-signin-btn" variant="ghost" className="text-slate-700 hover:text-slate-900">Sign in</Button></Link>
            <Link to="/login"><Button data-testid="nav-demo-btn" className="bg-blue-600 hover:bg-blue-700 text-white">Book a Demo</Button></Link>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="relative overflow-hidden hero-mesh border-b border-slate-200">
        {/* soft grid layer with radial fade */}
        <div className="absolute inset-0 grid-bg grid-fade pointer-events-none" />
        {/* accent glow behind headline */}
        <div className="accent-glow" style={{ top: "-120px", left: "-80px" }} />
        <div className="accent-glow" style={{ bottom: "-160px", right: "-120px", background: "radial-gradient(circle, rgba(15,23,42,0.10), rgba(15,23,42,0) 65%)" }} />

        <div className="relative max-w-7xl mx-auto px-6 lg:px-8 py-24 lg:py-32 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-slate-200 bg-white/70 backdrop-blur-sm text-xs font-medium text-slate-700 mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Built for RERA-registered real estate developers
            </div>
            <h1 className="font-heading font-black text-5xl lg:text-6xl leading-[1.05] tracking-tighter text-slate-900">
              Know your RERA compliance risk<br />
              <span className="text-slate-400">the day it happens</span> — not at audit time.
            </h1>
            <p className="mt-8 text-lg text-slate-600 leading-relaxed max-w-xl">
              Fragmented Excel, delayed QPRs, blind escrow withdrawals — the three pain points that
              turn ₹100 Cr projects into ₹5 Cr penalties. Gnanova RERA OS closes the loop between collections,
              escrow, GST/TDS and quarterly filings — <span className="text-slate-900 font-medium">in real time.</span>
            </p>
            <div className="mt-10 flex flex-col sm:flex-row gap-3">
              <Link to="/login">
                <Button data-testid="hero-cta-primary" size="lg" className="bg-blue-600 hover:bg-blue-700 text-white text-base px-8 py-6">
                  Start Free Trial <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
              <Link to="/login">
                <Button data-testid="hero-cta-secondary" size="lg" variant="outline" className="text-base px-8 py-6 border-slate-300 text-slate-700 hover:bg-slate-50">
                  Book a Demo
                </Button>
              </Link>
            </div>
            <div className="mt-10 flex items-center gap-8 text-sm text-slate-500">
              <span className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> RERA-aligned</span>
              <span className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> Bank-grade security</span>
              <span className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" /> India-first</span>
            </div>
          </div>

          {/* Right visual — mini dashboard preview */}
          <div className="lg:col-span-5">
            <div className="relative rounded-xl border border-slate-200 bg-white shadow-2xl shadow-slate-200/60 overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-slate-200"></div>
                </div>
                <div className="text-xs text-slate-400 font-mono">app.gnanova.ai/dashboard</div>
              </div>
              <div className="p-5 space-y-4">
                <div className="text-label">CFO Dashboard · Live</div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 border border-slate-200 rounded-md">
                    <div className="text-xs text-slate-500">Escrow balance</div>
                    <div className="mt-1 font-heading text-2xl font-bold text-slate-900">₹78.8 Cr</div>
                    <div className="mt-1 text-xs text-emerald-600 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> +12% MoM</div>
                  </div>
                  <div className="p-4 border border-slate-200 rounded-md">
                    <div className="text-xs text-slate-500">RERA utilization</div>
                    <div className="mt-1 font-heading text-2xl font-bold text-slate-900">58.3%</div>
                    <div className="mt-1 text-xs text-slate-500">Progress: 62%</div>
                  </div>
                </div>
                <div className="p-4 border border-red-200 bg-red-50/50 rounded-md">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-red-900">Escrow nearing withdrawal ceiling</div>
                      <div className="text-xs text-red-700 mt-1">Emerald Bay: utilization 79% vs progress 85%.</div>
                    </div>
                  </div>
                </div>
                <div className="p-4 border border-slate-200 rounded-md">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">QPR Q4-2025</span>
                    <span className="font-medium text-slate-900">3 drafts · 12 days left</span>
                  </div>
                  <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: "68%" }}></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROBLEM */}
      <section id="problem" className="relative section-tint-1">
        <div className="absolute inset-0 dot-bg opacity-50 pointer-events-none [mask-image:linear-gradient(180deg,transparent,#000_20%,#000_80%,transparent)]" />
        <div className="relative max-w-7xl mx-auto px-6 lg:px-8 py-24">
        <div className="max-w-2xl">
          <div className="text-label mb-4">The problem today</div>
          <h2 className="font-heading text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
            Three broken loops. One expensive audit.
          </h2>
        </div>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { t: "Fragmented data", d: "Collections in Tally. Escrow in a bank portal. QPR data in Excel. WhatsApp for approvals.", cost: "Blind spots" },
            { t: "Manual QPR chasing", d: "Compliance officer emails 4 departments every quarter. Filings slip past deadlines.", cost: "₹10K/day penalties" },
            { t: "Blind escrow withdrawals", d: "Approvals happen without live construction progress vs utilization checks.", cost: "RERA scrutiny" },
          ].map((p, i) => (
            <div key={i} className="p-8 border border-slate-200 bg-white group hover:border-slate-300 transition-colors">
              <div className="text-xs font-mono text-slate-400 mb-4">0{i+1}</div>
              <h3 className="font-heading font-bold text-xl text-slate-900">{p.t}</h3>
              <p className="mt-3 text-slate-600 leading-relaxed">{p.d}</p>
              <div className="mt-6 pt-6 border-t border-slate-200">
                <div className="text-xs text-slate-500">Cost</div>
                <div className="mt-1 text-red-600 font-medium">{p.cost}</div>
              </div>
            </div>
          ))}
        </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="relative border-y border-slate-200 section-tint-2">
        <div className="absolute inset-0 dot-bg opacity-40 pointer-events-none [mask-image:linear-gradient(180deg,transparent,#000_20%,#000_80%,transparent)]" />
        <div className="relative max-w-7xl mx-auto px-6 lg:px-8 py-24">
          <div className="max-w-2xl">
            <div className="text-label mb-4">How it works</div>
            <h2 className="font-heading text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
              From payment to filing — automated.
            </h2>
            <p className="mt-4 text-slate-600 text-lg">Every rupee that comes in triggers the full compliance chain.</p>
          </div>
          <div className="mt-16 grid grid-cols-1 md:grid-cols-4 gap-0 border-l-2 border-slate-200">
            {[
              { n: "01", t: "Payment comes in", d: "Booking, milestone or full payment logged by Accounts or Sales." },
              { n: "02", t: "Escrow check", d: "70% (or configured %) auto-split to RERA escrow. Live balance updated." },
              { n: "03", t: "GST / TDS calc", d: "5% GST + 1% TDS auto-applied per installment. Ledger updates instantly." },
              { n: "04", t: "QPR live update", d: "Collections, escrow, utilization roll into a draft QPR ready for filing." },
            ].map((s, i) => (
              <div key={i} className="pl-6 pr-4 py-8 border-l-2 -ml-[2px] border-blue-600 md:border-l-0 md:border-t-2 md:border-t-transparent md:pl-4 first:border-t-blue-600">
                <div className="text-xs font-mono text-blue-600 font-semibold">{s.n}</div>
                <h3 className="mt-3 font-heading font-bold text-lg text-slate-900">{s.t}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="max-w-7xl mx-auto px-6 lg:px-8 py-24">
        <div className="max-w-2xl">
          <div className="text-label mb-4">Product</div>
          <h2 className="font-heading text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
            Everything a real estate CFO actually needs.
          </h2>
        </div>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            { i: ShieldCheck, t: "Escrow Compliance", d: "Real-time escrow balance, withdrawal ceilings, RERA rule enforcement per project." },
            { i: Calculator, t: "GST / TDS Automation", d: "Per-installment auto-calc with ledger view and reconciliation-ready exports." },
            { i: FileText, t: "Live QPR Data", d: "Draft Quarterly Project Reports generated from live collections + escrow + progress." },
            { i: PieChart, t: "CFO Risk Dashboard", d: "One view of every project's collections vs escrow vs allowed withdrawal." },
            { i: Users, t: "Role-based Access", d: "Admin, CFO, Accounts, Compliance, Sales — each sees only what matters to them." },
            { i: Bot, t: "AI Compliance Copilot", d: "\"What's my escrow risk today?\" — ask, get answers grounded in your live data." },
          ].map((f, i) => (
            <div key={i} data-testid={`feature-card-${i}`} className="p-8 border border-slate-200 hover:border-slate-900 transition-colors group">
              <f.i className="w-6 h-6 text-blue-600" />
              <h3 className="mt-6 font-heading font-bold text-xl text-slate-900">{f.t}</h3>
              <p className="mt-3 text-slate-600 leading-relaxed text-sm">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* DASHBOARD PREVIEW */}
      <section className="relative border-y border-slate-200 dark-mesh text-white overflow-hidden">
        <div className="absolute inset-0 opacity-[0.08] pointer-events-none" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
        <div className="relative max-w-7xl mx-auto px-6 lg:px-8 py-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div>
              <div className="text-label text-slate-400 mb-4">The CFO dashboard</div>
              <h2 className="font-heading text-3xl lg:text-4xl font-black tracking-tight">
                One screen. Every project. Every risk.
              </h2>
              <p className="mt-6 text-slate-300 leading-relaxed">
                Escrow vs withdrawal charts. Construction progress vs utilization. QPR status.
                GST / TDS obligations. Every risk flag surfaced the moment it appears.
              </p>
              <ul className="mt-8 space-y-3">
                {["Per-project drilldown","Real-time risk scoring","Exportable audit trail","Multi-project consolidation"].map(x => (
                  <li key={x} className="flex items-center gap-3 text-slate-200"><Check className="w-4 h-4 text-blue-400" /> {x}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-700 bg-slate-800/50 p-6 shadow-2xl">
              <div className="text-label text-slate-400">Live view</div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  { l: "Collected", v: "₹238 Cr", c: "text-emerald-400" },
                  { l: "Escrow", v: "₹78.8 Cr", c: "text-blue-400" },
                  { l: "Utilization", v: "58.3%", c: "text-white" },
                ].map(k => (
                  <div key={k.l} className="p-4 bg-slate-900 border border-slate-700 rounded-md">
                    <div className="text-xs text-slate-400">{k.l}</div>
                    <div className={`mt-1 font-heading font-bold text-xl ${k.c}`}>{k.v}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-2">
                {[
                  { n: "Skyline Residences", p: 62, u: 55 },
                  { n: "Urban Heights", p: 38, u: 41 },
                  { n: "Emerald Bay", p: 85, u: 79 },
                ].map(pr => (
                  <div key={pr.n} className="p-3 bg-slate-900 border border-slate-700 rounded-md">
                    <div className="flex justify-between text-xs mb-2">
                      <span className="text-slate-300">{pr.n}</span>
                      <span className="text-slate-400">P {pr.p}% · U {pr.u}%</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 h-1.5">
                      <div className="bg-slate-700 rounded-full overflow-hidden"><div className="h-full bg-blue-500" style={{width:`${pr.p}%`}} /></div>
                      <div className="bg-slate-700 rounded-full overflow-hidden"><div className={`h-full ${pr.u > pr.p - 5 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{width:`${pr.u}%`}} /></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PERSONAS */}
      <section id="personas" className="max-w-7xl mx-auto px-6 lg:px-8 py-24">
        <div className="max-w-2xl">
          <div className="text-label mb-4">Who it's for</div>
          <h2 className="font-heading text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
            Built for the three sides of a RERA project.
          </h2>
        </div>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { i: Building2, t: "Developers", d: "Stop losing weekends to Excel reconciliation. Every project runs itself." },
            { i: LineChart, t: "CFOs", d: "Board-ready visibility across projects, cash flow, and compliance risk — live." },
            { i: FileText, t: "CA Firms", d: "Audit-ready books. Filed QPRs. Zero last-minute chasing across departments." },
          ].map((p, i) => (
            <div key={i} className="p-8 border border-slate-200 hover:bg-slate-50 transition-colors">
              <p.i className="w-8 h-8 text-slate-900" strokeWidth={1.5} />
              <h3 className="mt-6 font-heading font-bold text-2xl text-slate-900">{p.t}</h3>
              <p className="mt-3 text-slate-600 leading-relaxed">{p.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TRUST */}
      <section className="border-y border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-16 text-center">
          <div className="text-label text-slate-500 mb-6">Trusted, secure, RERA-aligned</div>
          <div className="flex items-center justify-center gap-12 flex-wrap text-slate-400">
            {["RERA-aligned","AES-256 encryption","Role-based access","Audit trail","India-hosted"].map(t => (
              <div key={t} className="text-sm font-medium">{t}</div>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="relative section-tint-pricing">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-24">
        <div className="text-center max-w-2xl mx-auto">
          <div className="text-label mb-4">Pricing</div>
          <h2 className="font-heading text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
            Transparent pricing. No per-seat trickery.
          </h2>
        </div>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { n: "Starter", p: "₹49,000", per: "/mo", d: "Up to 3 projects", f: ["CFO Dashboard","Accounts + GST/TDS","QPR Draft Generation","Email support"] },
            { n: "Growth", p: "₹1,20,000", per: "/mo", d: "Up to 15 projects", f: ["Everything in Starter","Compliance Copilot AI","Multi-user roles","Priority support"], featured: true },
            { n: "Enterprise", p: "Custom", per: "", d: "Unlimited projects", f: ["Everything in Growth","Dedicated CA co-pilot","SLA + on-site setup","API access"] },
          ].map((t, i) => (
            <div key={i} className={`p-8 border ${t.featured ? "border-blue-600 relative" : "border-slate-200"}`}>
              {t.featured && <div className="absolute -top-3 left-8 bg-blue-600 text-white text-xs px-3 py-1 rounded-full font-medium">Most popular</div>}
              <div className="font-heading text-2xl font-bold">{t.n}</div>
              <div className="text-sm text-slate-500 mt-1">{t.d}</div>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="font-heading font-black text-4xl text-slate-900">{t.p}</span>
                <span className="text-slate-500">{t.per}</span>
              </div>
              <ul className="mt-6 space-y-3">
                {t.f.map(x => (<li key={x} className="flex items-center gap-2 text-sm text-slate-700"><Check className="w-4 h-4 text-emerald-600" /> {x}</li>))}
              </ul>
              <Link to="/login" className="block mt-8">
                <Button data-testid={`pricing-cta-${t.n.toLowerCase()}`} className={`w-full ${t.featured ? "bg-blue-600 hover:bg-blue-700 text-white" : "bg-slate-900 hover:bg-slate-800 text-white"}`}>
                  Request Access
                </Button>
              </Link>
            </div>
          ))}
        </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative dark-mesh text-white overflow-hidden">
        <div className="absolute inset-0 opacity-[0.06] pointer-events-none" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
        <div className="relative max-w-4xl mx-auto px-6 lg:px-8 py-24 text-center">
          <h2 className="font-heading text-3xl lg:text-5xl font-black tracking-tighter">
            Stop chasing QPRs. Start seeing risk.
          </h2>
          <p className="mt-6 text-slate-300 text-lg max-w-2xl mx-auto">
            15-minute onboarding. Import your projects, connect your escrow, and see live compliance from day one.
          </p>
          <div className="mt-10 flex justify-center gap-3">
            <Link to="/login"><Button data-testid="footer-cta-primary" size="lg" className="bg-blue-600 hover:bg-blue-700 text-white text-base px-8 py-6">Start Free Trial <ArrowRight className="w-4 h-4 ml-2" /></Button></Link>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-12 grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="col-span-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-sm bg-slate-900 grid place-items-center">
                <ShieldCheck className="w-4 h-4 text-white" />
              </div>
              <span className="font-heading font-bold tracking-tight">Gnanova RERA OS</span>
            </div>
            <p className="mt-4 text-sm text-slate-500 max-w-sm">The finance-grade compliance OS for Indian real estate developers, CFOs, and CA firms. A product of Gnanova AI.</p>
          </div>
          <div>
            <div className="text-label mb-3">Product</div>
            <ul className="space-y-2 text-sm text-slate-600">
              <li><a href="#features" className="hover:text-slate-900">Features</a></li>
              <li><a href="#pricing" className="hover:text-slate-900">Pricing</a></li>
              <li><a href="#how" className="hover:text-slate-900">How it works</a></li>
            </ul>
          </div>
          <div>
            <div className="text-label mb-3">Company</div>
            <ul className="space-y-2 text-sm text-slate-600">
              <li><Link to="/login" className="hover:text-slate-900">Book a Demo</Link></li>
              <li><Link to="/login" className="hover:text-slate-900">Start Free Trial</Link></li>
              <li className="text-slate-500">Mumbai · Bengaluru</li>
              <li><a href="mailto:manusmile0587@gmail.com" className="hover:text-slate-900">manusmile0587@gmail.com</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Gnanova AI · Gnanova RERA OS · Built for Indian real estate compliance
        </div>
      </footer>
    </div>
  );
}
