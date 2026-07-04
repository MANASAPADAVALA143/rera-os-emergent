import { useEffect, useState } from "react";
import { api, formatINR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Home } from "lucide-react";

export default function Sales() {
  const [bookings, setBookings] = useState([]);
  const [projects, setProjects] = useState([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({
    project_id: "", unit_number: "", customer_name: "", customer_email: "", customer_phone: "",
    total_value: "", booking_date: new Date().toISOString().slice(0,10),
  });

  const refresh = () => Promise.all([api.get("/bookings"), api.get("/projects")]).then(([b, p]) => { setBookings(b.data); setProjects(p.data); });
  useEffect(() => { refresh(); }, []);

  const submit = async () => {
    if (!form.project_id || !form.unit_number || !form.customer_name || !form.total_value) {
      toast.error("Fill required fields"); return;
    }
    try {
      await api.post("/bookings", { ...form, total_value: Number(form.total_value) });
      toast.success("Booking created with payment schedule");
      setOpen(false);
      setForm({ project_id: "", unit_number: "", customer_name: "", customer_email: "", customer_phone: "", total_value: "", booking_date: new Date().toISOString().slice(0,10) });
      refresh();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed");
    }
  };

  const projName = (id) => projects.find(p => p.id === id)?.name || "—";

  return (
    <div className="space-y-6 fade-up">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="text-label text-slate-500">Sales</div>
          <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">Bookings</h1>
          <p className="text-slate-500 mt-1">Log bookings; payment schedules auto-generate.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="new-booking-btn" className="bg-blue-600 hover:bg-blue-700 text-white">
              <Plus className="w-4 h-4 mr-2" /> New Booking
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New Booking</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Project</Label>
                <Select value={form.project_id} onValueChange={(v) => setForm({...form, project_id: v})}>
                  <SelectTrigger data-testid="booking-project-select"><SelectValue placeholder="Select project" /></SelectTrigger>
                  <SelectContent>
                    {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Unit #</Label><Input data-testid="booking-unit" value={form.unit_number} onChange={e => setForm({...form, unit_number: e.target.value})} placeholder="A-201" /></div>
                <div><Label>Total value (₹)</Label><Input data-testid="booking-value" type="number" value={form.total_value} onChange={e => setForm({...form, total_value: e.target.value})} placeholder="12000000" /></div>
              </div>
              <div><Label>Customer name</Label><Input data-testid="booking-customer" value={form.customer_name} onChange={e => setForm({...form, customer_name: e.target.value})} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Email</Label><Input type="email" value={form.customer_email} onChange={e => setForm({...form, customer_email: e.target.value})} /></div>
                <div><Label>Phone</Label><Input value={form.customer_phone} onChange={e => setForm({...form, customer_phone: e.target.value})} /></div>
              </div>
              <div><Label>Booking date</Label><Input type="date" value={form.booking_date} onChange={e => setForm({...form, booking_date: e.target.value})} /></div>
            </div>
            <DialogFooter>
              <Button data-testid="booking-submit" onClick={submit} className="bg-blue-600 hover:bg-blue-700 text-white">Create Booking</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <th className="text-left py-3 px-4">Unit</th>
              <th className="text-left py-3 px-4">Project</th>
              <th className="text-left py-3 px-4">Customer</th>
              <th className="text-right py-3 px-4">Value</th>
              <th className="text-left py-3 px-4">Booking date</th>
              <th className="text-right py-3 px-4"></th>
            </tr>
          </thead>
          <tbody>
            {bookings.map(b => (
              <tr key={b.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="py-3 px-4 font-medium text-slate-900"><Home className="w-3.5 h-3.5 inline mr-1.5 text-slate-400" />{b.unit_number}</td>
                <td className="py-3 px-4 text-slate-700">{projName(b.project_id)}</td>
                <td className="py-3 px-4">
                  <div className="text-slate-900">{b.customer_name}</div>
                  <div className="text-xs text-slate-500">{b.customer_email}</div>
                </td>
                <td className="py-3 px-4 text-right font-medium text-slate-900">{formatINR(b.total_value)}</td>
                <td className="py-3 px-4 text-slate-700">{b.booking_date}</td>
                <td className="py-3 px-4 text-right">
                  <Sheet>
                    <SheetTrigger asChild>
                      <Button data-testid={`view-schedule-${b.id}`} variant="ghost" size="sm" onClick={() => setSelected(b)}>View schedule</Button>
                    </SheetTrigger>
                    <SheetContent className="sm:max-w-md">
                      <SheetHeader><SheetTitle>{selected?.customer_name} · {selected?.unit_number}</SheetTitle></SheetHeader>
                      <div className="mt-6 space-y-4">
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-sm">
                          <div className="text-xs text-slate-500 uppercase tracking-wider">Total value</div>
                          <div className="font-heading font-bold text-2xl text-slate-900 mt-1">{formatINR(selected?.total_value)}</div>
                        </div>
                        <div className="text-label text-slate-500">Payment schedule</div>
                        <div className="space-y-2">
                          {(selected?.payment_schedule || [
                            { milestone: "Booking amount (10%)", amount: (selected?.total_value || 0) * 0.10 },
                            { milestone: "Foundation (30%)", amount: (selected?.total_value || 0) * 0.30 },
                            { milestone: "Structure (40%)", amount: (selected?.total_value || 0) * 0.40 },
                            { milestone: "Completion (20%)", amount: (selected?.total_value || 0) * 0.20 },
                          ]).map((m, i) => (
                            <div key={i} className="flex items-center justify-between p-3 border border-slate-200 rounded-sm">
                              <span className="text-sm text-slate-700">{m.milestone}</span>
                              <span className="font-medium text-slate-900">{formatINR(m.amount)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </SheetContent>
                  </Sheet>
                </td>
              </tr>
            ))}
            {bookings.length === 0 && (<tr><td colSpan={6} className="text-center py-12 text-slate-500">No bookings yet.</td></tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
