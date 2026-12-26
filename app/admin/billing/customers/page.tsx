"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  RefreshCw,
  Users,
  UserRound,
  Building2,
  Phone,
  MapPin,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";

type BillingCustomer = {
  _id: string;
  customerName: string;
  businessName?: string;
  customerType: string;
  gstin?: string;
  phone: string;
  email?: string;
  billingAddress?: {
    city?: string;
    state?: string;
  };
  openingBalance: number;
  balanceType: string;
};

export default function BillingCustomersPage() {
  const [customers, setCustomers] = useState<BillingCustomer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        search,
        page: "1",
        limit: "100",
      });

      const response = await fetch(`/api/admin/billing/customers?${params}`, {
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch customers.");
      }

      setCustomers(result.data?.customers || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load customers."
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const handleDelete = async (customer: BillingCustomer) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${customer.customerName}?\n\nCustomer will be moved to inactive records.`
    );

    if (!confirmed) return;

    setDeletingId(customer._id);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/billing/customers/${customer._id}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete customer.");
      }

      setCustomers((previous) =>
        previous.filter((item) => item._id !== customer._id)
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete customer."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const totalReceivable = customers
    .filter((c) => c.balanceType === "RECEIVABLE")
    .reduce((sum, c) => sum + Number(c.openingBalance || 0), 0);

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6 lg:px-6">
      {/* Header */}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 sm:text-xs">
            GST Billing / Customers
          </p>
          <h1 className="mt-1.5 text-xl font-bold leading-tight text-slate-900 sm:mt-2 sm:text-2xl lg:text-3xl">
            Customer Management
          </h1>
          <p className="mt-1 text-sm leading-5 text-slate-500">
            Manage customers, GSTIN, billing addresses and balances.
          </p>
        </div>

        <Link
          href="/admin/distributor/billing-customers/new"
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 sm:w-auto sm:px-5"
        >
          <Plus size={17} />
          Add Customer
        </Link>
      </div>

      {/* Statistics */}
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3 sm:gap-4">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-500">Total Customers</p>
            <Users className="shrink-0 text-blue-500" size={20} />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {customers.length}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-500">GST Registered</p>
            <Building2 className="shrink-0 text-green-600" size={20} />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {customers.filter((c) => c.customerType === "REGISTERED").length}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-2 sm:p-5 xl:col-span-1">
          <p className="text-sm text-slate-500">Opening Receivable</p>
          <p className="mt-2 break-words text-2xl font-bold tabular-nums text-slate-900">
            ₹{totalReceivable.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Customer Directory */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-w-0 flex-col gap-3 border-b border-slate-100 p-3 sm:p-5 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900">Customer Directory</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Search by customer name, mobile number or GSTIN.
            </p>
          </div>

          <div className="relative w-full min-w-0 md:max-w-xs">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customers..."
              aria-label="Search customers by name, mobile number or GSTIN"
              className="min-h-11 w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-base outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 sm:text-sm"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mx-3 mt-3 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700 sm:mx-5 sm:mt-5 sm:p-4"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500">
            <RefreshCw size={17} className="animate-spin" />
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="px-4 py-12 text-center sm:px-5 sm:py-14">
            <UserRound size={34} className="mx-auto text-slate-400" />
            <h3 className="mt-3 font-bold text-slate-800">
              No customers found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Add your first customer to start GST billing.
            </p>
            <Link
              href="/admin/distributor/billing-customers/new"
              className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              <Plus size={16} />
              Add Customer
            </Link>
          </div>
        ) : (
          <>
            {/* Mobile customer cards */}
            <div className="grid min-w-0 grid-cols-1 gap-3 p-3 md:hidden">
              {customers.map((customer) => (
                <article
                  key={customer._id}
                  className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-sm font-bold text-slate-900">
                        {customer.customerName}
                      </h3>
                      {customer.businessName && (
                        <p className="mt-0.5 break-words text-xs text-slate-500">
                          {customer.businessName}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
                        customer.customerType === "REGISTERED"
                          ? "bg-green-50 text-green-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {customer.customerType === "REGISTERED"
                        ? "Registered"
                        : "Unregistered"}
                    </span>
                  </div>

                  <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 border-t border-slate-100 pt-3 min-[380px]:grid-cols-2">
                    <div className="flex min-w-0 items-start gap-2 text-sm text-slate-600">
                      <Phone
                        size={15}
                        className="mt-0.5 shrink-0 text-slate-400"
                      />
                      <span className="break-all">{customer.phone}</span>
                    </div>
                    <div className="flex min-w-0 items-start gap-2 text-sm text-slate-600">
                      <MapPin
                        size={15}
                        className="mt-0.5 shrink-0 text-slate-400"
                      />
                      <span className="break-words">
                        {[
                          customer.billingAddress?.city,
                          customer.billingAddress?.state,
                        ]
                          .filter(Boolean)
                          .join(", ") || "Location not available"}
                      </span>
                    </div>
                    <div className="min-w-0 min-[380px]:col-span-2">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                        GSTIN
                      </p>
                      <p className="mt-0.5 break-all text-xs text-slate-600">
                        {customer.gstin || "Unregistered"}
                      </p>
                    </div>
                    {customer.email && (
                      <div className="min-w-0 min-[380px]:col-span-2">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                          Email
                        </p>
                        <p className="mt-0.5 break-all text-xs text-slate-600">
                          {customer.email}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex min-w-0 items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">
                        Opening Balance
                      </p>
                      <p className="mt-0.5 break-words text-sm font-bold text-slate-800">
                        ₹{Number(customer.openingBalance || 0).toFixed(2)}
                        <span className="ml-1 text-xs font-normal text-slate-500">
                          (
                          {customer.balanceType === "PAYABLE"
                            ? "Payable"
                            : "Receivable"}
                          )
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/admin/distributor/billing-customers/${customer._id}`}
                        title="View Customer"
                        aria-label={`View ${customer.customerName}`}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
                      >
                        <Eye size={16} />
                      </Link>
                      <Link
                        href={`/admin/distributor/billing-customers/${customer._id}/edit`}
                        title="Edit Customer"
                        aria-label={`Edit ${customer.customerName}`}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-600"
                      >
                        <Pencil size={16} />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(customer)}
                        disabled={deletingId === customer._id}
                        title="Soft Delete Customer"
                        aria-label={`Delete ${customer.customerName}`}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 p-2 text-red-500 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {deletingId === customer._id ? (
                          <RefreshCw size={16} className="animate-spin" />
                        ) : (
                          <Trash2 size={16} />
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Tablet and desktop table */}
            <div className="hidden w-full overflow-x-auto md:block">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="whitespace-nowrap px-5 py-4">Customer</th>
                    <th className="whitespace-nowrap px-5 py-4">Contact</th>
                    <th className="whitespace-nowrap px-5 py-4">GSTIN</th>
                    <th className="whitespace-nowrap px-5 py-4">Type</th>
                    <th className="whitespace-nowrap px-5 py-4">Location</th>
                    <th className="whitespace-nowrap px-5 py-4">
                      Opening Balance
                    </th>
                    <th className="whitespace-nowrap px-5 py-4 text-center">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {customers.map((customer) => (
                    <tr
                      key={customer._id}
                      className="transition hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-800">
                          {customer.customerName}
                        </p>
                        {customer.businessName && (
                          <p className="mt-1 text-xs text-slate-400">
                            {customer.businessName}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 text-slate-600">
                          <Phone size={14} className="shrink-0" />
                          <span>{customer.phone}</span>
                        </div>
                        {customer.email && (
                          <p className="mt-1 break-all text-xs text-slate-400">
                            {customer.email}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-600">
                        {customer.gstin || "Unregistered"}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${
                            customer.customerType === "REGISTERED"
                              ? "bg-green-50 text-green-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {customer.customerType === "REGISTERED"
                            ? "Registered"
                            : "Unregistered"}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        <div className="flex items-center gap-1">
                          <MapPin size={14} className="shrink-0" />
                          <span>
                            {[
                              customer.billingAddress?.city,
                              customer.billingAddress?.state,
                            ]
                              .filter(Boolean)
                              .join(", ") || "—"}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4 font-semibold text-slate-700">
                        ₹{Number(customer.openingBalance || 0).toFixed(2)}
                        <p className="mt-1 text-xs font-normal text-slate-400">
                          {customer.balanceType === "PAYABLE"
                            ? "Payable"
                            : "Receivable"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <Link
                            href={`/admin/distributor/billing-customers/${customer._id}`}
                            title="View Customer"
                            aria-label={`View ${customer.customerName}`}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
                          >
                            <Eye size={16} />
                          </Link>

                          <Link
                            href={`/admin/distributor/billing-customers/${customer._id}/edit`}
                            title="Edit Customer"
                            aria-label={`Edit ${customer.customerName}`}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-600"
                          >
                            <Pencil size={16} />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleDelete(customer)}
                            disabled={deletingId === customer._id}
                            title="Soft Delete Customer"
                            aria-label={`Delete ${customer.customerName}`}
                            className="rounded-lg border border-slate-200 p-2 text-red-500 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === customer._id ? (
                              <RefreshCw size={16} className="animate-spin" />
                            ) : (
                              <Trash2 size={16} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex justify-end border-t border-slate-100 p-3 sm:p-4">
          <button
            type="button"
            onClick={fetchCustomers}
            disabled={loading}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </section>
    </main>
  );
}
