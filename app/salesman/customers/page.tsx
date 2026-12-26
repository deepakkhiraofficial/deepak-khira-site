"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Users,
  Phone,
  MapPin,
  Building2,
  UserRound,
  AlertCircle,
  X,
  ExternalLink,
  ClipboardList,
} from "lucide-react";

type Customer = {
  id: string;
  customerName: string;
  businessName?: string;
  phone: string;
  alternatePhone?: string;
  address?: string;
};

type CustomersApiResponse = {
  success?: boolean;
  message?: string;
  customers?: Customer[];
  data?: Customer[] | { customers?: Customer[] };
};

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.text();

  if (!body.trim()) {
    throw new Error(
      `Server returned an empty response (HTTP ${response.status}).`
    );
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error(
      `Server returned an invalid response (HTTP ${response.status}).`
    );
  }
}

function normalizeCustomers(payload: CustomersApiResponse): Customer[] {
  const data = payload.data;
  const rows =
    payload.customers ?? (Array.isArray(data) ? data : data?.customers);

  if (!Array.isArray(rows)) return [];

  return rows.filter((item): item is Customer =>
    Boolean(
      item &&
      typeof item.id === "string" &&
      typeof item.customerName === "string" &&
      typeof item.phone === "string"
    )
  );
}

export default function SalesmanCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadCustomers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      const response = await fetch("/api/salesman/customers", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const result = await readJson<CustomersApiResponse>(response);

      if (!response.ok || !result.success) {
        throw new Error(
          result.message ||
            `Unable to load customers (HTTP ${response.status}).`
        );
      }

      setCustomers(normalizeCustomers(result));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load customers."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;

    return customers.filter((customer) =>
      [
        customer.customerName,
        customer.businessName,
        customer.phone,
        customer.alternatePhone,
        customer.address,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [customers, search]);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-800 p-5 text-white shadow-lg sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-200">
              Customer Management
            </p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              My Customers
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-blue-100">
              Quickly find customer contact details and connect with them during
              your field visits.
            </p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
            <Users size={28} />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-slate-500">
            <Users size={16} />
            <span className="text-xs font-semibold">Total Customers</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
            {loading ? "—" : customers.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-slate-500">
            <Search size={16} />
            <span className="text-xs font-semibold">Search Results</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-blue-700">
            {loading ? "—" : filteredCustomers.length}
          </p>
        </div>
        <div className="col-span-2 flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              Visit Management
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              Customer visits
            </p>
          </div>
          <Link
            href="/salesman/visits"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-800 transition hover:bg-blue-100"
            aria-label="Open customer visits"
          >
            <ClipboardList size={19} />
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-950">
              Customer Directory
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Search by name, shop, mobile number or address.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCustomers(true)}
            disabled={loading || refreshing}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="relative mt-4">
          <Search
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customer, shop, phone or address..."
            autoComplete="off"
            className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-10 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
            className="rounded-md p-1 hover:bg-red-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Users size={26} />
          </div>
          <h3 className="mt-4 font-bold text-slate-900">
            {search ? "No matching customers" : "No customers found"}
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            {search
              ? "Try another name, shop name or mobile number."
              : "Customers assigned to your account will appear here."}
          </p>
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="mt-4 text-sm font-bold text-blue-700 hover:text-blue-900"
            >
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredCustomers.map((customer) => (
            <article
              key={customer.id}
              className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-200 hover:shadow-md sm:p-5"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-800">
                  {customer.businessName ? (
                    <Building2 size={21} />
                  ) : (
                    <UserRound size={21} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="break-words font-extrabold text-slate-950">
                    {customer.customerName}
                  </h3>
                  <p className="mt-0.5 break-words text-sm text-slate-500">
                    {customer.businessName || "Individual Customer"}
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <a
                  href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}
                  className="flex min-h-10 items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-800"
                >
                  <Phone size={16} className="shrink-0" />
                  <span className="truncate">{customer.phone}</span>
                  <ExternalLink
                    size={13}
                    className="ml-auto shrink-0 opacity-60"
                  />
                </a>

                {customer.alternatePhone && (
                  <a
                    href={`tel:${customer.alternatePhone.replace(/[^\d+]/g, "")}`}
                    className="flex items-center gap-2 px-3 text-xs text-slate-500 hover:text-blue-700"
                  >
                    <Phone size={13} />
                    Alternate: {customer.alternatePhone}
                  </a>
                )}

                {customer.address && (
                  <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-slate-500">
                    <MapPin size={15} className="mt-0.5 shrink-0" />
                    <span className="break-words">{customer.address}</span>
                  </p>
                )}
              </div>

              <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                <a
                  href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-800"
                >
                  <Phone size={14} />
                  Call
                </a>
                <Link
                  href="/salesman/visits"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  <MapPin size={14} />
                  Start Visit
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && customers.length > 0 && (
        <p className="pb-2 text-center text-xs text-slate-400">
          Showing {filteredCustomers.length} of {customers.length} customers
        </p>
      )}
    </main>
  );
}
