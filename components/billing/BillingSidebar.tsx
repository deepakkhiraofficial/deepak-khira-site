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

  return (
    <aside className="w-full shrink-0 rounded-2xl border border-slate-200 bg-white p-3 lg:w-60">
      <div className="mb-3 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-400">
        Billing Workspace
      </div>

      <nav className="space-y-1">
        {links.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/dashboard/billing"
              ? pathname === href
              : pathname.startsWith(href);

          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                active
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="my-3 border-t border-slate-100" />

      <Link
        href="/dashboard"
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-slate-50"
      >
        <ArrowLeft size={18} />
        Main Dashboard
      </Link>
    </aside>
  );
}
