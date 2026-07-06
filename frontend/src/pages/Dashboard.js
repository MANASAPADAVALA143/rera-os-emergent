import { useEffect, useState } from "react";
import { api, formatINR } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { AlertTriangle, TrendingUp, Wallet, Building2, FileWarning, PieChart as PieIcon, BellRing } from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, LineChart, Line, CartesianGrid, Legend,
} from "recharts";
import { LeakageCard } from "@/components/RevenueLeakage";

const SEV_COLORS = {
  high: "bg-red-50 border-red-200 text-red-700",
  medium: "bg-amber-50 border-amber-200 text-amber-700",
  low: "bg-slate-50 border-slate-200 text-slate-700",
};

export default function Dashboard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get("/dashboard/cfo").then(r => setData(r.data));
  }, []);

  if (!data) return <div className="text-slate-500">Loading dashboard…</div>;

  const { kpis, projects, recent_flags, chart_escrow_vs_withdrawal, chart_progress_vs_utilization, alerts = [] } = data;

  const KPIS = [
    { label: "Total Escrow Balance", value: formatINR(kpis.total_escrow_balance), icon: Wallet, tone: "text-blue-600" },
    { label: "Total Collected", value: formatINR(kpis.total_collected), icon: TrendingUp, tone: "text-emerald-600" },
    { label: "GST Liability", value: formatINR(kpis.total_gst_liability), icon: PieIcon, tone: "text-slate-900" },
    { label: "Open Risk Flags", value: kpis.open_risk_flags, icon: FileWarning, tone: "text-red-600" },
  ];

  return (
    <div className="space-y-8 fade-up">
      <div>
        <div className="text-label text-slate-500">CFO Dashboard</div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">
          Compliance at a glance
        </h1>
        <p className="text-slate-500 mt-1">Live view across {kpis.active_projects} active projects.</p>
      </div>

      {/* Real-time alert banner — color-coded by severity */}
      {alerts.length > 0 && (() => {
        const highCount = alerts.filter(a => a.severity === "high").length;
        const mediumCount = alerts.filter(a => a.severity === "medium").length;
        const hasHigh = highCount > 0;
        return (
          <div data-testid="alerts-banner" className={`border rounded-sm overflow-hidden ${hasHigh ? "border-red-200" : "border-amber-200"}`}>
            <div className={`flex items-center gap-2 px-5 py-2.5 border-b ${hasHigh ? "bg-red-100/60 border-red-200" : "bg-amber-100/60 border-amber-200"}`}>
              <BellRing className={`w-4 h-4 ${hasHigh ? "text-red-700" : "text-amber-700"}`} />
              <span className={`text-xs font-semibold uppercase tracking-wider ${hasHigh ? "text-red-800" : "text-amber-800"}`}>
                {alerts.length} active alert{alerts.length !== 1 ? "s" : ""}
                {hasHigh && ` · ${highCount} critical`}
                {mediumCount > 0 && hasHigh && ` · ${mediumCount} approaching`}
                {!hasHigh && ` · approaching threshold`}
              </span>
            </div>
            <ul className="divide-y divide-slate-100 bg-white">
              {alerts.map((a, i) => {
                const isHigh = a.severity === "high";
                const bg = isHigh ? "bg-gradient-to-r from-red-50/70 to-white" : "bg-gradient-to-r from-amber-50/70 to-white";
                const iconColor = isHigh ? "text-red-600" : "text-amber-600";
                const badge = isHigh
                  ? "bg-red-100 text-red-800 border-red-200"
                  : "bg-amber-100 text-amber-800 border-amber-200";
                const label = isHigh ? "CRITICAL" : "APPROACHING";
                return (
                  <li key={i} data-testid={`alert-${a.type}-${a.project_id}`} className={`flex items-start gap-3 px-5 py-3 ${bg}`}>
                    <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-sm border font-semibold tracking-wider ${badge}`}>{label}</span>
                        <div className="text-sm font-semibold text-slate-900">{a.title}</div>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">{a.detail}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })()}

      {/* KPI grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPIS.map((k, i) => (
          <div key={i} data-testid={`kpi-${k.label.toLowerCase().replace(/\s+/g,'-')}`} className="p-6 bg-white border border-slate-200 rounded-sm hover:shadow-lg hover:-translate-y-0.5 transition-all">
            <div className="flex items-center justify-between">
              <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">{k.label}</div>
              <k.icon className={`w-4 h-4 ${k.tone}`} />
            </div>
            <div className="mt-3 font-heading text-3xl font-bold text-slate-900">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 bg-white border border-slate-200 rounded-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-label text-slate-500">Chart</div>
              <h3 className="font-heading text-lg font-bold text-slate-900 mt-1">Escrow vs Withdrawal</h3>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chart_escrow_vs_withdrawal}>
              <CartesianGrid stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => `${(v/1e7).toFixed(0)}Cr`} />
              <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ borderRadius: 4, border: "1px solid #e2e8f0", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="escrow" fill="#2563EB" name="Escrow Balance" radius={[2,2,0,0]} />
              <Bar dataKey="withdrawn" fill="#94A3B8" name="Withdrawn" radius={[2,2,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-label text-slate-500">Chart</div>
              <h3 className="font-heading text-lg font-bold text-slate-900 mt-1">Construction Progress vs Utilization</h3>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chart_progress_vs_utilization}>
              <CartesianGrid stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748b" }} unit="%" />
              <Tooltip contentStyle={{ borderRadius: 4, border: "1px solid #e2e8f0", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="progress" stroke="#2563EB" strokeWidth={2} name="Construction %" dot={{ r: 4 }} />
              <Line type="monotone" dataKey="utilization" stroke="#F59E0B" strokeWidth={2} name="Utilization %" dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Revenue Leakage + Risk Flags row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <LeakageCard windowDays={14} />
        </div>
        <div className="lg:col-span-2 p-6 bg-white border border-slate-200 rounded-sm">
          <h3 className="font-heading text-lg font-bold text-slate-900">Projects</h3>
          <div className="mt-4 space-y-3">
            {projects.map(p => (
              <div key={p.id} data-testid={`project-row-${p.id}`} className="p-4 border border-slate-200 rounded-sm hover:border-slate-400 transition-colors">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      <div className="font-heading font-bold text-slate-900">{p.name}</div>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 font-mono">{p.rera_number} · {p.location}</div>
                  </div>
                  <Badge className="bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100">{p.total_units} units</Badge>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">Collected</div>
                    <div className="font-heading font-bold text-sm text-slate-900 mt-0.5">{formatINR(p.total_collected)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Escrow</div>
                    <div className="font-heading font-bold text-sm text-blue-600 mt-0.5">{formatINR(p.escrow_balance)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Progress</div>
                    <div className="mt-1"><Progress value={p.construction_progress} className="h-1.5" /></div>
                    <div className="text-xs text-slate-500 mt-0.5">{p.construction_progress}%</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Utilization</div>
                    <div className="mt-1"><Progress value={p.utilization_percentage} className="h-1.5" /></div>
                    <div className="text-xs text-slate-500 mt-0.5">{p.utilization_percentage}%</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3 p-6 bg-white border border-slate-200 rounded-sm">
          <h3 className="font-heading text-lg font-bold text-slate-900">Risk Flags</h3>
          <div className="mt-4 space-y-3">
            {recent_flags.map(f => (
              <div key={f.id} data-testid={`risk-flag-${f.id}`} className={`p-4 border rounded-sm ${SEV_COLORS[f.severity]}`}>
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="font-semibold text-sm">{f.title}</div>
                    </div>
                    <div className="mt-1 text-xs opacity-80">{f.description}</div>
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      <Badge variant="outline" className="uppercase text-[10px] tracking-wider">{f.severity}</Badge>
                      <span className="text-slate-500 uppercase text-[10px] tracking-wider">{f.category}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {recent_flags.length === 0 && <div className="text-sm text-slate-500">No open risk flags. Nice work.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
