import { useEffect, useState } from "react";
import { api, formatINR } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { FileText, Building2, ShieldCheck, Download, FileSpreadsheet, TrendingDown } from "lucide-react";
import { API } from "@/lib/api";
import { LeakageTable } from "@/components/RevenueLeakage";

export default function Compliance() {
  const [projects, setProjects] = useState([]);
  const [qpr, setQpr] = useState([]);
  const [flags, setFlags] = useState([]);
  const [checklist, setChecklist] = useState({});

  useEffect(() => {
    Promise.all([api.get("/projects"), api.get("/qpr"), api.get("/risk-flags")])
      .then(([p, q, f]) => { setProjects(p.data); setQpr(q.data); setFlags(f.data); });
  }, []);

  const generateQPR = async (pid) => {
    try {
      await api.post(`/qpr/generate/${pid}`);
      const q = await api.get("/qpr");
      setQpr(q.data);
      toast.success("QPR draft generated");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed");
    }
  };

  const exportQPR = async (pid, format, projectName) => {
    try {
      const token = localStorage.getItem("rera_token");
      const res = await fetch(`${API}/qpr/export/${pid}?format=${format}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(err || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safe = projectName.replace(/\s+/g, "_");
      a.href = url;
      a.download = `QPR_Draft_${safe}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`${format.toUpperCase()} download started`);
    } catch (e) {
      toast.error(`Export failed: ${e.message}`);
    }
  };

  const CHECKLIST_ITEMS = [
    "Escrow bank account statement uploaded",
    "CA certificate for withdrawals attached",
    "Engineer's certificate on progress attached",
    "GSTR-1 filed for latest month",
    "GSTR-3B reconciled with books",
    "TDS remittance (194IA) completed",
    "Sales register updated with unit sold status",
    "Buyer allotment letters issued",
  ];

  return (
    <div className="space-y-6 fade-up">
      <div>
        <div className="text-label text-slate-500">Compliance</div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">RERA Compliance Hub</h1>
        <p className="text-slate-500 mt-1">QPR status, project setup, and pre-filing checklist.</p>
      </div>

      <Tabs defaultValue="qpr">
        <TabsList data-testid="compliance-tabs">
          <TabsTrigger value="qpr" data-testid="tab-qpr">QPR Status</TabsTrigger>
          <TabsTrigger value="leakage" data-testid="tab-revenue-leakage">
            <TrendingDown className="w-3.5 h-3.5 mr-1.5" /> Revenue Leakage
          </TabsTrigger>
          <TabsTrigger value="setup" data-testid="tab-project-setup">Project Setup</TabsTrigger>
          <TabsTrigger value="checklist" data-testid="tab-checklist">Document Checklist</TabsTrigger>
          <TabsTrigger value="flags" data-testid="tab-risk-flags">Risk Flags</TabsTrigger>
        </TabsList>

        <TabsContent value="qpr" className="mt-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {projects.map(p => {
              const record = qpr.find(q => q.project_id === p.id);
              return (
                <div key={p.id} className="p-6 bg-white border border-slate-200 rounded-sm">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <div className="font-heading font-bold text-slate-900">{p.name}</div>
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-1">{p.rera_number}</div>
                    </div>
                    <Badge className={record?.status === "filed" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}>
                      {record?.status || "not started"}
                    </Badge>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-xs text-slate-500">Collections</div>
                      <div className="font-medium text-slate-900">{formatINR(p.total_collected)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Escrow deposited</div>
                      <div className="font-medium text-blue-700">{formatINR(p.escrow_balance + p.withdrawn)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Progress</div>
                      <Progress value={p.construction_progress} className="h-1.5 mt-1" />
                      <div className="text-xs mt-0.5 text-slate-500">{p.construction_progress}%</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Utilization</div>
                      <Progress value={p.utilization_percentage} className="h-1.5 mt-1" />
                      <div className="text-xs mt-0.5 text-slate-500">{p.utilization_percentage}%</div>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                    <div className="text-xs text-slate-500">Quarter: {record?.quarter || "—"}</div>
                    <div className="flex items-center gap-2">
                      <Button data-testid={`generate-qpr-${p.id}`} size="sm" variant="outline" onClick={() => generateQPR(p.id)}>
                        <FileText className="w-3.5 h-3.5 mr-1.5" /> Draft
                      </Button>
                      <Button data-testid={`export-qpr-pdf-${p.id}`} size="sm" variant="outline" onClick={() => exportQPR(p.id, "pdf", p.name)}>
                        <Download className="w-3.5 h-3.5 mr-1.5" /> PDF
                      </Button>
                      <Button data-testid={`export-qpr-csv-${p.id}`} size="sm" variant="outline" onClick={() => exportQPR(p.id, "csv", p.name)}>
                        <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" /> CSV
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="leakage" className="mt-6">
          <LeakageTable windowDays={14} />
        </TabsContent>

        <TabsContent value="setup" className="mt-6">
          <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="text-left py-3 px-4">Project</th>
                  <th className="text-left py-3 px-4">RERA Number</th>
                  <th className="text-left py-3 px-4">PAN</th>
                  <th className="text-left py-3 px-4">DIN</th>
                  <th className="text-left py-3 px-4">GSTIN</th>
                  <th className="text-right py-3 px-4">Escrow %</th>
                  <th className="text-left py-3 px-4">QPR Deadline</th>
                </tr>
              </thead>
              <tbody>
                {projects.map(p => (
                  <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                    <td className="py-3 px-4 text-slate-700 font-mono text-xs">{p.rera_number}</td>
                    <td className="py-3 px-4 text-slate-700 font-mono text-xs">{p.developer_pan || "—"}</td>
                    <td className="py-3 px-4 text-slate-700 font-mono text-xs">{p.promoter_din || "—"}</td>
                    <td className="py-3 px-4 text-slate-700 font-mono text-xs">{p.gstin || "—"}</td>
                    <td className="py-3 px-4 text-right text-slate-900">{p.escrow_percentage}%</td>
                    <td className="py-3 px-4 text-slate-700">{p.qpr_deadline || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="checklist" className="mt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map(p => (
              <div key={p.id} className="p-6 bg-white border border-slate-200 rounded-sm">
                <div className="flex items-center gap-2 mb-4">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <div className="font-heading font-bold text-slate-900">{p.name}</div>
                </div>
                <ul className="space-y-2.5">
                  {CHECKLIST_ITEMS.map((item, idx) => {
                    const k = `${p.id}-${idx}`;
                    const checked = checklist[k] ?? (idx < 5);
                    return (
                      <li key={k} className="flex items-center gap-3">
                        <Checkbox
                          data-testid={`checklist-${p.id}-${idx}`}
                          checked={checked}
                          onCheckedChange={(v) => setChecklist({ ...checklist, [k]: !!v })}
                        />
                        <span className={`text-sm ${checked ? "text-slate-500 line-through" : "text-slate-700"}`}>{item}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="flags" className="mt-6">
          <div className="space-y-3">
            {flags.map(f => {
              const sev = f.severity === "high" ? "bg-red-50 border-red-200 text-red-800" :
                          f.severity === "medium" ? "bg-amber-50 border-amber-200 text-amber-800" :
                          "bg-slate-50 border-slate-200 text-slate-700";
              return (
                <div key={f.id} className={`p-4 border rounded-sm ${sev}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="uppercase text-[10px]">{f.severity}</Badge>
                        <span className="text-xs uppercase tracking-wider opacity-70">{f.category}</span>
                      </div>
                      <div className="mt-2 font-semibold">{f.title}</div>
                      <div className="mt-1 text-sm opacity-80">{f.description}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
