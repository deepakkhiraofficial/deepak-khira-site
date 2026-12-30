"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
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
  Truck,
  Wallet,
  RotateCcw,
  Building2,
  Contact,
  PackageMinus,
  HandCoins,
  Search,
} from "lucide-react";

import {
  ADMIN_DASHBOARD_LINK,
  ADMIN_NAVIGATION,
} from "@/config/admin/navigation";

import { ADMIN_MODULE_PERMISSION } from "@/config/admin/permissions";

import type { AdminPermission } from "@/config/admin/permissions";
import type { AdminNavigationItem } from "@/config/admin/navigation";
import type { AdminModuleId } from "@/config/admin/modules";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

type NavLinkItem = {
  id: string;
  href: string;
  label: string;
  description?: string;
  icon: LucideIcon;
  permission?: AdminPermission;
};
type NavSection = {
  id: string;
  moduleId: AdminModuleId;
  label: string;
  description: string;
  icon: LucideIcon;
  modulePermission: AdminPermission;
  links: NavLinkItem[];
};

// -----------------------------------------------------------------------------
// Icon Registry
// -----------------------------------------------------------------------------

const ICON_REGISTRY: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  "user-cog": UserCog,
  "user-round": Users,
  "map-pin": Contact,
  route: Truck,
  "chart-no-axes-combined": BarChart3,
  "file-chart-column": FileText,

  package: Package,
  "shopping-bag": ShoppingBag,
  settings: Settings,
  truck: Truck,
  receipt: Receipt,
  "file-text": FileText,
  boxes: Boxes,
  "clipboard-list": ClipboardList,
  "chart-bar": BarChart3,
  wallet: Wallet,
  "rotate-ccw": RotateCcw,
  "building-2": Building2,
  contact: Contact,
  "package-minus": PackageMinus,
  "hand-coins": HandCoins,
};
function resolveIcon(iconName: string): LucideIcon {
  return ICON_REGISTRY[iconName] ?? LayoutDashboard;
}

// -----------------------------------------------------------------------------
// Dashboard Navigation
// -----------------------------------------------------------------------------

const dashboardLink: NavLinkItem = {
  id: ADMIN_DASHBOARD_LINK.id,
  href: ADMIN_DASHBOARD_LINK.href,
  label: ADMIN_DASHBOARD_LINK.label,
  description: ADMIN_DASHBOARD_LINK.description,
  icon: resolveIcon(ADMIN_DASHBOARD_LINK.icon),
};

// -----------------------------------------------------------------------------
// Static Navigation Configuration
// -----------------------------------------------------------------------------

const ADMIN_SECTIONS: NavSection[] = ADMIN_NAVIGATION.map((section) => ({
  // Unique navigation section ID
  id: section.id,

  // Permission module remains distributor/ecommerce/gst
  moduleId: section.moduleId,

  label: section.label,
  description: section.description,
  icon: resolveIcon(section.icon),

  // Permission is checked using moduleId, not section id
  modulePermission: ADMIN_MODULE_PERMISSION[section.moduleId],

  links: section.items.map((item: AdminNavigationItem) => ({
    id: item.id,
    href: item.href,
    label: item.label,
    description: item.description,
    icon: resolveIcon(item.icon),
    permission: item.permission,
  })),
}));

// -----------------------------------------------------------------------------
// Route Helpers
// -----------------------------------------------------------------------------

