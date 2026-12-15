"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  FileText,
  Eye,
  Plus,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  IndianRupee,
  Clock3,
  CheckCircle2,
  XCircle,
} from "lucide-react";

type SalesOrderStatus = "DRAFT" | "CONFIRMED" | "INVOICED" | "CANCELLED";

type SalesOrder = {
  _id: string;
  orderNumber: string;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  customerSnapshot?: {
    customerName?: string;
    businessName?: string;
  };
  grandTotal: number;
  status: SalesOrderStatus;
  supplyType: string;
};

type ApiResponse = {
  success: boolean;
  message?: string;
  data?: {
    orders: SalesOrder[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (date?: string | null) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusStyles: Record<SalesOrderStatus, string> = {
  DRAFT: "border-amber-200 bg-amber-50 text-amber-700",
  CONFIRMED: "border-blue-200 bg-blue-50 text-blue-700",
  INVOICED: "border-green-200 bg-green-50 text-green-700",
  CANCELLED: "border-red-200 bg-red-50 text-red-700",
};

export default function DistributorSalesPage() {
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const pageSize = 10;

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
      });

      if (search.trim()) params.set("search", search.trim());

      if (statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }

      const response = await fetch(
        `/api/admin/distributor/sales?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Sales orders load nahi ho sake.");
      }

      setOrders(result.data?.orders || []);
      setTotal(result.data?.total || 0);
      setTotalPages(result.data?.totalPages || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const filteredOrders = orders.filter((order) => {
    const orderDate = new Date(order.orderDate);
    const fromDate = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const toDate = dateTo ? new Date(`${dateTo}T23:59:59`) : null;

    return (
      (!fromDate || orderDate >= fromDate) && (!toDate || orderDate <= toDate)
    );
  });

  const pageSummary = {
    drafts: orders.filter((order) => order.status === "DRAFT").length,
    confirmed: orders.filter((order) => order.status === "CONFIRMED").length,
    invoiced: orders.filter((order) => order.status === "INVOICED").length,
    cancelled: orders.filter((order) => order.status === "CANCELLED").length,
  };

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
              <span>Distributor</span>
              <span>/</span>
              <span className="font-medium text-slate-800">Sales Orders</span>
            </div>

            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Sales Orders
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage retailer orders, order status and sales value.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={fetchOrders}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <Link
              href="/admin/distributor/sales/new"
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus size={18} />
              Create Sales Order
            </Link>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Orders"
            value={String(total)}
            subtitle="Matching all filters"
            icon={<FileText size={20} />}
            color="blue"
          />

          <SummaryCard
            title="Draft Orders"
            value={String(pageSummary.drafts)}
            subtitle="On current page"
            icon={<Clock3 size={20} />}
            color="orange"
          />

          <SummaryCard
            title="Confirmed Orders"
            value={String(pageSummary.confirmed)}
            subtitle="On current page"
            icon={<CheckCircle2 size={20} />}
            color="green"
          />

          <SummaryCard
            title="Invoiced Orders"
            value={String(pageSummary.invoiced)}
            subtitle="On current page"
            icon={<IndianRupee size={20} />}
            color="purple"
          />
        </div>

        {/* Filters */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <h2 className="font-semibold text-slate-900">Search & Filters</h2>

            <button
              type="button"
              onClick={clearFilters}
              className="text-left text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Clear all filters
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative lg:col-span-2">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                placeholder="Search order number or customer..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            >
              <option value="ALL">All Order Status</option>
              <option value="DRAFT">Draft</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="INVOICED">Invoiced</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <div className="flex items-center gap-2 text-sm text-slate-500">
              <CalendarDays size={17} />
              Date filters below
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                From Date
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                To Date
              </label>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </section>

        {/* Orders Table */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-slate-900">All Sales Orders</h2>
              <p className="mt-1 text-xs text-slate-500">
                Showing {filteredOrders.length} orders on this page
              </p>
            </div>

            <span className="text-xs text-slate-500">
              Page {page} of {Math.max(1, totalPages)}
            </span>
          </div>

          {error && (
            <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
              <button
                type="button"
                onClick={fetchOrders}
                className="ml-2 font-semibold underline"
              >
                Try again
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
              <RefreshCw size={26} className="animate-spin text-blue-600" />
              <p className="text-sm">Loading sales orders...</p>
            </div>
          ) : !error && filteredOrders.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-4 text-center">
              <div className="mb-4 rounded-full bg-blue-50 p-4 text-blue-600">
                <FileText size={32} />
              </div>

              <h3 className="font-semibold text-slate-900">
                No sales orders found
              </h3>

              <p className="mt-1 max-w-sm text-sm text-slate-500">
                No orders match your filters. Create your first sales order or
                clear the filters.
              </p>

              <Link
                href="/admin/distributor/sales/new"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Create Sales Order
              </Link>
            </div>
          ) : !error ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[950px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Order</th>
                      <th className="px-5 py-4 font-semibold">Customer</th>
                      <th className="px-5 py-4 font-semibold">Order Date</th>
                      <th className="px-5 py-4 font-semibold">Delivery Date</th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Amount
                      </th>
                      <th className="px-5 py-4 font-semibold">Supply</th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                      <th className="px-5 py-4 text-center font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((order) => {
                      const customerName =
                        order.customerSnapshot?.businessName ||
                        order.customerSnapshot?.customerName ||
                        "Unknown Customer";

                      return (
                        <tr
                          key={order._id}
                          className="transition hover:bg-slate-50"
                        >
                          <td className="px-5 py-4">
                            <p className="font-semibold text-slate-900">
                              {order.orderNumber}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Sales Order
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-medium text-slate-800">
                              {customerName}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {order.customerSnapshot?.customerName || ""}
                            </p>
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {formatDate(order.orderDate)}
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {formatDate(order.expectedDeliveryDate)}
                          </td>

                          <td className="px-5 py-4 text-right font-semibold text-slate-900">
                            {money(order.grandTotal)}
                          </td>

                          <td className="px-5 py-4 text-xs text-slate-600">
                            {order.supplyType.replaceAll("_", " ")}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusStyles[order.status]}`}
                            >
                              {order.status}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-center justify-center">
                              <Link
                                href={`/admin/distributor/sales/${order._id}`}
                                title="View Sales Order"
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-blue-600 transition hover:border-blue-200 hover:bg-blue-50"
                              >
                                <Eye size={17} />
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-4 py-4 sm:flex-row sm:items-center">
                <p className="text-xs text-slate-500">
                  Showing {total === 0 ? 0 : (page - 1) * pageSize + 1}
                  {" - "}
                  {Math.min(page * pageSize, total)}
                  {" of "}
                  {total} orders
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1 || loading}
                    className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={17} />
                  </button>

                  <span className="px-2 text-sm font-medium text-slate-700">
                    {page} / {Math.max(1, totalPages)}
                  </span>

                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages || loading}
                    className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </section>

        <p className="text-xs text-slate-400">
          Draft Sales Orders do not deduct product stock. Stock is managed
          through the existing invoice issue workflow.
        </p>
      </div>
    </main>
  );
}

function SummaryCard({
  title,
  value,
  subtitle,
  icon,
  color,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
  color: "blue" | "green" | "orange" | "purple";
}) {
  const colors = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-green-50 text-green-600",
    orange: "bg-orange-50 text-orange-600",
    purple: "bg-purple-50 text-purple-600",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <h3 className="mt-2 text-xl font-bold text-slate-900">{value}</h3>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>

        <div className={`rounded-xl p-3 ${colors[color]}`}>{icon}</div>
      </div>
    </div>
  );
}
