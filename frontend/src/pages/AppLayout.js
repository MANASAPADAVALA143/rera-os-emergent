import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  LayoutDashboard, Wallet, ShieldCheck, Home, Settings as SettingsIcon,
  Bot, LogOut, Menu, User as UserIcon, HardHat, ChevronRight, FileBarChart,
} from "lucide-react";
import AIChatPanel from "@/components/AIChatPanel";

const NAV = [
  { to: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["admin","cfo","accounts","compliance","sales"] },
  { to: "/app/accounts", label: "Accounts", icon: Wallet, roles: ["admin","cfo","accounts"] },
  { to: "/app/compliance", label: "Compliance", icon: ShieldCheck, roles: ["admin","cfo","compliance"] },
  { to: "/app/sales", label: "Sales & Bookings", icon: Home, roles: ["admin","cfo","sales"] },
  { to: "/app/ifrs16", label: "IFRS 16 Leases", icon: FileBarChart, roles: ["admin","cfo","accounts","compliance"] },
  { to: "/app/settings", label: "Settings", icon: SettingsIcon, roles: ["admin"] },
];

const CCFO_NAV = [
  { to: "/app/construction/dashboard", label: "CFO Dashboard", roles: ["admin","cfo","accounts","compliance","sales"] },
  { to: "/app/construction/projects", label: "Project Tracker", roles: ["admin","cfo","compliance"] },
  { to: "/app/construction/finance", label: "Finance & Accounts", roles: ["admin","cfo","accounts"] },
  { to: "/app/construction/operations", label: "Operations", roles: ["admin","cfo","compliance"] },
  { to: "/app/construction/receivables", label: "Receivables", roles: ["admin","cfo","accounts","sales"] },
  { to: "/app/construction/reports", label: "Reports", roles: ["admin","cfo","accounts","compliance"] },
];

function Sidebar({ user, onNavigate }) {
  const links = NAV.filter(n => n.roles.includes(user?.role));
  const ccfoLinks = CCFO_NAV.filter(n => n.roles.includes(user?.role));
  const [ccfoOpen, setCcfoOpen] = useState(true);
  return (
    <div className="h-full flex flex-col bg-slate-900 text-slate-300 w-64">
      <div className="p-6 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-sm bg-white grid place-items-center">
            <ShieldCheck className="w-4 h-4 text-slate-900" />
          </div>
          <span className="font-heading font-bold text-white text-lg">Gnanova RERA OS</span>
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {links.map(l => (
          <NavLink
            key={l.to}
            to={l.to}
            data-testid={`sidebar-${l.label.toLowerCase().replace(/[^a-z]+/g,'-')}`}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm transition-colors ${
                isActive ? "bg-slate-800 text-white border-l-4 border-blue-500 pl-2" : "hover:bg-slate-800/60 hover:text-white"
              }`
            }
          >
            <l.icon className="w-4 h-4" /> {l.label}
          </NavLink>
        ))}
        {ccfoLinks.length > 0 && (
          <div className="pt-3 mt-3 border-t border-slate-800">
            <button data-testid="sidebar-ccfo-toggle" onClick={() => setCcfoOpen(!ccfoOpen)} className="w-full flex items-center gap-2 px-3 py-2 text-xs uppercase tracking-wider text-slate-400 hover:text-white">
              <HardHat className="w-3.5 h-3.5" />
              ConstructionCFO
              <ChevronRight className={`w-3.5 h-3.5 ml-auto transition-transform ${ccfoOpen ? "rotate-90" : ""}`} />
            </button>
            {ccfoOpen && (
              <div className="mt-1 space-y-0.5">
                {ccfoLinks.map(l => (
                  <NavLink key={l.to} to={l.to} onClick={onNavigate}
                    data-testid={`sidebar-ccfo-${l.label.toLowerCase().replace(/[^a-z]+/g,'-')}`}
                    className={({ isActive }) =>
                      `flex items-center gap-2 pl-9 pr-3 py-2 rounded-sm text-sm transition-colors ${
                        isActive ? "bg-slate-800 text-white border-l-4 border-orange-400 pl-8" : "hover:bg-slate-800/60 hover:text-white"
                      }`
                    }>
                    {l.label}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        )}
      </nav>
      <div className="p-4 border-t border-slate-800 text-xs text-slate-500">
        Signed in as <span className="text-slate-300 capitalize">{user?.role}</span>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [chatOpen, setChatOpen] = useState(false);

  const handleLogout = () => { logout(); nav("/"); };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* desktop sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen">
        <Sidebar user={user} />
      </aside>

      {/* main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* topbar */}
        <header className="sticky top-0 z-40 h-16 bg-white/90 backdrop-blur-xl border-b border-slate-200 flex items-center justify-between px-4 lg:px-8">
          <div className="flex items-center gap-3">
            {/* mobile menu */}
            <Sheet>
              <SheetTrigger asChild className="lg:hidden">
                <Button data-testid="mobile-menu-btn" variant="ghost" size="icon"><Menu className="w-5 h-5" /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-64 bg-slate-900 border-slate-800">
                <Sidebar user={user} />
              </SheetContent>
            </Sheet>
            <div className="font-heading text-sm text-slate-500">Finance & Compliance OS</div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              data-testid="ai-chat-toggle"
              onClick={() => setChatOpen(true)}
              variant="outline"
              className="border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              <Bot className="w-4 h-4 mr-2" /> <span className="hidden sm:inline">Ask Copilot</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button data-testid="user-menu" variant="ghost" className="gap-2">
                  <div className="w-7 h-7 rounded-full bg-slate-900 text-white grid place-items-center text-xs font-medium">
                    {user?.name?.[0] || "U"}
                  </div>
                  <span className="hidden sm:inline text-sm">{user?.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="font-medium">{user?.name}</div>
                  <div className="text-xs text-slate-500 capitalize">{user?.role}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem><UserIcon className="w-4 h-4 mr-2" /> Profile</DropdownMenuItem>
                <DropdownMenuItem data-testid="logout-btn" onClick={handleLogout}><LogOut className="w-4 h-4 mr-2" /> Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* content */}
        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>

      <AIChatPanel open={chatOpen} onOpenChange={setChatOpen} />
    </div>
  );
}
