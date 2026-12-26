"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Package,
  MapPin,
  Users,
  UserRound,
  ChartNoAxesCombined,
  ArrowUpRight,
  Store,
  ShieldCheck,
} from "lucide-react";

type SalesmanUser = {
  id: string;
  name: string;
  email: string;
  businessProfile?: {
    legalName?: string;
    tradeName?: string;
  };
};

const shortcuts = [
  {
    title: "My Stock",
    description: "View assigned products and live inventory.",
    href: "/salesman/stock",
    icon: Package,
    color: "bg-blue-100 text-blue-800",
  },
  {
    title: "Customer Visits",
    description: "Check-in, check-out and visit history.",
    href: "/salesman/visits",
    icon: MapPin,
    color: "bg-emerald-100 text-emerald-800",
  },
  {
    title: "Customers",
    description: "Find your assigned customers.",
    href: "/salesman/customers",
    icon: Users,
    color: "bg-violet-100 text-violet-800",
  },
  {
    title: "My Profile",
    description: "View your account information.",
    href: "/salesman/profile",
    icon: UserRound,
    color: "bg-amber-100 text-amber-800",
  },
  {
    title: "Performance",
    description: "Review your sales activity.",
    href: "/salesman/performance",
    icon: ChartNoAxesCombined,
    color: "bg-cyan-100 text-cyan-800",
  },
];

export default function SalesmanDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<SalesmanUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await fetch("/api/salesman/me", {
          credentials: "include",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.success || !data.user) {
          router.replace("/salesman/login");
          return;
        }

        if (active) setUser(data.user);
      } catch {
        router.replace("/salesman/login");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();

    return () => {
      active = false;
    };
  }, [router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-800 border-t-transparent" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            Loading dashboard...
          </p>
        </div>
      </div>
    );
  }

  const business = user.businessProfile;

  return (
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-800 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-blue-100">
              <ShieldCheck size={14} />
              Salesman Workspace
            </span>

            <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">
              Welcome, {user.name}
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-relaxed text-blue-100">
              Manage your assigned stock, customers and daily field activities
              from one place.
            </p>
          </div>

          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
            <Store size={32} />
          </div>
        </div>

        <div className="mt-7 border-t border-white/15 pt-4">
          <p className="text-xs font-medium text-blue-200">Assigned Business</p>
          <p className="mt-1 break-words text-base font-bold">
            {business?.tradeName || business?.legalName || "Business Profile"}
          </p>
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-xl font-extrabold text-slate-950">
            Quick Access
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose what you want to manage.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shortcuts.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-md"
              >
                <div className="flex items-start justify-between">
                  <div className={`rounded-xl p-3 ${item.color}`}>
                    <Icon size={23} />
                  </div>
                  <ArrowUpRight
                    size={19}
                    className="text-slate-400 transition group-hover:text-blue-700"
                  />
                </div>

                <h3 className="mt-5 font-extrabold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">
                  {item.description}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-slate-100 p-3 text-slate-700">
            <UserRound size={22} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900">Account Information</h3>
            <p className="mt-1 break-all text-sm text-slate-500">
              {user.email}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
