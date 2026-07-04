import { useEffect, useState } from "react";
import { api, formatINR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { RotateCcw, Users, Building2, ShieldCheck, Plus, Pencil } from "lucide-react";

const EMPTY = {
  name: "", rera_number: "", location: "", total_units: 0,
  total_project_cost: 0, total_collections_target: 0, escrow_percentage: 70,
  start_date: new Date().toISOString().slice(0,10),
  completion_date: new Date(Date.now() + 3*365*86400000).toISOString().slice(0,10),
  developer_pan: "", promoter_din: "", gstin: "", qpr_deadline: "",
};

export default function Settings() {
  const [projects, setProjects] = useState([]);
  const [demoUsers, setDemoUsers] = useState([]);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  const refresh = () => api.get("/projects").then(r => setProjects(r.data));
  useEffect(() => {
    refresh();
    api.get("/auth/demo-users").then(r => setDemoUsers(r.data));
  }, []);

  const openCreate = () => { setEditingId(null); setForm(EMPTY); setOpen(true); };
  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name, rera_number: p.rera_number, location: p.location,
      total_units: p.total_units, total_project_cost: p.total_project_cost,
      total_collections_target: p.total_collections_target,
      escrow_percentage: p.escrow_percentage,
      start_date: p.start_date, completion_date: p.completion_date,
      developer_pan: p.developer_pan || "", promoter_din: p.promoter_din || "",
      gstin: p.gstin || "", qpr_deadline: p.qpr_deadline || "",
    });
    setOpen(true);
  };

  const panError = form.developer_pan && !/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(form.developer_pan);
  const dinError = form.promoter_din && !/^\d{8}$/.test(form.promoter_din);

  const submit = async () => {
    if (!form.name || !form.rera_number || !form.developer_pan || !form.promoter_din) {
      toast.error("Name, RERA number, PAN and DIN are required");
      return;
    }
    if (panError) { toast.error("PAN must be 10 chars: 5 letters + 4 digits + 1 letter"); return; }
    if (dinError) { toast.error("DIN must be exactly 8 digits"); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        total_units: Number(form.total_units),
        total_project_cost: Number(form.total_project_cost),
        total_collections_target: Number(form.total_collections_target),
        escrow_percentage: Number(form.escrow_percentage),
      };
      if (editingId) await api.put(`/projects/${editingId}`, payload);
      else await api.post("/projects", payload);
      toast.success(editingId ? "Project updated" : "Project created");
      setOpen(false);
      refresh();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed to save");
    } finally { setSaving(false); }
  };

  const reseed = async () => {
    if (!window.confirm("This will wipe all data and re-seed sample data. Continue?")) return;
    try {
      await api.post("/admin/reseed");
      toast.success("Data re-seeded. Refreshing…");
      setTimeout(() => window.location.reload(), 900);
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  return (
    <div className="space-y-6 fade-up">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="text-label text-slate-500">Settings</div>
          <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">Admin & Configuration</h1>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button data-testid="new-project-btn" onClick={openCreate} className="bg-blue-600 hover:bg-blue-700 text-white">
              <Plus className="w-4 h-4 mr-2" /> New Project
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader><DialogTitle>{editingId ? "Edit Project" : "New Project"}</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-4 max-h-[65vh] overflow-y-auto pr-2">
              <div className="col-span-2"><Label>Project name *</Label>
                <Input data-testid="project-name" value={form.name} onChange={e => setForm({...form, name: e.target.value})} /></div>
              <div className="col-span-2"><Label>RERA registration number *</Label>
                <Input data-testid="project-rera" value={form.rera_number} onChange={e => setForm({...form, rera_number: e.target.value})} placeholder="MH/RERA/A51900012345" /></div>

              <div>
                <Label>Developer PAN * <span className="text-xs text-slate-400">(10 chars)</span></Label>
                <Input data-testid="project-pan" value={form.developer_pan} onChange={e => setForm({...form, developer_pan: e.target.value.toUpperCase()})} placeholder="AABCS1234K" maxLength={10}
                  className={panError ? "border-red-400 focus-visible:ring-red-400" : ""} />
                {panError && <div className="text-xs text-red-600 mt-1">Format: AAAAA9999A</div>}
              </div>
              <div>
                <Label>Promoter DIN * <span className="text-xs text-slate-400">(8 digits)</span></Label>
                <Input data-testid="project-din" value={form.promoter_din} onChange={e => setForm({...form, promoter_din: e.target.value.replace(/\D/g, "")})} placeholder="00123456" maxLength={8}
                  className={dinError ? "border-red-400 focus-visible:ring-red-400" : ""} />
                {dinError && <div className="text-xs text-red-600 mt-1">Must be exactly 8 digits</div>}
              </div>

              <div className="col-span-2"><Label>GSTIN (optional)</Label>
                <Input data-testid="project-gstin" value={form.gstin} onChange={e => setForm({...form, gstin: e.target.value.toUpperCase()})} placeholder="27AABCS1234K1Z5" maxLength={15} /></div>

              <div className="col-span-2"><Label>Location</Label>
                <Input value={form.location} onChange={e => setForm({...form, location: e.target.value})} /></div>

              <div><Label>Total units</Label>
                <Input type="number" value={form.total_units} onChange={e => setForm({...form, total_units: e.target.value})} /></div>
              <div><Label>Escrow %</Label>
                <Input type="number" step="0.1" value={form.escrow_percentage} onChange={e => setForm({...form, escrow_percentage: e.target.value})} /></div>

              <div><Label>Total project cost (₹)</Label>
                <Input type="number" value={form.total_project_cost} onChange={e => setForm({...form, total_project_cost: e.target.value})} /></div>
              <div><Label>Collections target (₹)</Label>
                <Input type="number" value={form.total_collections_target} onChange={e => setForm({...form, total_collections_target: e.target.value})} /></div>

              <div><Label>Start date</Label>
                <Input type="date" value={form.start_date} onChange={e => setForm({...form, start_date: e.target.value})} /></div>
              <div><Label>Completion date</Label>
                <Input type="date" value={form.completion_date} onChange={e => setForm({...form, completion_date: e.target.value})} /></div>

              <div className="col-span-2"><Label>Next QPR deadline (optional)</Label>
                <Input type="date" value={form.qpr_deadline} onChange={e => setForm({...form, qpr_deadline: e.target.value})} /></div>
            </div>
            <DialogFooter>
              <Button data-testid="project-submit" onClick={submit} disabled={saving} className="bg-blue-600 hover:bg-blue-700 text-white">
                {saving ? "Saving…" : (editingId ? "Save Changes" : "Create Project")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 bg-white border border-slate-200 rounded-sm">
          <div className="flex items-center gap-2 mb-4">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h3 className="font-heading font-bold text-slate-900">Projects</h3>
          </div>
          <div className="space-y-3">
            {projects.map(p => (
              <div key={p.id} className="p-3 border border-slate-200 rounded-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500 font-mono truncate">{p.rera_number}</div>
                    <div className="text-xs text-slate-500 mt-1 flex gap-3 flex-wrap">
                      <span>PAN: <span className="font-mono text-slate-700">{p.developer_pan || "—"}</span></span>
                      <span>DIN: <span className="font-mono text-slate-700">{p.promoter_din || "—"}</span></span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <Button data-testid={`edit-project-${p.id}`} size="sm" variant="ghost" onClick={() => openEdit(p)}>
                      <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                    <div className="text-xs text-slate-500">{formatINR(p.total_project_cost)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-sm">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-blue-600" />
            <h3 className="font-heading font-bold text-slate-900">Users & Roles</h3>
          </div>
          <div className="space-y-2">
            {demoUsers.map(u => (
              <div key={u.email} className="flex items-center justify-between p-3 border border-slate-200 rounded-sm">
                <div>
                  <div className="text-sm text-slate-900">{u.email}</div>
                  <div className="text-xs text-slate-500 capitalize">{u.role}</div>
                </div>
                <div className="text-xs text-slate-500 font-mono">demo1234</div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-sm">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <h3 className="font-heading font-bold text-slate-900">Tax & RERA Rules</h3>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between p-3 border border-slate-200 rounded-sm">
              <span className="text-slate-600">GST rate (under-construction)</span><span className="font-medium text-slate-900">5.0%</span>
            </div>
            <div className="flex justify-between p-3 border border-slate-200 rounded-sm">
              <span className="text-slate-600">TDS rate (Sec 194IA)</span><span className="font-medium text-slate-900">1.0%</span>
            </div>
            <div className="flex justify-between p-3 border border-slate-200 rounded-sm">
              <span className="text-slate-600">Default escrow split</span><span className="font-medium text-slate-900">70.0%</span>
            </div>
            <div className="flex justify-between p-3 border border-slate-200 rounded-sm">
              <span className="text-slate-600">QPR frequency</span><span className="font-medium text-slate-900">Quarterly</span>
            </div>
          </div>
        </div>

        <div className="p-6 bg-white border border-slate-200 rounded-sm">
          <div className="flex items-center gap-2 mb-4">
            <RotateCcw className="w-4 h-4 text-blue-600" />
            <h3 className="font-heading font-bold text-slate-900">Data</h3>
          </div>
          <p className="text-sm text-slate-600 mb-4">Reset the workspace and re-seed 3 sample projects with bookings, payments, and risk flags.</p>
          <Button data-testid="reseed-btn" variant="outline" onClick={reseed}>
            <RotateCcw className="w-4 h-4 mr-2" /> Re-seed sample data
          </Button>
        </div>
      </div>
    </div>
  );
}
