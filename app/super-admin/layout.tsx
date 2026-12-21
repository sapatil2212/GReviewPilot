"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Building2,
  Users,
  BarChart3,
  ShieldCheck,
  LogOut,
  Activity,
  ChevronRight,
  Shield,
  CreditCard,
  LifeBuoy,
  SlidersHorizontal,
  Menu,
  X,
  Plus,
  Clock,
} from "lucide-react";
import { toast } from "sonner";

interface AdminMe {
  admin: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
  };
  badges: {
    openTickets: number;
    totalTenants: number;
    totalUsers: number;
    expiringSoon: number;
  };
}

const navItems = [
  { href: "/super-admin", label: "Overview", icon: LayoutDashboard },
  { href: "/super-admin/tenants", label: "Workspaces", icon: Building2, badgeKey: "totalTenants" as const },
  { href: "/super-admin/users", label: "User Directory", icon: Users, badgeKey: "totalUsers" as const },
  { href: "/super-admin/billing", label: "Revenue & Plans", icon: CreditCard, alertKey: "expiringSoon" as const },
  { href: "/super-admin/support", label: "Support", icon: LifeBuoy, alertKey: "openTickets" as const },
  { href: "/super-admin/analytics", label: "Analytics & Trends", icon: BarChart3 },
  { href: "/super-admin/platform", label: "Platform", icon: SlidersHorizontal },
  { href: "/super-admin/audit-logs", label: "Audit Logs", icon: ShieldCheck },
];

const pageTitles: Record<string, string> = {
  "/super-admin": "Overview",
  "/super-admin/tenants": "Workspaces",
  "/super-admin/users": "User Directory",
  "/super-admin/billing": "Revenue & Plans",
  "/super-admin/support": "Support",
  "/super-admin/analytics": "Analytics & Trends",
  "/super-admin/platform": "Platform",
  "/super-admin/audit-logs": "Audit Logs",
};

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [me, setMe] = useState<AdminMe | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLoginPage = pathname === "/super-admin/login";

  const loadMe = useCallback(async () => {
    if (isLoginPage) return;
    try {
      const res = await fetch("/api/super-admin/me", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        window.location.assign(
          `/super-admin/login?callbackUrl=${encodeURIComponent(pathname || "/super-admin")}`,
        );
        return;
      }
      const json = await res.json();
      if (json?.success && json.data) {
        setMe(json.data);
      }
    } catch {
      // Transient network error — keep current layout state
    }
  }, [isLoginPage, pathname]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    toast.success("Super Admin signed out");
    await signOut({ callbackUrl: "/super-admin/login" });
  };

  const currentTitle =
    pageTitles[pathname] ??
    pathname.replace("/super-admin/", "").replace(/-/g, " ");

  const initials = me?.admin
    ? `${me.admin.firstName?.[0] ?? "S"}${me.admin.lastName?.[0] ?? "A"}`.toUpperCase()
    : "SA";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      {/* Brand Header */}
      <div className="h-16 shrink-0 px-5 border-b border-slate-800/80 flex items-center justify-between">
        <Link href="/super-admin" prefetch={false} className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-sm text-white tracking-wide flex items-center gap-1.5">
              <span>GReviewPilot</span>
              <span className="rounded-md bg-blue-500/20 border border-blue-400/30 px-1.5 py-0.5 text-[9px] font-bold text-blue-400">
                SUPER
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">Central Operations</p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Nav Links (independently scrollable if viewport is short) */}
      <nav className="flex-1 overflow-y-auto p-3.5 space-y-1">
        <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Navigation
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== "/super-admin" && pathname.startsWith(item.href));
          const countBadge =
            item.badgeKey && me ? me.badges[item.badgeKey] : null;
          const alertBadge =
            item.alertKey && me && me.badges[item.alertKey] > 0
              ? me.badges[item.alertKey]
              : null;

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={false}
              className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                isActive
                  ? "bg-blue-600/20 text-blue-300 border border-blue-500/30 font-semibold shadow-sm shadow-blue-500/10"
                  : "text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-800/60"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? "text-blue-400" : "text-slate-400 group-hover:text-slate-200"
                }`}
              />
              <span className="truncate">{item.label}</span>
              <span className="ml-auto flex items-center gap-1.5">
                {alertBadge !== null && (
                  <span className="rounded-full bg-amber-500/20 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                    {alertBadge}
                  </span>
                )}
                {countBadge !== null && (
                  <span className="rounded-md bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                    {countBadge}
                  </span>
                )}
                {isActive && <ChevronRight className="h-3.5 w-3.5 text-blue-400" />}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Fixed Footer */}
      <div className="shrink-0 p-3.5 border-t border-slate-800/80 space-y-2.5 bg-slate-900/60">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="flex items-center gap-2 text-[11px] text-emerald-400 font-semibold">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span>Live Telemetry Active</span>
          </div>
          {me?.admin?.email && (
            <p className="mt-1 truncate text-[10.5px] text-slate-400" title={me.admin.email}>
              {me.admin.email}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 border border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/20 transition"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-full overflow-hidden bg-slate-950 text-slate-100 flex font-sans">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 h-full border-r border-slate-800/80 bg-slate-900/85 backdrop-blur-xl z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full border-r border-slate-800 bg-slate-900 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column — Fixed Top Navbar + Independently Scrollable Viewport */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="h-16 shrink-0 border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-xl px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-400 truncate">
              <span className="hidden sm:inline">Platform Operations</span>
              <span className="hidden sm:inline text-slate-600">/</span>
              <span className="text-white font-semibold capitalize truncate">
                {currentTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {me && me.badges.expiringSoon > 0 && (
              <Link
                href="/super-admin/billing"
                prefetch={false}
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 transition"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{me.badges.expiringSoon} Expiring</span>
              </Link>
            )}

            <Link
              href="/super-admin/tenants?action=onboard"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Onboard Workspace</span>
              <span className="sm:hidden">Onboard</span>
            </Link>

            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-900/90 text-[11px] text-slate-300">
              <Activity className="h-3.5 w-3.5 text-blue-400" />
              <span className="font-semibold text-white">{me?.admin.role ?? "SUPER_ADMIN"}</span>
            </div>

            <div
              className="h-8 w-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white shadow-md"
              title={me?.admin.email ?? "Super Admin"}
            >
              {initials}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
