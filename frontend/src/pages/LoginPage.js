import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const nav = useNavigate();
  const { login, user } = useAuth();
  const [email, setEmail] = useState("cfo@rera-os.com");
  const [password, setPassword] = useState("demo1234");
  const [loading, setLoading] = useState(false);
  const [demoUsers, setDemoUsers] = useState([]);

  useEffect(() => {
    if (user) nav("/app/dashboard");
    api.get("/auth/demo-users").then(r => setDemoUsers(r.data)).catch(() => {});
  }, [user, nav]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      toast.success("Welcome back");
      nav("/app/dashboard");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2">
      {/* left: brand panel */}
      <div className="relative hidden lg:flex flex-col justify-between dark-mesh text-white p-12 overflow-hidden">
        <div className="absolute inset-0 opacity-[0.08] pointer-events-none" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
        <div className="relative flex items-center gap-2">
          <div className="w-8 h-8 rounded-sm bg-white grid place-items-center">
            <ShieldCheck className="w-4 h-4 text-slate-900" />
          </div>
          <span className="font-heading font-bold text-lg">Gnanova RERA OS</span>
        </div>
        <div>
          <h2 className="font-heading text-4xl font-black tracking-tighter leading-tight">
            Real-time compliance.<br />Board-ready dashboards.
          </h2>
          <p className="mt-6 text-slate-300 max-w-md">
            One OS for escrow, GST/TDS, QPR, and every rupee that flows through your projects.
          </p>
        </div>
        <div className="relative text-xs text-slate-400">© {new Date().getFullYear()} Gnanova AI</div>
      </div>

      {/* right: form */}
      <div className="relative flex items-center justify-center p-8 hero-mesh overflow-hidden">
        <div className="absolute inset-0 grid-bg grid-fade pointer-events-none" />
        <div className="relative w-full max-w-md">
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-8 h-8 rounded-sm bg-slate-900 grid place-items-center">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <span className="font-heading font-bold text-lg">Gnanova RERA OS</span>
          </div>
          <h1 className="font-heading text-3xl font-black tracking-tight text-slate-900">Sign in</h1>
          <p className="mt-2 text-slate-500">Access your compliance OS.</p>

          <form onSubmit={submit} className="mt-8 space-y-5" data-testid="login-form">
            <div>
              <Label htmlFor="email">Work email</Label>
              <Input id="email" data-testid="login-email" type="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-1.5" required />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" data-testid="login-password" type="password" value={password} onChange={e => setPassword(e.target.value)} className="mt-1.5" required />
            </div>
            <Button data-testid="login-submit" type="submit" disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700 text-white h-11">
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <div className="mt-10 border-t border-slate-200 pt-6">
            <div className="text-label text-slate-500 mb-3">Demo accounts</div>
            <div className="grid grid-cols-1 gap-2">
              {demoUsers.map(u => (
                <button
                  key={u.email}
                  data-testid={`demo-user-${u.role}`}
                  type="button"
                  onClick={() => { setEmail(u.email); setPassword(u.password); }}
                  className="flex items-center justify-between p-3 border border-slate-200 hover:border-slate-400 rounded-md text-sm text-left transition-colors"
                >
                  <div>
                    <div className="font-medium text-slate-900 capitalize">{u.role}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </div>
                  <span className="text-xs text-blue-600">Use →</span>
                </button>
              ))}
            </div>
            <div className="mt-4 text-xs text-slate-500">All demo passwords: <span className="font-mono text-slate-700">demo1234</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