function isPathActive(pathname: string, href: string): boolean {
  if (href === "/admin") {
    return pathname === href;
  }

  // Billing dashboard routes are exact routes.
  // Distributor and GST nested routes are handled separately.
  if (href === "/admin/billing" || href === "/admin/distributor") {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

function sectionHasActiveRoute(pathname: string, section: NavSection): boolean {
  return section.links.some((item) => isPathActive(pathname, item.href));
}

// -----------------------------------------------------------------------------
// Navigation Link Component
// -----------------------------------------------------------------------------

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
        "group flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0B0B]",
        compact ? "min-h-9 py-1.5 text-[11px]" : "min-h-11 py-2 text-[13px]",
        active
          ? "bg-[#D4AF37] text-black shadow-sm shadow-[#D4AF37]/20"
          : "text-slate-400 hover:bg-white/[0.06] hover:text-white",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors",
          active
            ? "bg-white/10 text-white"
            : "bg-white/[0.035] text-slate-500 group-hover:bg-white/[0.08] group-hover:text-slate-200",
        ].join(" ")}
      >
        <Icon size={compact ? 14 : 16} strokeWidth={active ? 2.2 : 1.8} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{item.label}</span>

        {!compact && item.description ? (
          <span
            className={`mt-0.5 block truncate text-[10px] ${
              active
                ? "text-black/70"
                : "text-slate-600 group-hover:text-slate-500"
            }`}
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

// -----------------------------------------------------------------------------
// Main Sidebar
// -----------------------------------------------------------------------------

export default function Sidebar() {
  const pathname = usePathname() || "/admin";

  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [navSearch, setNavSearch] = useState("");

  const sidebarRef = useRef<HTMLElement | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  // null means permissions are still loading.
  const [adminPermissions, setAdminPermissions] = useState<string[] | null>(
    null
  );

  const [openSections, setOpenSections] = useState<Record<string, boolean>>(
    () =>
      Object.fromEntries(ADMIN_SECTIONS.map((section) => [section.id, false]))
  );

  // ---------------------------------------------------------------------------
  // Fetch Current Admin Permissions
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let isMounted = true;

    async function fetchAdminPermissions() {
      try {
        const response = await fetch("/api/admin/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(
            `Unable to fetch admin permissions: ${response.status}`
          );
        }

        const result = await response.json();

        if (!result.success || !result.user) {
          throw new Error("Invalid admin session.");
        }

        const user = result.user;

        if (user.role !== "admin") {
          throw new Error("Admin access is required.");
        }

        const modulePermissions = Array.isArray(user.adminPermissions)
          ? user.adminPermissions.filter(
              (permission: unknown): permission is string =>
                typeof permission === "string"
            )
          : [];

        const systemPermissions = Array.isArray(user.systemPermissions)
          ? user.systemPermissions.filter(
              (permission: unknown): permission is string =>
                typeof permission === "string"
            )
          : [];

        const combinedPermissions = [
          ...new Set([...modulePermissions, ...systemPermissions]),
        ];

        if (isMounted) {
          setAdminPermissions(combinedPermissions);
        }
      } catch (error) {
        console.error("Admin permissions fetch failed:", error);

        if (isMounted) {
          // Fail closed: do not display protected modules.
          setAdminPermissions([]);
        }
      }
    }

    fetchAdminPermissions();

    return () => {
      isMounted = false;
    };
  }, []);

  // ---------------------------------------------------------------------------
  // Filter Navigation Based on Permissions
  // ---------------------------------------------------------------------------

  const sections = useMemo(() => {
    // Hide protected modules until permissions are loaded.
    if (adminPermissions === null) {
      return [];
    }

    return ADMIN_SECTIONS.map((section) => {
      const hasModuleAccess = adminPermissions.includes(
        section.modulePermission
      );

      if (!hasModuleAccess) {
        return null;
      }

      const permittedLinks = section.links.filter((item) => {
        return !!item.permission && adminPermissions.includes(item.permission);
      });

      // Do not show empty modules.
      if (permittedLinks.length === 0) {
        return null;
      }

      return {
        ...section,
        links: permittedLinks,
      };
    }).filter((section): section is NavSection => section !== null);
  }, [adminPermissions]);

  // Search only within the modules and links the current admin is allowed to see.
  const filteredSections = useMemo(() => {
    const query = navSearch.trim().toLocaleLowerCase();
    if (!query) return sections;

    return sections.flatMap((section) => {
      const sectionMatches = [section.label, section.description]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase().includes(query));

      if (sectionMatches) return [section];

      const matchingLinks = section.links.filter((item) =>
        [item.label, item.description, item.href]
          .filter(Boolean)
          .some((value) => value!.toLocaleLowerCase().includes(query))
      );

      return matchingLinks.length ? [{ ...section, links: matchingLinks }] : [];
    });
  }, [sections, navSearch]);

  const dashboardMatchesSearch = useMemo(() => {
    const query = navSearch.trim().toLocaleLowerCase();
    if (!query) return true;
    return [dashboardLink.label, dashboardLink.description, dashboardLink.href]
      .filter(Boolean)
      .some((value) => value!.toLocaleLowerCase().includes(query));
  }, [navSearch]);

  const hasNavigationResults =
    dashboardMatchesSearch || filteredSections.length > 0;

  // ---------------------------------------------------------------------------
  // Automatically Open Active Navigation Section
  // ---------------------------------------------------------------------------

  useEffect(() => {
    setOpenSections((current) => {
      const next = { ...current };

      for (const section of sections) {
        if (sectionHasActiveRoute(pathname, section)) {
          next[section.id] = true;
        }
      }

      return next;
    });
  }, [pathname, sections]);

  // ---------------------------------------------------------------------------
  // Close Mobile Drawer After Navigation
  // ---------------------------------------------------------------------------

  useEffect(() => {
    setMobileOpen(false);
    setNavSearch("");
  }, [pathname]);

  // ---------------------------------------------------------------------------
  // Mobile Drawer Accessibility: Scroll Lock, Focus Management and Keyboard
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!mobileOpen) return;

    previouslyFocusedElementRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Move focus into the drawer after it has been rendered.
    const focusTimer = window.setTimeout(() => {
      sidebarRef.current
        ?.querySelector<HTMLElement>('button[aria-label="Close navigation"]')
        ?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }

      if (event.key !== "Tab" || !sidebarRef.current) return;

      const focusableElements = Array.from(
        sidebarRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(
        (element) =>
          element.getClientRects().length > 0 &&
          !element.closest('[aria-hidden="true"]')
      );

      if (focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;

      // Return keyboard focus to the menu trigger after closing.
      window.requestAnimationFrame(() => {
        if (mobileMenuButtonRef.current?.isConnected) {
          mobileMenuButtonRef.current.focus();
        } else {
          previouslyFocusedElementRef.current?.focus();
        }
      });
    };
  }, [mobileOpen]);

  // ---------------------------------------------------------------------------
  // Navigation Actions
  // ---------------------------------------------------------------------------

  const closeMobile = () => {
    setMobileOpen(false);
  };

  const toggleSection = (id: NavSection["id"]) => {
    setOpenSections((current) => ({
      ...current,
      [id]: !current[id],
    }));
  };

  // ---------------------------------------------------------------------------
  // Logout
  // ---------------------------------------------------------------------------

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

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <>
      {/* Mobile Top Bar */}

      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-[#3A3324] bg-[#0B0B0B]/95 px-3 text-white shadow-sm backdrop-blur sm:h-16 sm:px-4 lg:hidden">
        <Link
          href="/admin"
          onClick={closeMobile}
          className="flex min-w-0 items-center gap-3"
          aria-label="Deepak Khira Admin Home"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37] text-black shadow-md shadow-[#D4AF37]/20 sm:h-10 sm:w-10">
            <Store size={20} strokeWidth={2.2} />
          </span>

          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-bold tracking-tight text-white">
              DEEPAK KHIRA
            </span>

            <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Admin Panel
            </span>
          </span>
        </Link>

        <button
          ref={mobileMenuButtonRef}
          type="button"
          onClick={() => setMobileOpen((value) => !value)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#3A3324] bg-[#14120D] text-[#D4AF37] transition hover:bg-[#242019] active:scale-95 sm:h-11 sm:w-11"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls="admin-sidebar"
        >
          {mobileOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </header>

      {/* Mobile Backdrop */}

      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={closeMobile}
          className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[2px] lg:hidden"
        />
      ) : null}

      {/* Sidebar */}

      <aside
        ref={sidebarRef}
        id="admin-sidebar"
        aria-label="Admin navigation"
        aria-hidden={!mobileOpen ? undefined : false}
        className={[
          "fixed left-0 top-0 z-50 flex h-dvh w-[min(86vw,280px)] max-w-[280px] flex-col lg:w-[264px]",
          "min-w-0 border-r border-[#3A3324] bg-[#0B0B0B] text-white shadow-2xl shadow-black/25",
          "transition-transform duration-200 ease-out motion-reduce:transition-none",
          "lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        {/* Brand */}

        <div className="flex h-16 shrink-0 items-center border-b border-white/[0.07] px-3.5">
          <Link
            href="/admin"
            onClick={closeMobile}
            className="flex min-w-0 items-center gap-3"
          >
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4AF37] text-black shadow-md shadow-[#D4AF37]/20">
              <Store size={19} strokeWidth={2.2} />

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
            className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-[#D4AF37] lg:hidden"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {/* Admin Identity */}

        <div className="mx-2.5 mt-2.5 shrink-0 rounded-xl border border-white/[0.07] bg-white/[0.035] p-2.5">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37]/10 text-[#D4AF37]">
              <ShieldCheck size={16} />
            </span>

            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-slate-200">
                Administrator
              </span>

              <span className="mt-1 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

                <span className="text-[10px] text-slate-500">
                  {adminPermissions === null
                    ? "Checking access..."
                    : adminPermissions.length > 0
                      ? "Access verified"
                      : "Limited access"}
                </span>
              </span>
            </span>

            <span className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-emerald-400">
              Secure
            </span>
          </div>
        </div>

        {/* Compact, searchable navigation */}
        <nav
          aria-label="Main menu"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 py-3 [scrollbar-width:thin] [scrollbar-color:#334155_transparent]"
        >
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-slate-500">
              Navigation
            </p>
            {adminPermissions === null ? (
              <span className="text-[9px] text-slate-600">Loading access</span>
            ) : (
              <span className="text-[9px] tabular-nums text-slate-600">
                {sections.length} {sections.length === 1 ? "module" : "modules"}
              </span>
            )}
          </div>

          <div className="relative mb-2.5">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              value={navSearch}
              onChange={(event) => setNavSearch(event.target.value)}
              placeholder="Find module or page..."
              aria-label="Search admin navigation"
              className="h-9 w-full rounded-lg border border-white/10 bg-white/[0.045] pl-9 pr-9 text-xs text-white placeholder:text-slate-500 outline-none transition focus:border-[#D4AF37]/60 focus:bg-white/[0.07] focus:ring-2 focus:ring-[#D4AF37]/15"
            />
            {navSearch ? (
              <button
                type="button"
                onClick={() => setNavSearch("")}
                aria-label="Clear navigation search"
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <X size={13} />
              </button>
            ) : null}
          </div>

          {dashboardMatchesSearch ? (
            <NavLink
              item={dashboardLink}
              pathname={pathname}
              onNavigate={closeMobile}
              compact
            />
          ) : null}

          <div className="mt-2 space-y-1">
            {filteredSections.map((section) => {
              const SectionIcon = section.icon;
              const filtering = navSearch.trim().length > 0;
              const expanded = filtering || !!openSections[section.id];
              const activeSection = sectionHasActiveRoute(pathname, section);
              const panelId = `sidebar-section-${section.id}`;

              return (
                <section
                  key={section.id}
                  className="overflow-hidden rounded-lg"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(section.id)}
                    disabled={filtering}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    className={[
                      "group flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors duration-150",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] disabled:cursor-default",
                      activeSection
                        ? "bg-[#D4AF37]/10 text-[#E7C65C]"
                        : "text-slate-400 hover:bg-white/[0.05] hover:text-white",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors",
                        activeSection
                          ? "bg-[#D4AF37]/15 text-[#D4AF37]"
                          : "bg-white/[0.035] text-slate-500 group-hover:bg-white/[0.07] group-hover:text-slate-200",
                      ].join(" ")}
                    >
                      <SectionIcon size={15} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-semibold leading-4">
                        {section.label}
                      </span>
                    </span>

                    <span className="mr-0.5 rounded-md bg-white/[0.045] px-1.5 py-0.5 text-[9px] tabular-nums text-slate-500">
                      {section.links.length}
                    </span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={[
                        "shrink-0 transition-transform duration-200",
                        expanded
                          ? "rotate-180 text-[#D4AF37]"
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
                        : "invisible grid-rows-[0fr] opacity-0",
                    ].join(" ")}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="ml-5 mt-1 space-y-0.5 border-l border-slate-800 py-1 pl-2.5">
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

          {!hasNavigationResults ? (
            <div
              role="status"
              className="rounded-lg border border-dashed border-white/10 px-3 py-7 text-center"
            >
              <Search size={18} className="mx-auto text-slate-600" />
              <p className="mt-2 text-xs font-medium text-slate-400">
                No matches found
              </p>
              <p className="mt-1 text-[10px] text-slate-600">
                Try another module or page name.
              </p>
              <button
                type="button"
                onClick={() => setNavSearch("")}
                className="mt-3 text-[11px] font-semibold text-[#D4AF37] hover:text-[#F0D77A]"
              >
                Clear search
              </button>
            </div>
          ) : null}
        </nav>

        {/* Footer Actions */}

        <div className="shrink-0 border-t border-white/[0.07] p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={closeMobile}
            className="group mb-1 flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-slate-400 transition hover:bg-white/[0.05] hover:text-[#D4AF37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-white/[0.035] text-slate-500 transition group-hover:bg-white/[0.07] group-hover:text-white">
              <Store size={17} />
            </span>

            <span className="flex-1">View Website</span>

            <ExternalLink
              size={14}
              className="text-slate-600 transition group-hover:text-slate-400"
            />
          </Link>

          {/* Logout */}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="group flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/[0.08] hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-red-500/[0.06] transition group-hover:bg-red-500/[0.12]">
              {loggingOut ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-red-300/30 border-t-red-300" />
              ) : (
                <LogOut size={17} />
              )}
            </span>

            <span>{loggingOut ? "Signing out..." : "Logout"}</span>
          </button>

          <p className="mt-2 text-center text-[8px] tracking-wide text-slate-700">
            ADMIN PANEL
          </p>
        </div>
      </aside>
    </>
  );
}
