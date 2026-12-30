import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import {
  ArrowRight,
  CheckCircle2,
  LayoutGrid,
  LockKeyhole,
  type LucideIcon,
  ShoppingBag,
  Truck,
  Receipt,
  Users,
} from "lucide-react";

import { ADMIN_MODULES, type AdminModule } from "@/config/admin/modules";

export const dynamic = "force-dynamic";

const MODULE_ICONS: Record<string, LucideIcon> = {
  "shopping-bag": ShoppingBag,
  truck: Truck,
  receipt: Receipt,
  users: Users,
};

function getAdminName(admin: unknown): string {
  if (typeof admin !== "object" || admin === null || !("name" in admin)) {
    return "Administrator";
  }

  const name = admin.name;
  return typeof name === "string" && name.trim()
    ? name.trim()
    : "Administrator";
}

const STATUS_CONFIG = {
  active: {
    label: "Active",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  "coming-soon": {
    label: "Coming soon",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  disabled: {
    label: "Disabled",
    className: "border-slate-200 bg-slate-100 text-slate-600",
  },
} as const;

function ModuleCard({ module }: { module: AdminModule }) {
  const Icon = MODULE_ICONS[module.icon] ?? LayoutGrid;
  const isActive = module.status === "active";
  const status = STATUS_CONFIG[module.status];

  const content = (
    <>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors sm:h-12 sm:w-12 ${
            isActive
              ? "bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white"
              : "bg-slate-100 text-slate-500"
          }`}
        >
          <Icon size={23} strokeWidth={1.9} aria-hidden="true" />
        </div>

        <span
          className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:text-xs ${status.className}`}
        >
          {status.label}
        </span>
      </div>

      <div className="mt-4 min-w-0 flex-1 sm:mt-5">
        <h2 className="break-words text-base font-bold leading-6 text-slate-900 sm:text-lg">
          {module.name}
        </h2>

        {module.shortDescription ? (
          <p className="mt-1 break-words text-xs font-medium leading-5 text-slate-500 sm:text-sm">
            {module.shortDescription}
          </p>
        ) : null}

        {module.description ? (
          <p className="mt-2 break-words text-sm leading-5 text-slate-600 sm:leading-6">
            {module.description}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:mt-5 sm:pt-4">
        <span
          className={`text-sm font-semibold ${
            isActive ? "text-blue-700" : "text-slate-400"
          }`}
        >
          {isActive ? "Open module" : "Unavailable"}
        </span>

        {isActive ? (
          <ArrowRight
            size={18}
            className="shrink-0 text-blue-600 transition-transform group-hover:translate-x-1"
            aria-hidden="true"
          />
        ) : (
          <LockKeyhole
            size={17}
            className="shrink-0 text-slate-400"
            aria-hidden="true"
          />
        )}
      </div>
    </>
  );

  const cardClass =
    "group flex min-h-[190px] min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 sm:min-h-[210px] sm:rounded-3xl sm:p-5";

  if (!isActive) {
    return (
      <div
        aria-disabled="true"
        className={`${cardClass} cursor-not-allowed opacity-75`}
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={module.href}
      className={`${cardClass} hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 active:scale-[0.99]`}
    >
      {content}
    </Link>
  );
}

export default async function AdminHubPage() {
  const admin = await requireAdmin();

  if (!admin) {
    return (
      <main className="flex min-h-[65vh] items-center justify-center px-4 py-8">
        <section className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <LockKeyhole size={25} aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900 sm:text-xl">
            Admin access required
          </h1>
          <p className="mt-2 text-sm leading-5 text-slate-600">
            Please sign in with an administrator account.
          </p>
          <Link
            href="/admin/login"
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 sm:w-auto"
          >
            Go to login
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </main>
    );
  }

  const adminName = getAdminName(admin);
  const modules = [...ADMIN_MODULES].sort((a, b) => a.sortOrder - b.sortOrder);
  const activeModules = modules.filter(
    (module) => module.status === "active"
  ).length;

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1600px] space-y-5 px-3 py-4 sm:space-y-7 sm:px-5 sm:py-6 lg:px-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-5 text-white shadow-lg sm:rounded-3xl sm:p-8">
        <div
          className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl sm:h-64 sm:w-64"
          aria-hidden="true"
        />

        <div className="relative flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-300 sm:text-sm">
              <LayoutGrid size={16} aria-hidden="true" />
              Admin Hub
            </div>
            <h1 className="mt-2 break-words text-2xl font-bold tracking-tight sm:mt-3 sm:text-3xl lg:text-4xl">
              Welcome, {adminName}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-5 text-slate-300 sm:mt-3 sm:leading-6">
              Manage your business modules from one place.
            </p>
          </div>

          <div className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-3 sm:w-auto sm:min-w-[170px] sm:rounded-2xl sm:px-4">
            <CheckCircle2
              size={21}
              className="shrink-0 text-emerald-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400 sm:text-xs">
                System status
              </p>
              <p className="text-sm font-semibold text-white">Operational</p>
            </div>
          </div>
        </div>
      </section>

      <section className="min-w-0">
        <div className="mb-4 flex min-w-0 flex-col gap-2 sm:mb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Business modules
            </h2>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Choose a module to continue.
            </p>
          </div>

          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:text-sm">
            <CheckCircle2 size={15} aria-hidden="true" />
            {activeModules} / {modules.length} active
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 min-[520px]:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {modules.map((module) => (
            <ModuleCard key={module.id} module={module} />
          ))}
        </div>
      </section>
    </main>
  );
}
