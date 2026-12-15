"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  UserCog,
  Package,
  ShoppingBag,
  Settings,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Store,
  ExternalLink,
  ShieldCheck,
  Receipt,
  FileText,
  Boxes,
  ClipboardList,
  BarChart3,
  CreditCard,
  Settings2,
  Tags,
  Star,
  Truck,
  Wallet,
  RotateCcw,
  Warehouse,
  Route,
  CalendarCheck,
  Building2,
} from "lucide-react";

type NavLinkItem = {
  href: string;
  label: string;
  description?: string;
  icon: LucideIcon;
};

type NavSection = {
  id: "ecommerce" | "distributor" | "gst";
  label: string;
  description: string;
  icon: LucideIcon;
  links: NavLinkItem[];
  routePrefixes: string[];
};

const dashboardLink: NavLinkItem = {
  href: "/admin",
  label: "Dashboard",
  description: "Overall business overview",
  icon: LayoutDashboard,
};

// Keep these URLs aligned with actual app routes. New module pages must be
// created before their links are expected to work.
const ecommerceLinks: NavLinkItem[] = [
  {
    href: "/admin/users",
    label: "Customers / Users",
    description: "Online store customers",
    icon: Users,
  },
  {
    href: "/admin/products",
    label: "Products",
    description: "Online product catalogue",
    icon: Package,
  },
  { href: "/admin/categories", label: "Categories & Brands", icon: Boxes },
  { href: "/admin/inventory", label: "Inventory", icon: Warehouse },
  {
    href: "/admin/orders",
    label: "Orders",
    description: "Customer orders",
    icon: ShoppingBag,
  },
  { href: "/admin/returns", label: "Returns & Refunds", icon: RotateCcw },
  { href: "/admin/coupons", label: "Coupons & Discounts", icon: Tags },
  { href: "/admin/reviews", label: "Reviews & Ratings", icon: Star },
  { href: "/admin/shipping", label: "Shipping & Delivery", icon: Truck },
  { href: "/admin/payments", label: "Online Payments", icon: CreditCard },
  { href: "/admin/settings", label: "Store Settings", icon: Settings },
];

const distributorLinks: NavLinkItem[] = [
  {
    href: "/admin/distributor",
    label: "Distributor Dashboard",
    icon: LayoutDashboard,
  },
  { href: "/admin/salesmen", label: "Salesmen", icon: UserCog },
  {
    href: "/admin/billing/customers",
    label: "Customers / Retailers",
    icon: Users,
  },
  { href: "/admin/billing/suppliers", label: "Suppliers", icon: Truck },
  { href: "/admin/billing/products", label: "Products & Stock", icon: Package },
  {
    href: "/admin/billing/purchases",
    label: "Purchase Management",
    icon: ClipboardList,
  },
  {
    href: "/admin/distributor/sales",
    label: "Sales Orders",
    icon: ShoppingBag,
  },
  { href: "/admin/billing/invoices", label: "Sales Invoices", icon: Receipt },
  {
    href: "/admin/billing/credit-notes",
    label: "Sales Returns",
    icon: RotateCcw,
  },
  {
    href: "/admin/billing/debit-notes",
    label: "Purchase Returns",
    icon: FileText,
  },
  {
    href: "/admin/distributor/stock-ledger",
    label: "Stock Ledger",
    icon: Boxes,
  },
  {
    href: "/admin/distributor/stock-transfers",
    label: "Stock Transfers",
    icon: Warehouse,
  },
  {
    href: "/admin/distributor/routes",
    label: "Route & Beat Management",
    icon: Route,
  },
  {
    href: "/admin/distributor/visits",
    label: "Customer Visits",
    icon: CalendarCheck,
  },
  {
    href: "/admin/billing/payments",
    label: "Payment Collections",
    icon: CreditCard,
  },
  {
    href: "/admin/distributor/expenses",
    label: "Salesman Expenses",
    icon: Wallet,
  },
  { href: "/admin/distributor/schemes", label: "Schemes & Offers", icon: Tags },
  {
    href: "/admin/distributor/reports",
    label: "Distributor Reports",
    icon: BarChart3,
  },
];

