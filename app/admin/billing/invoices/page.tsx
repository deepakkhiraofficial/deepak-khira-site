"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  FileText,
  Eye,
  RefreshCw,
  IndianRupee,
  CheckCircle2,
  Clock,
  XCircle,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Send,
  Trash2,
} from "lucide-react";

type Invoice = {
  _id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string | null;
  invoiceType: "TAX_INVOICE" | "BILL_OF_SUPPLY";
  status: "DRAFT" | "ISSUED" | "CANCELLED";
  customerSnapshot?: {
    businessName?: string;
    customerName?: string;
  };
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
};

type ApiResponse = {
  success: boolean;
  message?: string;
  data?: {
    invoices: Invoice[];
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
  }).format(value || 0);

const formatDate = (date?: string | null) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusStyle: Record<string, string> = {
  DRAFT: "bg-amber-50 text-amber-700 border-amber-200",
  ISSUED: "bg-green-50 text-green-700 border-green-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
  PAID: "bg-green-50 text-green-700 border-green-200",
  PARTIAL: "bg-blue-50 text-blue-700 border-blue-200",
  UNPAID: "bg-orange-50 text-orange-700 border-orange-200",
};

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const pageSize = 10;

  const fetchInvoices = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "/api/admin/billing/invoices?page=1&limit=100",
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Invoices load nahi ho sake.");
      }

      setInvoices(result.data?.invoices || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, []);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((invoice) => {
      const customerName =
        invoice.customerSnapshot?.businessName ||
        invoice.customerSnapshot?.customerName ||
        "";

      const searchText =
        `${invoice.invoiceNumber} ${customerName}`.toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "ALL" || invoice.status === statusFilter;

      const matchesPayment =
        paymentFilter === "ALL" || invoice.paymentStatus === paymentFilter;

      const invoiceDate = new Date(invoice.invoiceDate);
      const fromDate = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
      const toDate = dateTo ? new Date(`${dateTo}T23:59:59`) : null;

      const matchesFrom = !fromDate || invoiceDate >= fromDate;
      const matchesTo = !toDate || invoiceDate <= toDate;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesPayment &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [invoices, search, statusFilter, paymentFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));

  const currentPage = Math.min(page, totalPages);

  const paginatedInvoices = filteredInvoices.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const summary = useMemo(() => {
    return filteredInvoices.reduce(
      (acc, invoice) => {
        acc.total += Number(invoice.grandTotal || 0);
        acc.paid += Number(invoice.amountPaid || 0);
        acc.pending += Number(invoice.balanceDue || 0);

        if (invoice.status === "DRAFT") acc.drafts += 1;
        if (invoice.status === "ISSUED") acc.issued += 1;

        return acc;
      },
      {
        total: 0,
        paid: 0,
        pending: 0,
        drafts: 0,
        issued: 0,
      }
    );
  }, [filteredInvoices]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setPaymentFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleStatus = (value: string) => {
    setStatusFilter(value);
    setPage(1);
  };

  const handlePayment = (value: string) => {
    setPaymentFilter(value);
    setPage(1);
  };

  const handleInvoiceAction = async (
    invoiceId: string,
    action: "ISSUE" | "DELETE"
  ) => {
    const invoice = invoices.find((item) => item._id === invoiceId);

    if (!invoice) return;

    if (action === "ISSUE") {
      if (invoice.status !== "DRAFT") return;

      const confirmed = window.confirm(
        `Are you sure you want to issue invoice ${invoice.invoiceNumber}?`
      );

      if (!confirmed) return;
    }

    if (action === "DELETE") {
      if (invoice.status !== "DRAFT") return;

      const confirmed = window.confirm(
        `Are you sure you want to permanently delete draft invoice ${invoice.invoiceNumber}? This action cannot be undone.`
      );

      if (!confirmed) return;
    }

    try {
      setActionLoading(`${invoiceId}-${action}`);
      setError("");

      const response = await fetch(`/api/admin/billing/invoices/${invoiceId}`, {
        method: action === "ISSUE" ? "PATCH" : "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        ...(action === "ISSUE"
          ? {
              body: JSON.stringify({ action: "ISSUE" }),
            }
          : {}),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Invoice action failed.");
      }

      await fetchInvoices();

      window.alert(
        action === "ISSUE"
          ? "Invoice issued successfully."
          : "Draft invoice deleted successfully."
      );
    } catch (err) {
      window.alert(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setActionLoading(null);
    }
  };


  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
              <span>Billing</span>
              <span>/</span>
              <span className="text-slate-800">Invoices</span>
            </div>

            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Invoices
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage your GST invoices, payments and outstanding balances.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={fetchInvoices}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <Link
              href="/admin/distributor/invoices/new"
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus size={18} />
              Create Invoice
            </Link>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Invoice Value"
            value={money(summary.total)}
            icon={<FileText size={20} />}
            color="blue"
          />

          <SummaryCard
            title="Total Received"
            value={money(summary.paid)}
            icon={<CheckCircle2 size={20} />}
            color="green"
          />

          <SummaryCard
            title="Pending Amount"
            value={money(summary.pending)}
            icon={<IndianRupee size={20} />}
            color="orange"
          />

          <SummaryCard
            title="Total Invoices"
            value={String(filteredInvoices.length)}
            subtitle={`${summary.issued} issued · ${summary.drafts} drafts`}
            icon={<Clock size={20} />}
            color="purple"
          />
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <h2 className="font-semibold text-slate-900">Search & Filters</h2>

            <button
              onClick={clearFilters}
              className="text-left text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Clear all filters
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Search invoice or customer..."
                value={search}
                onChange={(e) => handleSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => handleStatus(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            >
              <option value="ALL">All Invoice Status</option>
              <option value="DRAFT">Draft</option>
              <option value="ISSUED">Issued</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => handlePayment(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            >
              <option value="ALL">All Payment Status</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIAL">Partial</option>
              <option value="PAID">Paid</option>
            </select>

            <div className="flex items-center gap-2 text-sm text-slate-500">
              <CalendarDays size={17} />
              <span>Date filters below</span>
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
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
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
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Invoice Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-slate-900">All Invoices</h2>
              <p className="mt-1 text-xs text-slate-500">
                Showing {filteredInvoices.length} matching invoices
              </p>
            </div>

            <span className="text-xs text-slate-500">
              Page {currentPage} of {totalPages}
            </span>
          </div>

          {error && (
            <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
              <button
                onClick={fetchInvoices}
                className="ml-2 font-semibold underline"
              >
                Try again
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
              <RefreshCw size={26} className="animate-spin text-blue-600" />
              <p className="text-sm">Loading invoices...</p>
            </div>
          ) : !error && paginatedInvoices.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-4 text-center">
              <div className="mb-4 rounded-full bg-blue-50 p-4 text-blue-600">
                <FileText size={32} />
              </div>

              <h3 className="font-semibold text-slate-900">
                No invoices found
              </h3>

              <p className="mt-1 max-w-sm text-sm text-slate-500">
                No invoices match your filters. Create your first invoice or
                clear the filters.
              </p>

              <Link
                href="/admin/distributor/invoices/new"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Create Invoice
              </Link>
            </div>
          ) : !error ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Invoice</th>
                      <th className="px-5 py-4 font-semibold">Customer</th>
                      <th className="px-5 py-4 font-semibold">Date</th>
                      <th className="px-5 py-4 font-semibold">Due Date</th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Total
                      </th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Paid
                      </th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Balance
                      </th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                      <th className="px-5 py-4 text-center font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {paginatedInvoices.map((invoice) => {
                      const customerName =
                        invoice.customerSnapshot?.businessName ||
                        invoice.customerSnapshot?.customerName ||
                        "Unknown Customer";

                      return (
                        <tr
                          key={invoice._id}
                          className="transition hover:bg-slate-50"
                        >
                          <td className="px-5 py-4">
                            <p className="font-semibold text-slate-900">
                              {invoice.invoiceNumber}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {invoice.invoiceType === "TAX_INVOICE"
                                ? "Tax Invoice"
                                : "Bill of Supply"}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-medium text-slate-800">
                              {customerName}
                            </p>
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {formatDate(invoice.invoiceDate)}
                          </td>

                          <td className="px-5 py-4 text-slate-600">
                            {formatDate(invoice.dueDate)}
                          </td>

                          <td className="px-5 py-4 text-right font-semibold text-slate-900">
                            {money(invoice.grandTotal)}
                          </td>

                          <td className="px-5 py-4 text-right text-green-700">
                            {money(invoice.amountPaid)}
                          </td>

                          <td className="px-5 py-4 text-right font-medium text-orange-700">
                            {money(invoice.balanceDue)}
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex flex-col items-start gap-1.5">
                              <span
                                className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusStyle[invoice.status] || "bg-slate-100 text-slate-700"}`}
                              >
                                {invoice.status}
                              </span>

                              <span
                                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyle[invoice.paymentStatus] || "bg-slate-100 text-slate-700"}`}
                              >
                                {invoice.paymentStatus}
                              </span>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-center justify-center gap-2">
                              {/* View Invoice */}
                              <Link
                                href={`/admin/distributor/invoices/${invoice._id}`}
                                title="View Invoice"
                                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-blue-600 transition hover:border-blue-200 hover:bg-blue-50"
                              >
                                <Eye size={17} />
                              </Link>

                              {/* Issue Draft */}
                              {invoice.status === "DRAFT" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleInvoiceAction(invoice._id, "ISSUE")
                                    }
                                    disabled={actionLoading !== null}
                                    title="Issue Invoice"
                                    className="inline-flex items-center justify-center rounded-lg border border-green-200 p-2 text-green-600 transition hover:bg-green-50 disabled:opacity-50"
                                  >
                                    {actionLoading ===
                                    `${invoice._id}-ISSUE` ? (
                                      <RefreshCw
                                        size={17}
                                        className="animate-spin"
                                      />
                                    ) : (
                                      <Send size={17} />
                                    )}
                                  </button>

                                  {/* Delete Draft */}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleInvoiceAction(invoice._id, "DELETE")
                                    }
                                    disabled={actionLoading !== null}
                                    title="Delete Draft"
                                    className="inline-flex items-center justify-center rounded-lg border border-red-200 p-2 text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                  >
                                    {actionLoading ===
                                    `${invoice._id}-DELETE` ? (
                                      <RefreshCw
                                        size={17}
                                        className="animate-spin"
                                      />
                                    ) : (
                                      <Trash2 size={17} />
                                    )}
                                  </button>
                                </>
                              )}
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
                  Showing{" "}
                  {filteredInvoices.length === 0
                    ? 0
                    : (currentPage - 1) * pageSize + 1}
                  {" - "}
                  {Math.min(currentPage * pageSize, filteredInvoices.length)}
                  {" of "}
                  {filteredInvoices.length} invoices
                </p>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={17} />
                  </button>

                  <span className="px-2 text-sm font-medium text-slate-700">
                    {currentPage} / {totalPages}
                  </span>

                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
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
