import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, FileWarning, Building2, ArrowLeft } from "lucide-react";

const formatAED = (n) => {
  if (n === null || n === undefined) return "—";
  const num = Number(n);
  if (num >= 1_000_000) return `AED ${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `AED ${(num / 1_000).toFixed(1)}K`;
  return `AED ${num.toLocaleString()}`;
};

function StubBanner({ notice }) {
  if (!notice) return null;
  return (
    <div
      data-testid="ifrs16-stub-banner"
      className="p-3 bg-amber-50 border border-amber-200 rounded-sm flex items-start gap-2 text-xs text-amber-900"
    >
      <FileWarning className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
      <div>
        <div className="font-semibold uppercase tracking-wider text-[10px] text-amber-800">Stub adapter</div>
        <div className="mt-0.5">{notice}</div>
      </div>
    </div>
  );
}

function LeaseDetail({ spaId, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get(`/ifrs16/leases/${spaId}`)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.response?.data?.detail || "Failed"));
  }, [spaId]);

  if (error) return <div className="text-sm text-red-700">Error: {String(error)}</div>;
  if (!data) return (
    <div className="flex items-center gap-2 text-slate-500 text-sm">
      <Loader2 className="w-4 h-4 animate-spin" /> Loading lease detail…
    </div>
  );

  const { lease, computation, notice } = data;

  return (
    <div className="space-y-5" data-testid="ifrs16-lease-detail">
      <div className="flex items-center gap-3">
        <Button data-testid="ifrs16-back" variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Back
        </Button>
        <div>
          <div className="text-label text-slate-500">Lease · {data.spa_id}</div>
          <h2 className="font-heading text-xl font-bold text-slate-900 mt-0.5">
            {data.unit_ref || "—"}
          </h2>
        </div>
      </div>

      <StubBanner notice={notice} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">ROU asset (initial)</div>
          <div className="font-heading text-xl font-bold text-slate-900 mt-1" data-testid="ifrs16-rou">
            {formatAED(computation.rou_asset_initial)}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Lease liability</div>
          <div className="font-heading text-xl font-bold text-slate-900 mt-1" data-testid="ifrs16-liability">
            {formatAED(computation.lease_liability_initial)}
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">IBR (annual)</div>
          <div className="font-heading text-xl font-bold text-slate-900 mt-1">
            {(computation.discount_rate_annual * 100).toFixed(2)}%
          </div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-sm">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Term × Payment</div>
          <div className="font-heading text-lg font-bold text-slate-900 mt-1">
            {computation.term_months}m · {formatAED(lease.monthly_payment)}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase tracking-wider font-semibold">
          Amortization Schedule
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white border-b border-slate-200">
              <tr className="text-[10px] uppercase tracking-wider text-slate-500">
                <th className="text-left py-2 px-3">Period</th>
                <th className="text-right py-2 px-3">Opening liab.</th>
                <th className="text-right py-2 px-3">Payment</th>
                <th className="text-right py-2 px-3">Interest</th>
                <th className="text-right py-2 px-3">Principal</th>
                <th className="text-right py-2 px-3">Closing liab.</th>
                <th className="text-right py-2 px-3">ROU depr.</th>
                <th className="text-right py-2 px-3">ROU closing</th>
              </tr>
            </thead>
            <tbody>
              {computation.schedule.map((row) => (
                <tr key={row.period} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="py-1.5 px-3 font-mono text-slate-700">{row.period}</td>
                  <td className="py-1.5 px-3 text-right">{formatAED(row.opening_liability)}</td>
                  <td className="py-1.5 px-3 text-right">{formatAED(row.payment)}</td>
                  <td className="py-1.5 px-3 text-right text-slate-500">{formatAED(row.interest_expense)}</td>
                  <td className="py-1.5 px-3 text-right">{formatAED(row.principal)}</td>
                  <td className="py-1.5 px-3 text-right font-medium">{formatAED(row.closing_liability)}</td>
                  <td className="py-1.5 px-3 text-right text-slate-500">{formatAED(row.rou_depreciation)}</td>
                  <td className="py-1.5 px-3 text-right font-medium">{formatAED(row.rou_closing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function Ifrs16Leases() {
  const [state, setState] = useState({ leases: [], mode: null, loading: true, error: null });
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    Promise.all([api.get("/ifrs16/leases"), api.get("/ifrs16/status")])
      .then(([l, s]) => setState({
        leases: l.data.leases, mode: l.data.mode, statusNotice: s.data.notice, loading: false, error: null,
      }))
      .catch((e) => setState((prev) => ({ ...prev, loading: false, error: e.response?.data?.detail || "Failed" })));
  }, []);

  if (selected) return <LeaseDetail spaId={selected} onBack={() => setSelected(null)} />;

  return (
    <div className="space-y-6 fade-up" data-testid="ifrs16-page">
      <div>
        <div className="text-label text-slate-500">IFRS 16 · Lease Lifecycle</div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">
          Lease Accounting
        </h1>
        <p className="text-slate-500 mt-1">
          Right-of-use assets, lease liabilities, and amortisation schedules per unit.
        </p>
      </div>

      {state.mode === "stub" && <StubBanner notice={state.statusNotice} />}

      {state.loading ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading leases…
        </div>
      ) : state.error ? (
        <div className="text-sm text-red-700">Error: {String(state.error)}</div>
      ) : state.leases.length === 0 ? (
        <div className="p-8 bg-white border border-slate-200 rounded-sm text-center text-slate-500 text-sm" data-testid="ifrs16-empty">
          No lease deals ingested yet. Emit a canonical event with{" "}
          <code>lease_commencement</code>, <code>lease_term_months</code>, and{" "}
          <code>lease_payment_amt</code> via <code>POST /api/webhooks/zoho</code>.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {state.leases.map((l) => (
            <button
              key={l.spa_id}
              data-testid={`ifrs16-lease-${l.spa_id}`}
              onClick={() => setSelected(l.spa_id)}
              className="text-left p-5 bg-white border border-slate-200 rounded-sm hover:border-slate-400 hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-slate-400" />
                  <div className="font-heading font-bold text-slate-900">{l.unit_ref || l.spa_id}</div>
                </div>
                <Badge variant="outline" className="text-[10px] uppercase">{l.buyer_entity_type}</Badge>
              </div>
              <div className="text-xs text-slate-500 font-mono mt-1">{l.spa_id}</div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="text-slate-500">Start</div>
                  <div className="font-medium text-slate-900 mt-0.5">{l.lease_commencement}</div>
                </div>
                <div>
                  <div className="text-slate-500">Term</div>
                  <div className="font-medium text-slate-900 mt-0.5">{l.lease_term_months}m</div>
                </div>
                <div>
                  <div className="text-slate-500">Monthly</div>
                  <div className="font-medium text-slate-900 mt-0.5">{formatAED(l.lease_payment_amt)}</div>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-blue-700 font-medium">
                View amortisation →
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