// Operational customer/product/invoice/purchase/payment pages live in the
// Distributor section. This section contains tax filing and configuration.
const gstLinks: NavLinkItem[] = [
  { href: "/admin/billing", label: "GST Overview", icon: LayoutDashboard },
  { href: "/admin/billing/gst-reports", label: "GST Reports", icon: BarChart3 },
  { href: "/admin/billing/gstr-1", label: "GSTR-1", icon: FileText },
  { href: "/admin/billing/gstr-3b", label: "GSTR-3B", icon: FileText },
  {
    href: "/admin/billing/settings",
    label: "Business Profiles",
    description: "Create & manage business profiles",
    icon: Building2,
  },
];

function isPathActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function sectionHasActiveRoute(pathname: string, section: NavSection): boolean {
  return section.routePrefixes.some((prefix) => {
    // /admin/billing is the GST overview only; do not mark every nested
    // billing route as GST-active because operational pages are in Distributor.
    if (section.id === "gst" && prefix === "/admin/billing") {
      return pathname === prefix;
    }
    return isPathActive(pathname, prefix);
  });
}

function NavLink({
  item,
  pathname,
  onNavigate,
  compact = false,
}: {
  item: NavLinkItem;
  pathname: string;
  onNavigate: () => void;
  compact?: boolean;
}) {
  const active = isPathActive(pathname, item.href);
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={[
        "group flex min-h-10 items-center gap-3 rounded-xl px-3 transition-colors duration-150",
        compact ? "py-2 text-xs" : "py-2.5 text-sm",
        active
          ? "bg-blue-600 text-white shadow-sm shadow-blue-950/20"
          : "text-slate-400 hover:bg-white/[0.06] hover:text-white",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
          active
            ? "bg-white/10 text-white"
            : "bg-white/[0.035] text-slate-500 group-hover:bg-white/[0.08] group-hover:text-slate-200",
        ].join(" ")}
      >
        <Icon size={compact ? 16 : 17} strokeWidth={active ? 2.2 : 1.8} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.label}</span>
        {!compact && item.description ? (
          <span
            className={`mt-0.5 block truncate text-[10px] ${active ? "text-blue-100/70" : "text-slate-600 group-hover:text-slate-500"}`}
          >
            {item.description}
          </span>
        ) : null}
      </span>

      {active ? (
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
      ) : null}
    </Link>
  );
}

