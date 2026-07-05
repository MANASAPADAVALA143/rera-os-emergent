import { useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { API } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  LineChart, Line, PieChart, Pie, Cell,
} from "recharts";
import {
  Building2, TrendingUp, Wallet, AlertTriangle, Download, MessageCircle,
  Package, Users, Truck, HardHat, FileText,
} from "lucide-react";

const PROJECTS = [
  { id: "sunrise", name: "Sunrise Residency", city: "Hyderabad", type: "Residential Apartments", value: 12.5, start: "Jan 2025", end: "Dec 2026", completion: 58, status: "delayed", revenue: 7.25, cost: 5.8, margin: 20 },
  { id: "techpark", name: "Tech Park Commercial", city: "Pune", type: "Commercial Complex", value: 18.2, start: "Mar 2025", end: "Jun 2027", completion: 42, status: "ontrack", revenue: 7.64, cost: 6.1, margin: 20.2 },
  { id: "greenvalley", name: "Green Valley Villas", city: "Bangalore", type: "Villa Development", value: 8.8, start: "Jun 2024", end: "Mar 2026", completion: 87, status: "ontrack", revenue: 7.66, cost: 6.2, margin: 19 },
  { id: "highway", name: "Highway Plaza", city: "Chennai", type: "Mixed Use", value: 5.4, start: "Sep 2025", end: "Sep 2026", completion: 28, status: "ontrack", revenue: 1.51, cost: 1.3, margin: 13.9 },
  { id: "smartcity", name: "Smart City Infra", city: "Vizag", type: "Infrastructure", value: 2.6, start: "Nov 2025", end: "May 2026", completion: 15, status: "ontrack", revenue: 0.39, cost: 0.38, margin: 2.6 },
];

const ALERTS = [
  { sev: "critical", cls: "border-red-200 bg-red-50 text-red-800", label: "CRITICAL", msg: "Project Sunrise delayed 15 days" },
  { sev: "high", cls: "border-orange-200 bg-orange-50 text-orange-800", label: "HIGH", msg: "Subcontractor payment overdue ₹45L" },
  { sev: "medium", cls: "border-amber-200 bg-amber-50 text-amber-800", label: "MEDIUM", msg: "GST filing due in 3 days" },
  { sev: "low", cls: "border-emerald-200 bg-emerald-50 text-emerald-800", label: "LOW", msg: "Material procurement 12% over budget" },
];

const KPIS = [
  { l: "Active Projects", v: "5" },
  { l: "Contract Value", v: "₹47.5 Cr" },
  { l: "Revenue Recognised", v: "₹28.2 Cr" },
  { l: "Cost Incurred", v: "₹22.8 Cr" },
  { l: "Gross Margin", v: "19.2%" },
  { l: "Cash Balance", v: "₹3.4 Cr" },
  { l: "Pending Receivables", v: "₹8.6 Cr" },
  { l: "Overdue Payments", v: "₹1.2 Cr", warn: true },
];

const CASHFLOW = [
  { m: "Jan", in: 2.1, out: 1.8 }, { m: "Feb", in: 2.4, out: 2.0 }, { m: "Mar", in: 2.8, out: 2.3 },
  { m: "Apr", in: 3.1, out: 2.6 }, { m: "May", in: 2.9, out: 2.4 }, { m: "Jun", in: 3.4, out: 2.8 },
];
const COST_MIX = [
  { name: "Material", value: 45, color: "#2563EB" }, { name: "Labour", value: 28, color: "#0EA5E9" },
  { name: "Subcontractor", value: 18, color: "#F59E0B" }, { name: "Overhead", value: 9, color: "#94A3B8" },
];
const BOQ = [
  { i: "Foundation", q: 450, u: "m³", rate: 5800, bud: 26.1, act: 27.4 },
  { i: "Structure", q: 1200, u: "m³", rate: 6200, bud: 74.4, act: 72.8 },
  { i: "Brickwork", q: 3800, u: "m²", rate: 850, bud: 32.3, act: 33.1 },
  { i: "Plastering", q: 4200, u: "m²", rate: 420, bud: 17.6, act: 18.9 },
  { i: "Flooring", q: 2800, u: "m²", rate: 1200, bud: 33.6, act: 32.4 },
  { i: "Plumbing", q: 1, u: "LS", rate: 1800000, bud: 18.0, act: 19.5 },
  { i: "Electrical", q: 1, u: "LS", rate: 2200000, bud: 22.0, act: 21.4 },
  { i: "Finishing", q: 1, u: "LS", rate: 3400000, bud: 34.0, act: 35.2 },
  { i: "External Works", q: 1, u: "LS", rate: 850000, bud: 8.5, act: 8.1 },
];

