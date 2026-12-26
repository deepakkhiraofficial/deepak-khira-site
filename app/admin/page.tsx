import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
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
  if (typeof admin === "object" && admin !== null && "name" in admin) {
    return String(admin.name || "Administrator");
  }

  return "Administrator";
}

function ModuleCard({ module }: { module: AdminModule }) {
  const Icon = MODULE_ICONS[module.icon] ?? LayoutGrid;
  const isActive = module.status === "active";

  const statusConfig = {
    active: {
      label: "Active",
      className: "bg-emerald-50 text-emerald-700",
    },
    "coming-soon": {
      label: "Coming Soon",
      className: "bg-amber-50 text-amber-700",
    },
    disabled: {
      label: "Disabled",
      className: "bg-slate-100 text-slate-600",
    },
  } as const;

  const status = statusConfig[module.status];

  const content = (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white">
          <Icon size={27} strokeWidth={1.8} />
        </div>

        <span
          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${status.className}`}
        >
          {status.label}
        </span>
      </div>

      <div className="mt-6">
        <h2 className="text-xl font-bold text-slate-900">{module.name}</h2>

        <p className="mt-1 text-sm font-medium text-slate-500">
          {module.shortDescription}
        </p>

        <p className="mt-4 min-h-12 text-sm leading-6 text-slate-600">
          {module.description}
        </p>
      </div>

      <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
        <span className="text-sm font-semibold text-blue-700">
          {isActive ? "Open Module" : "Not Available"}
        </span>

        {isActive ? (
          <ArrowRight
            size={19}
            className="text-blue-600 transition-transform group-hover:translate-x-1"
          />
        ) : (
          <LockKeyhole size={18} className="text-slate-400" />
        )}
      </div>
    </>
  );

  const cardClass =
    "group flex h-full flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200";

  if (!isActive) {
    return (
      <div
        aria-disabled="true"
        className={`${cardClass} cursor-not-allowed opacity-70`}
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={module.href}
      className={`${cardClass} hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2`}
    >
      {content}
    </Link>
  );
}

export default async function AdminHubPage() {
  const admin = await requireAdmin();

  if (!admin) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="max-w-md rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
          <LockKeyhole size={40} className="mx-auto text-red-500" />

          <h1 className="mt-4 text-xl font-bold text-red-900">
            Admin Authorization Required
          </h1>

          <p className="mt-2 text-sm text-red-700">
            Please login as administrator to access the Admin Hub.
          </p>

          <Link
            href="/admin/login"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
          >
            Go to Login
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  const adminName = getAdminName(admin);

  const modules = [...ADMIN_MODULES].sort((a, b) => a.sortOrder - b.sortOrder);

  const activeModules = modules.filter(
    (module) => module.status === "active"
  ).length;

  return (
    <main className="space-y-8">
      {/* HEADER */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-xl sm:p-9">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-blue-300">
              <LayoutGrid size={17} />
              Central Administration
            </div>

            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Welcome back, {adminName}
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
              Manage your e-commerce, distributor operations and GST billing
              from one centralized administration hub.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
            <CheckCircle2 size={22} className="text-emerald-400" />

            <div>
              <p className="text-xs text-slate-400">Admin System</p>
              <p className="text-sm font-semibold text-white">Operational</p>
            </div>
          </div>
        </div>
      </section>

      {/* MODULE OVERVIEW */}
      <section>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Business Modules
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Select a module to access its dedicated dashboard.
            </p>
          </div>

          <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
            <CheckCircle2 size={17} />
            {activeModules} of {modules.length} modules active
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((module) => (
            <ModuleCard key={module.id} module={module} />
          ))}
        </div>
      </section>

      {/* FOOTER INFORMATION */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
            <Clock3 size={20} />
          </div>

          <div>
            <h3 className="font-semibold text-slate-900">
              Centralized Administration
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-500">
              Each business module has its own dashboard and navigation
              structure. Additional modules can be registered through the
              central module configuration.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