export default function Sidebar() {
  const pathname = usePathname() || "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [openSections, setOpenSections] = useState<
    Record<NavSection["id"], boolean>
  >({
    ecommerce: false,
    distributor: false,
    gst: false,
  });

  const sections = useMemo<NavSection[]>(
    () => [
      {
        id: "ecommerce",
        label: "E-Commerce Management",
        description: "Online store operations",
        icon: ShoppingBag,
        links: ecommerceLinks,
        routePrefixes: ecommerceLinks.map((item) => item.href),
      },
      {
        id: "distributor",
        label: "Distributor Management",
        description: "Wholesale & distribution",
        icon: Truck,
        links: distributorLinks,
        routePrefixes: distributorLinks.map((item) => item.href),
      },
      {
        id: "gst",
        label: "GST Billing",
        description: "Tax, returns & compliance",
        icon: Receipt,
        links: gstLinks,
        routePrefixes: gstLinks.map((item) => item.href),
      },
    ],
    []
  );

  // Automatically reveal the section containing the current route.
  useEffect(() => {
    setOpenSections((current) => {
      const next = { ...current };
      for (const section of sections) {
        if (sectionHasActiveRoute(pathname, section)) next[section.id] = true;
      }
      return next;
    });
  }, [pathname, sections]);

  // Close the mobile drawer after navigation.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Support Escape while the mobile drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const closeMobile = () => setMobileOpen(false);

  const toggleSection = (id: NavSection["id"]) => {
    setOpenSections((current) => ({ ...current, [id]: !current[id] }));
  };

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });

      if (!response.ok) {
        console.error(
          "Logout request returned an unsuccessful status:",
          response.status
        );
      }
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      window.location.assign("/admin/login");
    }
  }

  return (
    <>
      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 shadow-sm backdrop-blur lg:hidden">
        <Link
          href="/admin"
          onClick={closeMobile}
          className="flex min-w-0 items-center gap-3"
          aria-label="Deepak Khira Admin Home"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/20">
            <Store size={20} strokeWidth={2.2} />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold tracking-tight text-slate-900">
              DEEPAK KHIRA
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Admin Panel
            </span>
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen((value) => !value)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 active:scale-95"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls="admin-sidebar"
        >
          {mobileOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </header>

      {/* Mobile backdrop */}
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={closeMobile}
          className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[2px] lg:hidden"
        />
      ) : null}

      <aside
        id="admin-sidebar"
        aria-label="Admin navigation"
        aria-hidden={!mobileOpen ? undefined : false}
        className={[
          "fixed left-0 top-0 z-50 flex h-dvh w-[288px] max-w-[88vw] flex-col",
          "border-r border-slate-800 bg-slate-950 text-white shadow-2xl shadow-slate-950/25",
          "transition-transform duration-200 ease-out motion-reduce:transition-none",
          "lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        {/* Brand */}
        <div className="flex h-[76px] shrink-0 items-center border-b border-white/[0.07] px-5">
          <Link
            href="/admin"
            onClick={closeMobile}
            className="flex min-w-0 items-center gap-3"
          >
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/20">
              <Store size={22} strokeWidth={2.2} />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-950 bg-emerald-400" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold tracking-wide text-white">
                DEEPAK KHIRA
              </span>
              <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">
                Enterprises
              </span>
            </span>
          </Link>

          <button
            type="button"
            onClick={closeMobile}
            className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {/* Admin identity */}
        <div className="mx-3 mt-4 shrink-0 rounded-2xl border border-white/[0.07] bg-white/[0.035] p-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600/15 text-blue-400">
              <ShieldCheck size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-slate-200">
                Administrator
              </span>
              <span className="mt-1 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span className="text-[10px] text-slate-500">Admin access</span>
              </span>
            </span>
            <span className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-emerald-400">
              Secure
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav
          aria-label="Main menu"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-5 [scrollbar-width:thin] [scrollbar-color:#334155_transparent]"
        >
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-600">
            Main Menu
          </p>

          <NavLink
            item={dashboardLink}
            pathname={pathname}
            onNavigate={closeMobile}
          />

          <div className="mt-3 space-y-2">
            {sections.map((section) => {
              const SectionIcon = section.icon;
              const expanded = openSections[section.id];
              const activeSection = sectionHasActiveRoute(pathname, section);
              const panelId = `sidebar-section-${section.id}`;

              return (
                <section key={section.id} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection(section.id)}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    className={[
                      "group flex min-h-[58px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150",
                      activeSection
                        ? "bg-blue-600/10 text-blue-200"
                        : "text-slate-400 hover:bg-white/[0.05] hover:text-white",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                        activeSection
                          ? "bg-blue-500/15 text-blue-300"
                          : "bg-white/[0.035] text-slate-500 group-hover:bg-white/[0.07] group-hover:text-slate-200",
                      ].join(" ")}
                    >
                      <SectionIcon size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold leading-5">
                        {section.label}
                      </span>
                      <span className="block truncate text-[10px] text-slate-600 group-hover:text-slate-500">
                        {section.description}
                      </span>
                    </span>
                    <ChevronDown
                      size={16}
                      className={[
                        "shrink-0 transition-transform duration-200",
                        expanded
                          ? "rotate-180 text-blue-300"
                          : "text-slate-600",
                      ].join(" ")}
                    />
                  </button>

                  <div
                    id={panelId}
                    aria-hidden={!expanded}
                    className={[
                      "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
                      expanded
                        ? "grid-rows-[1fr] opacity-100"
                        : "grid-rows-[0fr] opacity-70",
                    ].join(" ")}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="ml-[29px] mt-1.5 space-y-1 border-l border-slate-800 py-1 pl-3">
                        {section.links.map((item) => (
                          <NavLink
                            key={item.href}
                            item={item}
                            pathname={pathname}
                            onNavigate={closeMobile}
                            compact
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </nav>

        {/* Footer actions */}
        <div className="shrink-0 border-t border-white/[0.07] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={closeMobile}
            className="group mb-1.5 flex min-h-10 items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.035] text-slate-500 transition group-hover:bg-white/[0.07] group-hover:text-white">
              <Store size={17} />
            </span>
            <span className="flex-1">View Website</span>
            <ExternalLink
              size={14}
              className="text-slate-600 transition group-hover:text-slate-400"
            />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="group flex min-h-10 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/[0.08] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/[0.06] transition group-hover:bg-red-500/[0.12]">
              {loggingOut ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-red-300/30 border-t-red-300" />
              ) : (
                <LogOut size={17} />
              )}
            </span>
            <span>{loggingOut ? "Signing out..." : "Logout"}</span>
          </button>

          <p className="mt-3 text-center text-[9px] tracking-wide text-slate-700">
            ADMIN PANEL • v1.2
          </p>
        </div>
      </aside>
    </>
  );
}
