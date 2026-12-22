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
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            GST Billing / Customers
          </p>

          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Customer Management
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage customers, GSTIN, billing addresses and balances.
          </p>
        </div>

        <Link
          href="/admin/distributor/billing-customers/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700"
        >
          <Plus size={17} />
          Add Customer
        </Link>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Total Customers</p>
            <Users className="text-blue-500" size={20} />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {customers.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">GST Registered</p>
            <Building2 className="text-green-600" size={20} />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {customers.filter((c) => c.customerType === "REGISTERED").length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Opening Receivable</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            ₹{totalReceivable.toFixed(2)}
          </p>
        </div>
      </div>

      {/* Customer Directory */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Customer Directory</h2>
            <p className="mt-1 text-xs text-slate-500">
              Search by customer name, mobile number or GSTIN.
            </p>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customers..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {error && (
          <div className="m-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <RefreshCw size={17} className="animate-spin" />
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <UserRound size={34} className="mx-auto text-slate-400" />
            <h3 className="mt-3 font-bold text-slate-800">
              No customers found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Add your first customer to start GST billing.
            </p>
            <Link
              href="/admin/distributor/billing-customers/new"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus size={16} />
              Add Customer
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Customer</th>
                  <th className="px-5 py-4">Contact</th>
                  <th className="px-5 py-4">GSTIN</th>
                  <th className="px-5 py-4">Type</th>
                  <th className="px-5 py-4">Location</th>
                  <th className="px-5 py-4">Opening Balance</th>
                  <th className="px-5 py-4 text-center">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {customers.map((customer) => (
                  <tr key={customer._id} className="hover:bg-slate-50">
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
                        <Phone size={14} />
                        {customer.phone}
                      </div>
                      {customer.email && (
                        <p className="mt-1 text-xs text-slate-400">
                          {customer.email}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4 text-xs text-slate-600">
                      {customer.gstin || "Unregistered"}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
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
                        <MapPin size={14} />
                        {[
                          customer.billingAddress?.city,
                          customer.billingAddress?.state,
                        ]
                          .filter(Boolean)
                          .join(", ") || "—"}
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

                    {/* Actions */}
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-center gap-2">
                        <Link
                          href={`/admin/distributor/billing-customers/${customer._id}`}
                          title="View Customer"
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <Eye size={16} />
                        </Link>

                        <Link
                          href={`/admin/distributor/billing-customers/${customer._id}/edit`}
                          title="Edit Customer"
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-600"
                        >
                          <Pencil size={16} />
                        </Link>

                        <button
                          type="button"
                          onClick={() => handleDelete(customer)}
                          disabled={deletingId === customer._id}
                          title="Soft Delete Customer"
                          className="rounded-lg border border-slate-200 p-2 text-red-500 hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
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
        )}

        <div className="flex justify-end border-t border-slate-100 p-4">
          <button
            type="button"
            onClick={fetchCustomers}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </section>
    </div>
  );
}
