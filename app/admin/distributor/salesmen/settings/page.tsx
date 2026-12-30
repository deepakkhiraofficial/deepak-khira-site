"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Boxes,
  ClipboardList,
  FileChartColumn,
  MapPin,
  ShieldCheck,
  Users,
  UserRoundCog,
  Settings2,
  Route,
  Info,
} from "lucide-react";

type SettingsLink = {
  title: string;
  description: string;
  href: string;
  icon: typeof Users;
  accent: string;
};

const settingsLinks: SettingsLink[] = [
  {
    title: "Salesman Profiles",
    description:
      "Manage salesman details, contact information, account status and profile records.",
    href: "/admin/distributor/salesmen/profiles",
    icon: UserRoundCog,
    accent: "from-blue-500/15 to-cyan-500/5 text-blue-700 dark:text-blue-300",
  },
  {
    title: "Brand & Area Assignments",
    description:
      "Assign each salesman their permitted brand and manage their business assignments.",
    href: "/admin/distributor/salesmen/assignments",
    icon: ClipboardList,
    accent:
      "from-violet-500/15 to-fuchsia-500/5 text-violet-700 dark:text-violet-300",
  },
  {
    title: "Visit Management",
    description:
      "Review customer visits, check-in and check-out records, outcomes and captured locations.",
    href: "/admin/distributor/salesmen/visits",
    icon: MapPin,
    accent:
      "from-emerald-500/15 to-teal-500/5 text-emerald-700 dark:text-emerald-300",
  },
  {
    title: "Salesman Routes",
    description:
      "Review field routes and visit activity for the selected salesman and date range.",
    href: "/admin/distributor/salesmen/routes",
    icon: Route,
    accent:
      "from-orange-500/15 to-amber-500/5 text-orange-700 dark:text-orange-300",
  },
  {
    title: "Brand Stock",
    description:
      "Review stock for assigned brands and open the existing product workflow for MRP changes.",
    href: "/admin/distributor/salesmen/brand-stock",
    icon: Boxes,
    accent:
      "from-indigo-500/15 to-sky-500/5 text-indigo-700 dark:text-indigo-300",
  },
  {
    title: "Performance",
    description:
      "Review brand-wise sales, returns, net sales, invoice counts and field activity.",
    href: "/admin/distributor/salesmen/performance",
    icon: BarChart3,
    accent: "from-rose-500/15 to-pink-500/5 text-rose-700 dark:text-rose-300",
  },
  {
    title: "Salesman Reports",
    description: "Review recorded field activity and visit summaries.",
    href: "/admin/distributor/salesmen/reports",
    icon: FileChartColumn,
    accent:
      "from-slate-500/15 to-gray-500/5 text-slate-700 dark:text-slate-300",
  },
];

export default function AdminSalesmanSettingsPage() {
  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-5 p-3 sm:p-5 lg:p-6">
      <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:border-blue-900/70 dark:bg-blue-950/40 dark:text-blue-300">
              <Settings2 size={14} /> Salesman Management
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              Salesman Settings
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
              Manage the existing salesman setup from one place. Select a
              section below to update profiles, assignments, field activity,
              stock visibility or performance.
            </p>
          </div>
          <Link
            href="/admin/distributor/salesmen"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Users size={16} /> All Salesmen
          </Link>
        </div>
      </header>

      <section
        aria-labelledby="settings-sections-heading"
        className="space-y-3"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="settings-sections-heading"
              className="text-base font-bold text-slate-900 dark:text-white"
            >
              Configuration sections
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open an existing management page to make changes.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {settingsLinks.length} management sections
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {settingsLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800 dark:focus-visible:ring-offset-slate-950 sm:p-5"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <span
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${item.accent}`}
                  >
                    <Icon size={20} />
                  </span>
                  <ArrowUpRight
                    size={17}
                    className="text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400"
                  />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 flex-1 text-sm leading-5 text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
                  Open section <ArrowUpRight size={13} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <ShieldCheck size={20} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Existing access rules
              </h3>
              <p className="mt-1 text-sm leading-6 text-emerald-900/80 dark:text-emerald-100/75">
                Product access is scoped to the salesman’s assigned brands. Keep
                brand assignments unique: one brand should belong to one active
                salesman at a time. An empty brand assignment must not grant
                access to all products.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/20 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
              <Info size={20} />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-blue-950 dark:text-blue-200">
                Central policy storage
              </h3>
              <p className="mt-1 text-sm leading-6 text-blue-900/80 dark:text-blue-100/75">
                This screen is a navigation hub for the current implemented
                workflows. The existing User schema does not expose a separate
                central salesman-settings document, so no unsaved or
                non-functional switches are shown here.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
