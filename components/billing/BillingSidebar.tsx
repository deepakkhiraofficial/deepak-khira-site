"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FilePlus2, Users, ArrowLeft } from "lucide-react";

const links = [
  {
    href: "/dashboard/billing",
    label: "Overview",
    icon: LayoutDashboard,
  },
  {
    href: "/dashboard/billing/create",
    label: "Create Invoice",
    icon: FilePlus2,
  },
  {
    href: "/dashboard/billing/customers",
    label: "Customers",
    icon: Users,
  },
];

export default function BillingSidebar() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/dashboard/billing") {
      return pathname === href;
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const focusStyles =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#14120D]";

  return (
    <aside className="w-full min-w-0 shrink-0 rounded-2xl border border-slate-200 bg-white p-3 dark:border-[#3A3324] dark:bg-[#14120D] lg:sticky lg:top-6 lg:w-60 lg:self-start">
      <div className="mb-2 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-400">
        Billing Workspace
      </div>

      <nav
        aria-label="Billing navigation"
        className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin] [-webkit-overflow-scrolling:touch] lg:flex-col lg:overflow-x-visible lg:pb-0"
      >
        {links.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${focusStyles} lg:w-full lg:gap-3 ${
                active
                  ? "bg-[#D4AF37]/15 text-[#9A7410] dark:text-[#D4AF37]"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
              }`}
            >
              <Icon size={18} className="shrink-0" />
              <span className="whitespace-nowrap">{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="my-3 hidden border-t border-slate-100 dark:border-[#3A3324] lg:block" />

      <Link
        href="/dashboard"
        className={`mt-2 flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white ${focusStyles} lg:mt-0 lg:w-full`}
      >
        <ArrowLeft size={18} className="shrink-0" />
        <span className="whitespace-nowrap">Main Dashboard</span>
      </Link>
    </aside>
  );
}
