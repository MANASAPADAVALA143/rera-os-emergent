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
  Bot, LogOut, Menu, User as UserIcon,
} from "lucide-react";
import AIChatPanel from "@/components/AIChatPanel";

const NAV = [
  { to: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["admin","cfo","accounts","compliance","sales"] },
  { to: "/app/accounts", label: "Accounts", icon: Wallet, roles: ["admin","cfo","accounts"] },
  { to: "/app/compliance", label: "Compliance", icon: ShieldCheck, roles: ["admin","cfo","compliance"] },
  { to: "/app/sales", label: "Sales & Bookings", icon: Home, roles: ["admin","cfo","sales"] },
  { to: "/app/settings", label: "Settings", icon: SettingsIcon, roles: ["admin"] },
];

function Sidebar({ user, onNavigate }) {
  const links = NAV.filter(n => n.roles.includes(user?.role));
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
      <nav className="flex-1 p-3 space-y-1">
        {links.map(l => (
          <NavLink
            key={l.to}
            to={l.to}
            data-testid={`sidebar-${l.label.toLowerCase().replace(/[^a-z]+/g,'-')}`}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm transition-colors ${
                isActive
                  ? "bg-slate-800 text-white border-l-4 border-blue-500 pl-2"
                  : "hover:bg-slate-800/60 hover:text-white"
              }`
            }
          >
            <l.icon className="w-4 h-4" />
            {l.label}
          </NavLink>
        ))}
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
