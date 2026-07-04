import { useEffect, useState } from "react";
import { api, formatINR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Download } from "lucide-react";

export default function Accounts() {
  const [payments, setPayments] = useState([]);
  const [projects, setProjects] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [projectFilter, setProjectFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ project_id: "", booking_id: "", installment_number: 1, gross_amount: "", payment_date: new Date().toISOString().slice(0,10) });

  const refresh = async () => {
    const q = projectFilter && projectFilter !== "all" ? `?project_id=${projectFilter}` : "";
    const [p, pr, b] = await Promise.all([
      api.get(`/payments${q}`), api.get("/projects"), api.get("/bookings"),
    ]);
    setPayments(p.data); setProjects(pr.data); setBookings(b.data);
  };

  useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [projectFilter]);

  const submit = async () => {
    if (!form.project_id || !form.booking_id || !form.gross_amount) {
      toast.error("Fill all fields"); return;
    }
    try {
      await api.post("/payments", { ...form, gross_amount: Number(form.gross_amount), installment_number: Number(form.installment_number) });
      toast.success("Payment recorded, GST/TDS auto-calculated");
      setOpen(false);
      setForm({ project_id: "", booking_id: "", installment_number: 1, gross_amount: "", payment_date: new Date().toISOString().slice(0,10) });
      refresh();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed to record payment");
    }
  };

  const totals = payments.reduce((a, p) => ({
    gross: a.gross + p.gross_amount, gst: a.gst + p.gst_amount, tds: a.tds + p.tds_amount, escrow: a.escrow + p.escrow_split,
  }), { gross: 0, gst: 0, tds: 0, escrow: 0 });

  const filteredBookings = form.project_id ? bookings.filter(b => b.project_id === form.project_id) : bookings;

  return (
    <div className="space-y-6 fade-up">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="text-label text-slate-500">Accounts</div>
          <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">Payments & Ledger</h1>
          <p className="text-slate-500 mt-1">Auto GST 5% + TDS 1% + escrow split per installment.</p>
        </div>
        <div className="flex gap-2">
          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger data-testid="accounts-project-filter" className="w-56"><SelectValue placeholder="Filter project" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button data-testid="export-btn" variant="outline"><Download className="w-4 h-4 mr-2" /> Export</Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button data-testid="new-payment-btn" className="bg-blue-600 hover:bg-blue-700 text-white"><Plus className="w-4 h-4 mr-2" /> New Payment</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Record Payment</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Project</Label>
                  <Select value={form.project_id} onValueChange={(v) => setForm({...form, project_id: v, booking_id: ""})}>
                    <SelectTrigger data-testid="payment-project-select"><SelectValue placeholder="Select project" /></SelectTrigger>
                    <SelectContent>
                      {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Booking / Unit</Label>
                  <Select value={form.booking_id} onValueChange={(v) => setForm({...form, booking_id: v})} disabled={!form.project_id}>
                    <SelectTrigger data-testid="payment-booking-select"><SelectValue placeholder="Select booking" /></SelectTrigger>
                    <SelectContent>
                      {filteredBookings.map(b => <SelectItem key={b.id} value={b.id}>{b.unit_number} · {b.customer_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Installment #</Label>
                    <Input data-testid="payment-installment" type="number" value={form.installment_number} onChange={e => setForm({...form, installment_number: e.target.value})} />
                  </div>
                  <div>
                    <Label>Gross Amount (₹)</Label>
                    <Input data-testid="payment-amount" type="number" value={form.gross_amount} onChange={e => setForm({...form, gross_amount: e.target.value})} />
                  </div>
                </div>
                <div>
                  <Label>Payment Date</Label>
                  <Input data-testid="payment-date" type="date" value={form.payment_date} onChange={e => setForm({...form, payment_date: e.target.value})} />
                </div>
                {form.gross_amount && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-sm text-sm">
                    <div className="text-xs text-slate-500 uppercase tracking-wider mb-2">Preview</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>GST (5%): <span className="font-medium text-slate-900">{formatINR(Number(form.gross_amount) * 0.05)}</span></div>
                      <div>TDS (1%): <span className="font-medium text-slate-900">{formatINR(Number(form.gross_amount) * 0.01)}</span></div>
                      <div>Escrow split (70%): <span className="font-medium text-blue-700">{formatINR(Number(form.gross_amount) * 0.70)}</span></div>
                      <div>Net: <span className="font-medium text-slate-900">{formatINR(Number(form.gross_amount) * 0.99)}</span></div>
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button data-testid="payment-submit" onClick={submit} className="bg-blue-600 hover:bg-blue-700 text-white">Record Payment</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { l: "Gross Collections", v: formatINR(totals.gross), c: "text-slate-900" },
          { l: "GST Liability", v: formatINR(totals.gst), c: "text-amber-600" },
          { l: "TDS Deducted", v: formatINR(totals.tds), c: "text-slate-700" },
          { l: "Escrow Auto-Split", v: formatINR(totals.escrow), c: "text-blue-600" },
        ].map((k,i) => (
          <div key={i} className="p-4 bg-white border border-slate-200 rounded-sm">
            <div className="text-xs text-slate-500 uppercase tracking-wider font-semibold">{k.l}</div>
            <div className={`mt-2 font-heading font-bold text-2xl ${k.c}`}>{k.v}</div>
          </div>
        ))}
      </div>

      <Tabs defaultValue="ledger">
        <TabsList data-testid="accounts-tabs">
          <TabsTrigger value="ledger" data-testid="tab-ledger">Payment Ledger</TabsTrigger>
          <TabsTrigger value="gst" data-testid="tab-gst">GST Register</TabsTrigger>
          <TabsTrigger value="tds" data-testid="tab-tds">TDS Register</TabsTrigger>
        </TabsList>
        <TabsContent value="ledger">
          <PaymentTable payments={payments} projects={projects} />
        </TabsContent>
        <TabsContent value="gst">
          <PaymentTable payments={payments} projects={projects} focus="gst" />
        </TabsContent>
        <TabsContent value="tds">
          <PaymentTable payments={payments} projects={projects} focus="tds" />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PaymentTable({ payments, projects, focus }) {
  const projectName = (id) => projects.find(p => p.id === id)?.name || "—";
  return (
    <div className="mt-4 bg-white border border-slate-200 rounded-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <th className="text-left py-3 px-4">Date</th>
              <th className="text-left py-3 px-4">Project</th>
              <th className="text-left py-3 px-4">Inst. #</th>
              <th className="text-right py-3 px-4">Gross</th>
              <th className="text-right py-3 px-4 {focus === 'gst' ? 'bg-amber-50' : ''}">GST 5%</th>
              <th className="text-right py-3 px-4">TDS 1%</th>
              <th className="text-right py-3 px-4">Escrow Split</th>
              <th className="text-right py-3 px-4">Net</th>
            </tr>
          </thead>
          <tbody>
            {payments.map(p => (
              <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="py-3 px-4 text-slate-700">{p.payment_date}</td>
                <td className="py-3 px-4 text-slate-900">{projectName(p.project_id)}</td>
                <td className="py-3 px-4 text-slate-500 font-mono">#{p.installment_number}</td>
                <td className="py-3 px-4 text-right font-medium text-slate-900">{formatINR(p.gross_amount)}</td>
                <td className={`py-3 px-4 text-right ${focus === 'gst' ? 'font-semibold text-amber-700' : 'text-slate-700'}`}>{formatINR(p.gst_amount)}</td>
                <td className={`py-3 px-4 text-right ${focus === 'tds' ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{formatINR(p.tds_amount)}</td>
                <td className="py-3 px-4 text-right text-blue-700 font-medium">{formatINR(p.escrow_split)}</td>
                <td className="py-3 px-4 text-right text-slate-900 font-medium">{formatINR(p.net_amount)}</td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr><td colSpan={8} className="text-center py-12 text-slate-500">No payments yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