const SUBCONS = [
  { name: "Krishna Constructions", pan: "AABCK1234K", amt: 45, rate: 1, tds: 0.45 },
  { name: "Ravi Steel Works", pan: "AAECR5678L", amt: 28, rate: 1, tds: 0.28 },
  { name: "Sai Electricals", pan: "AACCS9012M", amt: 12, rate: 2, tds: 0.24 },
  { name: "Balaji Plumbers", pan: "AADFB3456N", amt: 8, rate: 2, tds: 0.16 },
  { name: "Lakshmi Painters", pan: "AAEEL7890P", amt: 5, rate: 1, tds: 0.05 },
];

const REPORTS = [
  { id: "project-pl", label: "Project-wise P&L", icon: FileText },
  { id: "consolidated-pl", label: "Consolidated P&L", icon: FileText },
  { id: "balance-sheet", label: "Balance Sheet", icon: FileText },
  { id: "cash-flow", label: "Cash Flow Statement", icon: FileText },
  { id: "gst-summary", label: "GST Summary Report", icon: FileText },
  { id: "tds-certificates", label: "TDS Certificates", icon: FileText },
  { id: "boq-actual", label: "BOQ vs Actual", icon: FileText },
  { id: "board-summary", label: "Board Executive Summary", icon: FileText },
  { id: "rera-qpr", label: "RERA QPR Report", icon: FileText },
];

const StatusBadge = ({ s }) => s === "delayed"
  ? <Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100">Delayed</Badge>
  : <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100">On Track</Badge>;

function Section({ title, kicker, children }) {
  return (
    <div className="space-y-6 fade-up">
      <div>
        <div className="text-label text-slate-500">{kicker}</div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900 mt-1">{title}</h1>
      </div>
      {children}
    </div>
  );
}

