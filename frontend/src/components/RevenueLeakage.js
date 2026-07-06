import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AlertTriangle, TrendingDown, ExternalLink, Loader2, Download } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { API } from "@/lib/api";

const formatAED = (n) => {
  if (n === null || n === undefined) return "—";
  const num = Number(n);
  if (num >= 1_000_000) return `AED ${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `AED ${(num / 1_000).toFixed(1)}K`;
  return `AED ${num.toLocaleString()}`;
};

/**
 * Compact Revenue Leakage KPI card for the CFO Dashboard.
 * Shows headline count + total at risk + top 3 flagged rows.
 */
export function LeakageCard({ windowDays = 14 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get(`/leakage/scan?window_days=${windowDays}`)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.response?.data?.detail || "Failed to scan"));
  }, [windowDays]);

  if (error) {
    return (
      <div className="p-6 bg-white border border-slate-200 rounded-sm" data-testid="leakage-card">
        <div className="text-sm text-red-700">Leakage scan failed: {String(error)}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 bg-white border border-slate-200 rounded-sm" data-testid="leakage-card-loading">
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Scanning revenue leakage…
        </div>
      </div>
    );
  }

  const { summary, flagged } = data;
  const isClean = summary.flagged_count === 0;
  const topThree = flagged.slice(0, 3);

  return (
    <div
      data-testid="leakage-card"
      className={`p-6 bg-white border rounded-sm ${
        isClean ? "border-slate-200" : "border-red-200"
      }`}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold flex items-center gap-2">
            <TrendingDown className={`w-3.5 h-3.5 ${isClean ? "text-slate-400" : "text-red-600"}`} />
            Revenue Leakage
          </div>
          <div
            data-testid="leakage-count"
            className={`mt-2 font-heading text-3xl font-bold ${isClean ? "text-emerald-700" : "text-red-700"}`}
          >
            {summary.flagged_count}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {isClean ? "No under-billed milestones" : "milestones with no billing signal"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">At risk</div>
          <div
            data-testid="leakage-total-at-risk"
            className={`font-heading text-lg font-bold mt-1 ${isClean ? "text-slate-900" : "text-red-800"}`}
          >
            {formatAED(summary.total_at_risk)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {summary.oldest_days_overdue > 0
              ? `${summary.oldest_days_overdue}d oldest`
              : `${summary.window_days}d window`}
          </div>
        </div>
      </div>

      {!isClean && topThree.length > 0 && (
        <ul className="mt-4 pt-4 border-t border-slate-100 space-y-2">
          {topThree.map((f, i) => (
            <li
              key={`${f.spa_id}-${f.milestone_ref}`}
              data-testid={`leakage-top-${i}`}
              className="flex items-start gap-2 text-xs"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-slate-700">{f.spa_id}</span>
                  <Badge variant="outline" className="text-[10px] py-0 px-1.5 uppercase">
                    {f.milestone_ref}
                  </Badge>
                  <span className="text-red-700 font-semibold">
                    {f.days_overdue}d overdue
                  </span>
                </div>
                <div className="text-slate-500 mt-0.5">
                  {f.unit_ref} · expected {formatAED(f.expected_amount)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 pt-3 border-t border-slate-100">
        <Link to="/app/compliance">
          <Button
            data-testid="leakage-open-full"
            variant="ghost"
            size="sm"
            className="text-xs w-full justify-between hover:bg-slate-50"
          >
            Open full Revenue Leakage view
            <ExternalLink className="w-3.5 h-3.5" />
          </Button>
        </Link>
      </div>
    </div>
  );
}

/**
 * Full Revenue Leakage table for the Compliance tab.
 */
export function LeakageTable({ windowDays = 14 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = (w) => {
    setData(null);
    api.get(`/leakage/scan?window_days=${w}`)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.response?.data?.detail || "Failed"));
  };

  useEffect(() => { load(windowDays); }, [windowDays]);

  const handleExportCsv = async () => {
    try {
      const token = localStorage.getItem("rera_token");
      const res = await fetch(`${API}/leakage/scan.csv?window_days=${windowDays}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // Prefer server-provided filename
      const cd = res.headers.get("content-disposition") || "";
      const m = /filename="([^"]+)"/.exec(cd);
      a.download = m ? m[1] : `revenue-leakage.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e.message || e));
    }
  };

  if (error) return <div className="text-sm text-red-700">Error: {String(error)}</div>;
  if (!data) return (
    <div className="flex items-center gap-2 text-slate-500 text-sm">
      <Loader2 className="w-4 h-4 animate-spin" /> Scanning…
    </div>
  );

  const { summary, flagged } = data;

  return (
    <div className="space-y-5" data-testid="leakage-table-view">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          Scanned {summary.scanned_spas} SPA{summary.scanned_spas === 1 ? "" : "s"} at{" "}
          {new Date(summary.scanned_at).toLocaleString()}
        </div>
        <Button
          data-testid="leakage-export-csv"
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={summary.flagged_count === 0}
          className="text-xs"
        >
          <Download className="w-3.5 h-3.5 mr-1.5" />
          Export CSV
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Flagged</div>
          <div className="text-2xl font-heading font-bold text-red-700 mt-1" data-testid="leakage-table-count">
            {summary.flagged_count}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">At risk</div>
          <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
            {formatAED(summary.total_at_risk)}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Oldest overdue</div>
          <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
            {summary.oldest_days_overdue}d
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Window</div>
          <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
            {summary.window_days}d
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">across {summary.scanned_spas} SPAs</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <th className="text-left py-3 px-4">SPA</th>
              <th className="text-left py-3 px-4">Unit</th>
              <th className="text-left py-3 px-4">Milestone</th>
              <th className="text-right py-3 px-4">Expected</th>
              <th className="text-left py-3 px-4">Triggered</th>
              <th className="text-right py-3 px-4">Days overdue</th>
            </tr>
          </thead>
          <tbody>
            {flagged.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-emerald-700" data-testid="leakage-clean">
                  No leakage detected — all triggered milestones have a billing signal within the {summary.window_days}-day window.
                </td>
              </tr>
            )}
            {flagged.map((f) => (
              <tr
                key={`${f.spa_id}-${f.milestone_ref}`}
                data-testid={`leakage-row-${f.spa_id}-${f.milestone_ref}`}
                className="border-b border-slate-100 hover:bg-red-50/30"
              >
                <td className="py-3 px-4 font-mono text-xs text-slate-800">{f.spa_id}</td>
                <td className="py-3 px-4 text-slate-700">{f.unit_ref || "—"}</td>
                <td className="py-3 px-4">
                  <Badge variant="outline" className="uppercase text-[10px]">{f.milestone_ref}</Badge>
                </td>
                <td className="py-3 px-4 text-right font-medium text-slate-900">{formatAED(f.expected_amount)}</td>
                <td className="py-3 px-4 text-slate-600 text-xs">
                  {new Date(f.milestone_triggered_at).toISOString().split("T")[0]}
                </td>
                <td className="py-3 px-4 text-right font-semibold text-red-700">{f.days_overdue}d</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="text-xs text-slate-500 pt-2">
        Detection rule: a milestone in <code>payment_schedule</code> is triggered by a
        matching <code>construction.progress</code> or <code>milestone.event</code>. If no
        <code> payment.received</code> event or matching <code>installment_receipt</code> row
        is seen within the window, the row is flagged. Read-only — no invoices generated.
      </div>
    </div>
  );
}
