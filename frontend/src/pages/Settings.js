import { useEffect, useState } from "react";
import { api, formatINR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { RotateCcw, Users, Building2, ShieldCheck } from "lucide-react";

export default function Settings() {
  const [projects, setProjects] = useState([]);
  const [demoUsers, setDemoUsers] = useState([]);

  useEffect(() => {
    api.get("/projects").then(r => setProjects(r.data));
    api.get("/auth/demo-users").then(r => setDemoUsers(r.data));
  }, []);

  const reseed = async () => {
    if (!window.confirm("This will wipe all data and re-seed sample data. Continue?")) return;
    try {
      await api.post("/admin/reseed");
      toast.success("Data re-seeded. Please refresh.");
      setTimeout(() => window.location.reload(), 1000);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed");
    }
  };

  return (
    <div className="space-y-6 fade-up">
      <div>
        <div className="text-label text-slate-500">Settings</div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">Admin & Configuration</h1>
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
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500 font-mono">{p.rera_number}</div>
                  </div>
                  <div className="text-xs text-slate-500 text-right">
                    Escrow: {p.escrow_percentage}%<br />
                    Cost: {formatINR(p.total_project_cost)}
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
              <span className="text-slate-600">GST rate (under-construction)</span>
              <span className="font-medium text-slate-900">5.0%</span>
            </div>
            <div className="flex justify-between p-3 border border-slate-200 rounded-sm">
              <span className="text-slate-600">TDS rate (Sec 194IA)</span>
              <span className="font-medium text-slate-900">1.0%</span>
            </div>
            <div className="flex justify-between p-3 border border-slate-200 rounded-sm">
              <span className="text-slate-600">Default escrow split</span>
              <span className="font-medium text-slate-900">70.0%</span>
            </div>
            <div className="flex justify-between p-3 border border-slate-200 rounded-sm">
              <span className="text-slate-600">QPR frequency</span>
              <span className="font-medium text-slate-900">Quarterly</span>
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