function Dashboard() {
  const revCost = PROJECTS.map(p => ({ name: p.name.split(" ")[0], revenue: p.revenue, cost: p.cost }));
  return (
    <Section kicker="ConstructionCFO" title="CFO Dashboard">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {KPIS.map((k, i) => (
          <div key={i} data-testid={`c-kpi-${i}`} className={`p-5 bg-white border rounded-sm ${k.warn ? "border-red-200" : "border-slate-200"}`}>
            <div className="text-xs uppercase tracking-wider text-slate-500 font-semibold">{k.l}</div>
            <div className={`mt-2 font-heading font-bold text-2xl ${k.warn ? "text-red-600" : "text-slate-900"}`}>{k.v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Revenue vs Cost (Project-wise) — ₹ Cr</h3>
          <ResponsiveContainer width="100%" height={260}><BarChart data={revCost}><CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="name" tick={{fontSize:11}} /><YAxis tick={{fontSize:11}} /><Tooltip /><Legend wrapperStyle={{fontSize:12}} /><Bar dataKey="revenue" fill="#2563EB" name="Revenue" /><Bar dataKey="cost" fill="#94A3B8" name="Cost" /></BarChart></ResponsiveContainer>
        </Card>
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Monthly Cash Flow — ₹ Cr</h3>
          <ResponsiveContainer width="100%" height={260}><LineChart data={CASHFLOW}><CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="m" tick={{fontSize:11}} /><YAxis tick={{fontSize:11}} /><Tooltip /><Legend wrapperStyle={{fontSize:12}} /><Line type="monotone" dataKey="in" stroke="#10B981" strokeWidth={2} name="Inflow" /><Line type="monotone" dataKey="out" stroke="#EF4444" strokeWidth={2} name="Outflow" /></LineChart></ResponsiveContainer>
        </Card>
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Budget vs Actual — ₹ L</h3>
          <ResponsiveContainer width="100%" height={260}><BarChart data={BOQ.slice(0,6).map(b=>({name:b.i,budget:b.bud,actual:b.act}))}><CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="name" tick={{fontSize:10}} /><YAxis tick={{fontSize:11}} /><Tooltip /><Legend wrapperStyle={{fontSize:12}} /><Bar dataKey="budget" fill="#94A3B8" name="Budget" /><Bar dataKey="actual" fill="#2563EB" name="Actual" /></BarChart></ResponsiveContainer>
        </Card>
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Project Completion %</h3>
          <div className="space-y-3 mt-4">{PROJECTS.map(p => (
            <div key={p.id}><div className="flex justify-between text-sm mb-1"><span className="text-slate-700">{p.name}</span><span className="font-medium text-slate-900">{p.completion}%</span></div><Progress value={p.completion} className="h-2" /></div>
          ))}</div>
        </Card>
      </div>

      <Card className="p-5"><h3 className="font-heading font-bold mb-3">Active Alerts</h3>
        <div className="space-y-2">{ALERTS.map((a,i) => (
          <div key={i} className={`p-3 border rounded-sm flex items-start gap-3 ${a.cls}`}>
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div><span className="text-[10px] font-bold tracking-wider mr-2">{a.label}</span><span className="text-sm">{a.msg}</span></div>
          </div>
        ))}</div>
      </Card>
    </Section>
  );
}

function ProjectTracker() {
  const [sel, setSel] = useState(null);
  const p = sel ? PROJECTS.find(x => x.id === sel) : null;
  if (p) return (
    <Section kicker="ConstructionCFO · Project" title={p.name}>
      <Button variant="outline" onClick={() => setSel(null)}>← Back to all projects</Button>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[["Contract", `₹${p.value} Cr`], ["Revenue", `₹${p.revenue} Cr`], ["Cost", `₹${p.cost} Cr`], ["Margin", `${p.margin}%`]].map(([l,v],i)=>(
          <div key={i} className="p-4 bg-white border border-slate-200 rounded-sm"><div className="text-xs text-slate-500">{l}</div><div className="mt-1 font-heading font-bold text-xl text-slate-900">{v}</div></div>
        ))}
      </div>
      <Card className="p-5"><h3 className="font-heading font-bold mb-3">Bill of Quantities (BOQ)</h3>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200"><th className="text-left py-2 px-2">Item</th><th className="text-right py-2 px-2">Qty</th><th className="text-left py-2 px-2">Unit</th><th className="text-right py-2 px-2">Rate ₹</th><th className="text-right py-2 px-2">Budget ₹L</th><th className="text-right py-2 px-2">Actual ₹L</th><th className="text-right py-2 px-2">Variance</th></tr></thead>
          <tbody>{BOQ.map((b,i)=>{const v=b.act-b.bud;return(
            <tr key={i} className="border-b border-slate-100"><td className="py-2 px-2">{b.i}</td><td className="text-right">{b.q}</td><td>{b.u}</td><td className="text-right">{b.rate.toLocaleString('en-IN')}</td><td className="text-right">{b.bud.toFixed(1)}</td><td className="text-right">{b.act.toFixed(1)}</td><td className={`text-right font-medium ${v>0?"text-red-600":"text-emerald-600"}`}>{v>0?"+":""}{v.toFixed(1)}</td></tr>
          )})}</tbody></table></div>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Cost Breakdown</h3>
          <ResponsiveContainer width="100%" height={220}><PieChart><Pie data={COST_MIX} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>{COST_MIX.map((e,i)=><Cell key={i} fill={e.color} />)}</Pie><Tooltip /><Legend wrapperStyle={{fontSize:12}} /></PieChart></ResponsiveContainer>
        </Card>
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">WIP Position</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between p-2 border-b border-slate-100"><span className="text-slate-600">Contract value</span><span className="font-medium">₹{p.value} Cr</span></div>
            <div className="flex justify-between p-2 border-b border-slate-100"><span className="text-slate-600">Revenue recognised</span><span className="font-medium">₹{p.revenue} Cr</span></div>
            <div className="flex justify-between p-2 border-b border-slate-100"><span className="text-slate-600">Billings to date</span><span className="font-medium">₹{(p.revenue*0.92).toFixed(2)} Cr</span></div>
            <div className="flex justify-between p-2"><span className="text-slate-600">Contract asset (underbilling)</span><span className="font-medium text-blue-600">₹{(p.revenue*0.08).toFixed(2)} Cr</span></div>
          </div>
        </Card>
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Variation Orders</h3>
          <table className="w-full text-sm"><thead><tr className="text-xs uppercase tracking-wider text-slate-500 border-b"><th className="text-left py-2">VO#</th><th className="text-left py-2">Description</th><th className="text-right py-2">Amount</th><th className="py-2">Status</th></tr></thead><tbody>
          {[["VO-01","Extra columns basement","₹4.2L","Approved"],["VO-02","Facade design change","₹18.5L","Pending"],["VO-03","Additional MEP work","₹8.1L","Approved"]].map(([n,d,a,s],i)=>(<tr key={i} className="border-b border-slate-100"><td className="py-2 font-mono">{n}</td><td>{d}</td><td className="text-right">{a}</td><td><Badge className={s==="Approved"?"bg-emerald-100 text-emerald-700":s==="Pending"?"bg-amber-100 text-amber-700":"bg-red-100 text-red-700"}>{s}</Badge></td></tr>))}
          </tbody></table>
        </Card>
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Retention & Payment Certificates</h3>
          <div className="grid grid-cols-3 gap-2 mb-4">
            {[["Held","₹32L"],["Released","₹18L"],["Balance","₹14L"]].map(([l,v],i)=>(<div key={i} className="p-3 bg-slate-50 border border-slate-200 rounded-sm"><div className="text-xs text-slate-500">{l}</div><div className="font-heading font-bold">{v}</div></div>))}
          </div>
          <table className="w-full text-sm"><thead><tr className="text-xs uppercase tracking-wider text-slate-500 border-b"><th className="text-left py-1">Cert#</th><th className="text-left py-1">Date</th><th className="text-right py-1">Certified</th><th className="text-right py-1">Paid</th></tr></thead>
          <tbody>{[["PC-01","15 Mar","₹1.2 Cr","₹1.1 Cr"],["PC-02","20 May","₹1.8 Cr","₹1.6 Cr"],["PC-03","10 Jul","₹1.5 Cr","₹0.9 Cr"]].map(([n,d,c,p],i)=>(<tr key={i} className="border-b border-slate-100"><td className="py-1 font-mono">{n}</td><td>{d}</td><td className="text-right">{c}</td><td className="text-right">{p}</td></tr>))}</tbody></table>
        </Card>
      </div>
      <Card className="p-5"><h3 className="font-heading font-bold mb-3">Milestone Timeline</h3>
        <div className="flex justify-between items-center gap-2 flex-wrap">
          {["Foundation","Structure","Brickwork","MEP","Finishing","Handover"].map((m,i)=>{const done=(i/5)*100 <= p.completion;return(
            <div key={i} className="flex-1 min-w-[100px] text-center">
              <div className={`w-8 h-8 mx-auto rounded-full grid place-items-center text-xs font-bold ${done?"bg-blue-600 text-white":"bg-slate-200 text-slate-500"}`}>{i+1}</div>
              <div className="text-xs mt-2 text-slate-700">{m}</div>
              <div className="text-[10px] text-slate-400">{((i+1)*16.6).toFixed(0)}%</div>
            </div>
          )})}
        </div>
      </Card>
    </Section>
  );
  return (
    <Section kicker="ConstructionCFO" title="Project Tracker">
      <div className="bg-white border border-slate-200 rounded-sm overflow-hidden"><table className="w-full text-sm"><thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-3 px-4">Project</th><th className="text-left py-3 px-4">Location · Type</th><th className="text-right py-3 px-4">Value</th><th className="text-left py-3 px-4">Timeline</th><th className="text-left py-3 px-4">Completion</th><th className="text-left py-3 px-4">Status</th><th className="text-right py-3 px-4">Margin</th></tr></thead>
      <tbody>{PROJECTS.map(p=>(
        <tr key={p.id} data-testid={`c-project-${p.id}`} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={()=>setSel(p.id)}>
          <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
          <td className="py-3 px-4 text-slate-600 text-xs">{p.city} · {p.type}</td>
          <td className="py-3 px-4 text-right font-medium">₹{p.value} Cr</td>
          <td className="py-3 px-4 text-xs text-slate-600">{p.start} → {p.end}</td>
          <td className="py-3 px-4 w-32"><Progress value={p.completion} className="h-1.5" /><span className="text-xs text-slate-500">{p.completion}%</span></td>
          <td className="py-3 px-4"><StatusBadge s={p.status} /></td>
          <td className="py-3 px-4 text-right font-medium">{p.margin}%</td>
        </tr>
      ))}</tbody></table></div>
    </Section>
  );
}

function Finance() {
  return (
    <Section kicker="ConstructionCFO" title="Finance & Accounts">
      <Tabs defaultValue="pl">
        <TabsList><TabsTrigger value="pl">P&L Statement</TabsTrigger><TabsTrigger value="gst">GST Tracker</TabsTrigger><TabsTrigger value="tds">TDS on Subcontractors</TabsTrigger><TabsTrigger value="ap">AP / Vendor Payments</TabsTrigger></TabsList>
        <TabsContent value="pl" className="mt-4">
          <Card className="p-5 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Line Item</th>{PROJECTS.map(p=><th key={p.id} className="text-right py-2 px-2">{p.name.split(" ")[0]}</th>)}<th className="text-right py-2 px-2 bg-slate-50">Consolidated</th></tr></thead>
          <tbody>{[
            ["Gross Contract Revenue", PROJECTS.map(p=>p.value), 47.5],
            ["Revenue Recognised (POC)", PROJECTS.map(p=>p.revenue), 28.2],
            ["Material Cost", [2.6,2.75,2.79,0.59,0.17], 8.9],
            ["Labour Cost", [1.62,1.71,1.74,0.36,0.11], 5.5],
            ["Subcontractor Cost", [1.04,1.10,1.12,0.23,0.07], 3.6],
            ["Equipment Cost", [0.52,0.55,0.55,0.12,0.03], 1.8],
            ["Gross Profit", [1.45,1.53,1.46,0.21,0.01], 4.6],
            ["Gross Margin %", ["20%","20.2%","19%","13.9%","2.6%"], "19.2%"],
            ["Admin Overhead", [0.36,0.38,0.38,0.08,0.02], 1.2],
            ["EBITDA", [1.09,1.15,1.08,0.13,-0.01], 3.4],
            ["EBIT", [0.94,0.98,0.90,0.09,-0.03], 2.9],
          ].map(([label,vals,cons],i)=>(<tr key={i} className="border-b border-slate-100"><td className="py-2 text-slate-700">{label}</td>{vals.map((v,j)=><td key={j} className="text-right px-2">{typeof v==='number'?`₹${v.toFixed(2)}`:v}</td>)}<td className="text-right px-2 bg-slate-50 font-semibold">{typeof cons==='number'?`₹${cons.toFixed(2)} Cr`:cons}</td></tr>))}</tbody></table></Card>
        </TabsContent>
        <TabsContent value="gst" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
            {[["GST Collected","₹18.4L"],["Input Credit","₹6.2L"],["Net Payable","₹12.2L"],["Filing Due","20 Jul 2026"]].map(([l,v],i)=>(<div key={i} className="p-4 bg-white border border-slate-200 rounded-sm"><div className="text-xs text-slate-500">{l}</div><div className="font-heading font-bold text-lg mt-1">{v}</div></div>))}
          </div>
          <Card className="p-5 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Project</th><th className="text-left py-2">Inv#</th><th className="text-right py-2">Taxable</th><th className="text-right py-2">GST 18%</th><th className="text-right py-2">Total</th><th className="py-2">GSTR-1</th><th className="py-2">GSTR-3B</th></tr></thead>
          <tbody>{PROJECTS.map((p,i)=>(<tr key={i} className="border-b border-slate-100"><td className="py-2">{p.name}</td><td className="font-mono text-xs">INV-{2600+i}</td><td className="text-right">₹{(p.revenue*10).toFixed(1)}L</td><td className="text-right">₹{(p.revenue*1.8).toFixed(1)}L</td><td className="text-right">₹{(p.revenue*11.8).toFixed(1)}L</td><td><Badge className="bg-emerald-100 text-emerald-700">Filed</Badge></td><td><Badge className={i<3?"bg-emerald-100 text-emerald-700":"bg-amber-100 text-amber-700"}>{i<3?"Filed":"Pending"}</Badge></td></tr>))}</tbody></table></Card>
        </TabsContent>
        <TabsContent value="tds" className="mt-4">
          <Card className="p-5 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Subcontractor</th><th className="text-left py-2">PAN</th><th className="text-right py-2">Payment</th><th className="text-right py-2">Rate</th><th className="text-right py-2">TDS</th><th className="text-right py-2">Deposited</th><th className="py-2">Form 26Q</th></tr></thead>
          <tbody>{SUBCONS.map((s,i)=>(<tr key={i} className="border-b border-slate-100"><td className="py-2">{s.name}</td><td className="font-mono text-xs">{s.pan}</td><td className="text-right">₹{s.amt}L</td><td className="text-right">{s.rate}%</td><td className="text-right font-medium">₹{(s.tds*100).toFixed(0)}K</td><td className="text-right text-emerald-600">₹{(s.tds*100).toFixed(0)}K</td><td><Badge className="bg-emerald-100 text-emerald-700">Filed</Badge></td></tr>))}</tbody></table></Card>
        </TabsContent>
        <TabsContent value="ap" className="mt-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            {[["Current","₹42L","emerald"],["30 days","₹18L","amber"],["60 days","₹8L","orange"],["90+ days","₹3.2L","red"]].map(([l,v,c],i)=>(<div key={i} className={`p-4 bg-white border border-${c}-200 rounded-sm`}><div className="text-xs text-slate-500">{l}</div><div className={`font-heading font-bold text-lg mt-1 text-${c}-700`}>{v}</div></div>))}
          </div>
          <Card className="p-5 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Vendor</th><th className="text-left py-2">Inv#</th><th className="text-right py-2">Amount</th><th className="text-left py-2">Due</th><th className="py-2">Status</th><th className="text-right py-2">Overdue</th></tr></thead>
          <tbody>{SUBCONS.map((s,i)=>{const od=[0,12,45,68,3][i];return(<tr key={i} className="border-b border-slate-100"><td className="py-2">{s.name}</td><td className="font-mono text-xs">V-{4200+i}</td><td className="text-right">₹{s.amt}L</td><td>{["10 Jul","28 Jun","15 May","22 Apr","20 Jul"][i]}</td><td><Badge className={od===0?"bg-emerald-100 text-emerald-700":od<30?"bg-amber-100 text-amber-700":"bg-red-100 text-red-700"}>{od===0?"Current":od+"d"}</Badge></td><td className="text-right">{od>0?od+" days":"—"}</td></tr>)})}</tbody></table></Card>
        </TabsContent>
      </Tabs>
    </Section>
  );
}

function Operations() {
  const MATERIALS = [["Cement","MT",850,820,780,7200,7350,2,3.5],["Steel","MT",120,118,110,62000,64500,4,2.1],["Sand","cft",4500,4400,4200,45,48,6.7,1.8],["Aggregate","cft",3800,3750,3600,52,54,3.8,2.2],["Bricks","nos",180000,175000,170000,8.5,8.8,3.5,1.5],["Plumbing","LS",1,1,0.9,180000,195000,8.3,4.2],["Electrical","LS",1,1,0.95,220000,215000,-2.3,1.8]];
  const LABOUR = [["Mason","Sunrise",18,850,220],["Carpenter","Techpark",12,900,180],["Plumber","Greenvalley",8,750,150],["Electrician","Highway",6,950,120],["Painter","Sunrise",14,650,90],["Helper","Techpark",32,450,220]];
  const EQUIP = [["Tower Crane","Hired","Techpark",8500,180,68,"On track"],["JCB Excavator","Own","Sunrise","—",145,82,"On track"],["Concrete Mixer","Own","Greenvalley","—",210,91,"Overdue"],["Scaffolding","Hired","Highway",1200,95,55,"Warn"],["Generator","Own","Smartcity","—",68,45,"Warn"]];
  return (
    <Section kicker="ConstructionCFO" title="Construction Operations">
      <Tabs defaultValue="mat">
        <TabsList><TabsTrigger value="mat"><Package className="w-3.5 h-3.5 mr-1.5" />Material</TabsTrigger><TabsTrigger value="lab"><Users className="w-3.5 h-3.5 mr-1.5" />Labour</TabsTrigger><TabsTrigger value="sub"><HardHat className="w-3.5 h-3.5 mr-1.5" />Subcontractor</TabsTrigger><TabsTrigger value="eq"><Truck className="w-3.5 h-3.5 mr-1.5" />Equipment</TabsTrigger></TabsList>
        <TabsContent value="mat"><Card className="p-5 mt-4 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Material</th><th>Unit</th><th className="text-right">Ordered</th><th className="text-right">Received</th><th className="text-right">Consumed</th><th className="text-right">Std Rate</th><th className="text-right">Act Rate</th><th className="text-right">Var%</th><th className="text-right">Wastage%</th></tr></thead><tbody>{MATERIALS.map((r,i)=>{const rv=r[7],w=r[8];return(<tr key={i} className={`border-b border-slate-100 ${rv>10||w>5?"bg-amber-50":""}`}><td className="py-2">{r[0]}</td><td>{r[1]}</td><td className="text-right">{r[2]}</td><td className="text-right">{r[3]}</td><td className="text-right">{r[4]}</td><td className="text-right">₹{r[5].toLocaleString('en-IN')}</td><td className="text-right">₹{r[6].toLocaleString('en-IN')}</td><td className={`text-right font-medium ${rv>10?"text-red-600":rv>0?"text-amber-600":"text-emerald-600"}`}>{rv>0?"+":""}{rv}%</td><td className={`text-right font-medium ${w>5?"text-red-600":"text-slate-700"}`}>{w}%</td></tr>)})}</tbody></table></Card></TabsContent>
        <TabsContent value="lab"><Card className="p-5 mt-4 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Trade</th><th>Project</th><th className="text-right">Headcount</th><th className="text-right">Daily Rate</th><th className="text-right">Days</th><th className="text-right">Total Cost</th><th className="text-right">Productivity</th></tr></thead><tbody>{LABOUR.map((r,i)=>{const prod=[92,88,72,95,80,65][i];return(<tr key={i} className="border-b border-slate-100"><td className="py-2">{r[0]}</td><td>{r[1]}</td><td className="text-right">{r[2]}</td><td className="text-right">₹{r[3]}</td><td className="text-right">{r[4]}</td><td className="text-right font-medium">₹{((r[2]*r[3]*r[4])/100000).toFixed(2)}L</td><td className="text-right"><Badge className={prod>90?"bg-emerald-100 text-emerald-700":prod>=75?"bg-amber-100 text-amber-700":"bg-red-100 text-red-700"}>{prod}%</Badge></td></tr>)})}</tbody></table></Card></TabsContent>
        <TabsContent value="sub"><Card className="p-5 mt-4 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Subcontractor</th><th>Work Package</th><th className="text-right">Contract</th><th className="text-right">Done%</th><th className="text-right">Billed</th><th className="text-right">Paid</th><th className="text-right">Retention</th><th>TDS</th><th>Rating</th></tr></thead><tbody>{SUBCONS.map((s,i)=>{const done=[85,70,55,90,40][i];const rating=[5,4,3,5,4][i];return(<tr key={i} className="border-b border-slate-100"><td className="py-2">{s.name}</td><td className="text-xs">{["Structural","Steel & Rebar","MEP-Electrical","Plumbing","Painting"][i]}</td><td className="text-right">₹{s.amt}L</td><td className="text-right">{done}%</td><td className="text-right">₹{(s.amt*done/100).toFixed(1)}L</td><td className="text-right">₹{(s.amt*done*0.9/100).toFixed(1)}L</td><td className="text-right">₹{(s.amt*done*0.05/100).toFixed(2)}L</td><td><Badge className="bg-emerald-100 text-emerald-700">Filed</Badge></td><td>{"★".repeat(rating)}<span className="text-slate-300">{"★".repeat(5-rating)}</span></td></tr>)})}</tbody></table></Card></TabsContent>
        <TabsContent value="eq"><Card className="p-5 mt-4 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Equipment</th><th>Type</th><th>Project</th><th className="text-right">Rate/day</th><th className="text-right">Days</th><th className="text-right">Total</th><th className="text-right">Utilisation</th><th>Maintenance</th></tr></thead><tbody>{EQUIP.map((r,i)=>(<tr key={i} className={`border-b border-slate-100 ${r[5]<60||r[6]==="Overdue"?"bg-amber-50":""}`}><td className="py-2">{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td className="text-right">{typeof r[3]==='number'?`₹${r[3].toLocaleString('en-IN')}`:r[3]}</td><td className="text-right">{r[4]}</td><td className="text-right font-medium">₹{typeof r[3]==='number'?((r[3]*r[4])/100000).toFixed(2)+"L":"—"}</td><td className={`text-right font-medium ${r[5]<60?"text-red-600":"text-slate-900"}`}>{r[5]}%</td><td><Badge className={r[6]==="On track"?"bg-emerald-100 text-emerald-700":r[6]==="Warn"?"bg-amber-100 text-amber-700":"bg-red-100 text-red-700"}>{r[6]}</Badge></td></tr>))}</tbody></table></Card></TabsContent>
      </Tabs>
    </Section>
  );
}

function Receivables() {
  const MILES = PROJECTS.flatMap(p => [
    { pr: p.name, m: "Booking (10%)", trig: 10, due: p.value*0.10, inv: p.value*0.10, rec: p.value*0.10, over: 0 },
    { pr: p.name, m: "Foundation (30%)", trig: 30, due: p.value*0.30, inv: p.value*0.30, rec: p.value*0.28, over: 0 },
    { pr: p.name, m: "Structure (40%)", trig: 40, due: p.value*0.40, inv: p.value*0.30, rec: p.value*0.20, over: p.status==="delayed"?18:0 },
  ]);
  const AGE = [{n:"Current",v:4.2},{n:"30-60d",v:2.8},{n:"60-90d",v:1.1},{n:"90+d",v:0.5}];
  return (
    <Section kicker="ConstructionCFO" title="Receivables & Collections">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[["Total Billed","₹29.6 Cr"],["Total Collected","₹21.0 Cr"],["Outstanding","₹8.6 Cr"],["Collection Efficiency","70.9%"]].map(([l,v],i)=>(<div key={i} className="p-4 bg-white border border-slate-200 rounded-sm"><div className="text-xs text-slate-500">{l}</div><div className="font-heading font-bold text-xl mt-1">{v}</div></div>))}
      </div>
      <Card className="p-5"><h3 className="font-heading font-bold mb-3">Payment Milestone Tracker</h3>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs uppercase tracking-wider text-slate-500"><th className="text-left py-2">Project</th><th className="text-left py-2">Milestone</th><th className="text-right py-2">Trig%</th><th className="text-right py-2">Due</th><th className="text-right py-2">Invoiced</th><th className="text-right py-2">Received</th><th className="text-right py-2">Balance</th><th className="text-right py-2">Overdue</th></tr></thead>
        <tbody>{MILES.map((m,i)=>(<tr key={i} className={`border-b border-slate-100 ${m.over>0?"bg-red-50":""}`}><td className="py-2">{m.pr}</td><td>{m.m}</td><td className="text-right">{m.trig}%</td><td className="text-right">₹{m.due.toFixed(2)}Cr</td><td className="text-right">₹{m.inv.toFixed(2)}Cr</td><td className="text-right">₹{m.rec.toFixed(2)}Cr</td><td className="text-right font-medium">₹{(m.inv-m.rec).toFixed(2)}Cr</td><td className={`text-right font-medium ${m.over>0?"text-red-600":"text-slate-400"}`}>{m.over>0?m.over+"d":"—"}</td></tr>))}</tbody></table></div>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">AR Aging (₹ Cr)</h3>
          <ResponsiveContainer width="100%" height={220}><BarChart data={AGE}><CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="n" tick={{fontSize:11}} /><YAxis tick={{fontSize:11}} /><Tooltip /><Bar dataKey="v" fill="#2563EB" /></BarChart></ResponsiveContainer>
        </Card>
        <Card className="p-5"><h3 className="font-heading font-bold mb-3">Top Overdue Clients</h3>
          {[["Sunrise Buyer A","+91 98XXX45678","₹32L","45d"],["Techpark Tenant B","+91 91XXX22334","₹28L","32d"],["Greenvalley Buyer C","+91 96XXX11223","₹18L","18d"]].map(([n,ph,a,d],i)=>(
            <div key={i} className="flex items-center justify-between p-3 border border-slate-200 rounded-sm mb-2"><div><div className="font-medium text-sm">{n}</div><div className="text-xs text-slate-500">{ph} · {a} overdue {d}</div></div>
              <Button size="sm" variant="outline" className="text-emerald-700 border-emerald-300 hover:bg-emerald-50" onClick={()=>toast.success("WhatsApp follow-up queued")}><MessageCircle className="w-3.5 h-3.5 mr-1" />Follow up</Button>
            </div>
          ))}
        </Card>
      </div>
    </Section>
  );
}

function Reports() {
  const download = async (id, label) => {
    try {
      const token = localStorage.getItem("rera_token");
      const r = await fetch(`${API}/construction/report/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const blob = await r.blob(); const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `Gnanova_${id}.pdf`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      toast.success(`${label} downloaded`);
    } catch (e) { toast.error(e.message); }
  };
  return (
    <Section kicker="ConstructionCFO" title="Reports & Compliance">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {REPORTS.map(r => (
          <div key={r.id} className="p-6 bg-white border border-slate-200 rounded-sm hover:border-slate-400 transition-colors">
            <r.icon className="w-6 h-6 text-blue-600 mb-3" />
            <h3 className="font-heading font-bold text-slate-900">{r.label}</h3>
            <p className="text-xs text-slate-500 mt-1">1-page demo PDF with summary snapshot and "DEMO — NOT FOR FILING" watermark.</p>
            <Button data-testid={`report-${r.id}`} size="sm" variant="outline" className="mt-4" onClick={() => download(r.id, r.label)}><Download className="w-3.5 h-3.5 mr-1.5" />Download</Button>
          </div>
        ))}
      </div>
    </Section>
  );
}

const VIEWS = { dashboard: Dashboard, projects: ProjectTracker, finance: Finance, operations: Operations, receivables: Receivables, reports: Reports };

export default function ConstructionCFO() {
  const { view } = useParams();
  const Comp = VIEWS[view];
  if (!Comp) return <Navigate to="/app/construction/dashboard" replace />;
  return <Comp />;
}
