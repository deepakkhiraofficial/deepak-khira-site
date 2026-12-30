"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  MapPin,
  Users,
  UserRound,
  ChartNoAxesCombined,
  Settings,
  Store,
  Menu,
  X,
  LogOut,
  ChevronRight,
  BadgeIndianRupee,
} from "lucide-react";

const navigation = [
  { label: "Dashboard", href: "/salesman/dashboard", icon: LayoutDashboard },
  { label: "My Stock", href: "/salesman/stock", icon: Package },
  {
    label: "MRP Update",
    href: "/salesman/stock/mrp-update",
    icon: BadgeIndianRupee,
  },
  { label: "Customer Visits", href: "/salesman/visits", icon: MapPin },
  { label: "Customers", href: "/salesman/customers", icon: Users },
  { label: "My Profile", href: "/salesman/profile", icon: UserRound },
  {
    label: "Performance",
    href: "/salesman/performance",
    icon: ChartNoAxesCombined,
  },
  { label: "Settings", href: "/salesman/settings", icon: Settings },
];

export default function SalesmanAppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isLogin = pathname === "/salesman/login";

  async function handleLogout() {
    try {
      await fetch("/api/salesman/logout", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      router.replace("/salesman/login");
    }
  }

  if (isLogin) return <>{children}</>;

  const isActive = (href: string) => {
    if (href === "/salesman/dashboard" || href === "/salesman/stock") {
      return pathname === href;
    }

    return pathname === href || pathname.startsWith(href + "/");
  };
  const SidebarContent = () => (
    <>
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-[#3A3324] px-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/15 text-[#D4AF37]">
          <Store size={22} />
        </div>
        <div className="min-w-0">
          <p className="text-lg font-extrabold tracking-tight text-slate-950 dark:text-white">
            KhiraMart
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Salesman Workspace
          </p>
        </div>
      </div>

      <div className="px-3 py-5">
        <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
          Workspace
        </p>

        <nav className="space-y-1" aria-label="Salesman navigation">
          {navigation.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors ${
                  active
                    ? "border border-[#D4AF37]/30 bg-[#D4AF37]/15 text-[#A78316] dark:text-[#E6C65A]"
                    : "text-slate-600 hover:bg-[#D4AF37]/10 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <Icon size={19} className="shrink-0" />
                <span className="min-w-0 flex-1">{item.label}</span>
                {active && <ChevronRight size={16} className="shrink-0" />}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto border-t border-[#3A3324] p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-red-600 transition hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <LogOut size={19} />
          Logout
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen min-w-0 overflow-x-clip bg-[#F8F7F3] text-slate-900 dark:bg-[#0B0B0B] dark:text-white">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[#3A3324] bg-white dark:bg-[#111111] lg:flex">
        <SidebarContent />
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#3A3324] bg-white/95 px-4 backdrop-blur dark:bg-[#111111]/95 lg:hidden">
        <Link
          href="/salesman/dashboard"
          className="flex min-h-11 items-center gap-2"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/15 text-[#D4AF37]">
            <Store size={20} />
          </span>
          <span className="font-extrabold text-slate-950 dark:text-white">
            KhiraMart
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          aria-controls="salesman-mobile-drawer"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#3A3324] text-slate-700 transition hover:bg-[#D4AF37]/10 dark:text-white"
        >
          <Menu size={21} />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/60"
          />

          <aside
            id="salesman-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Salesman navigation menu"
            className="absolute inset-y-0 left-0 flex w-[min(290px,85vw)] flex-col border-r border-[#3A3324] bg-white shadow-2xl dark:bg-[#111111]"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#3A3324] px-5 py-3">
              <span className="text-sm font-bold text-slate-800 dark:text-white">
                Navigation
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-500 transition hover:bg-[#D4AF37]/10 dark:text-slate-300"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <SidebarContent />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="min-h-screen min-w-0 lg:pl-64">
        <main className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[#3A3324] bg-white/95 px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur dark:bg-[#111111]/95 lg:hidden"
      >
        {navigation.slice(0, 4).map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-bold transition-colors ${
                active
                  ? "text-[#A78316] dark:text-[#E6C65A]"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Icon size={20} />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
