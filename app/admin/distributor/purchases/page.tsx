"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownToLine,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileSpreadsheet,
  FileText,
  FilterX,
  IndianRupee,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  Truck,
  Wallet,
  X,
  Eye,
} from "lucide-react";

type PurchaseStatus = "DRAFT" | "RECEIVED" | "CANCELLED";
type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID";

interface Purchase {
  _id: string;
  purchaseNumber: string;
  supplier?: {
    supplierName?: string;
    companyName?: string;
    gstin?: string;
    phone?: string;
    email?: string;
  };
  supplierName?: string;
  supplierInvoiceNumber?: string;
  purchaseDate: string;
  dueDate?: string;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  purchaseStatus: PurchaseStatus;
  paymentStatus: PaymentStatus;
  items?: Array<{ productName: string; quantity: number }>;
}

interface PurchaseResponse {
  success: boolean;
  message?: string;
  data?: {
    purchases?: Purchase[];
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
  };
  purchases?: Purchase[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

const PAGE_SIZE = 10;

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(value)) ? Number(value) : 0);

const formatDate = (value?: string) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: "border-amber-200 bg-amber-50 text-amber-800",
    RECEIVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
    CANCELLED: "border-rose-200 bg-rose-50 text-rose-700",
    UNPAID: "border-rose-200 bg-rose-50 text-rose-700",
    PARTIAL: "border-amber-200 bg-amber-50 text-amber-800",
    PAID: "border-emerald-200 bg-emerald-50 text-emerald-700",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-wide ${
        styles[status] || "border-slate-200 bg-slate-50 text-slate-700"
      }`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

function SummaryCard({
  title,
  value,
  description,
  icon,
  tone,
}: {
  title: string;
  value: string;
  description: string;
  icon: ReactNode;
  tone: "blue" | "green" | "orange" | "purple";
}) {
  const tones = {
    blue: "bg-blue-50 text-blue-700 ring-blue-100",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    orange: "bg-orange-50 text-orange-700 ring-orange-100",
    purple: "bg-violet-50 text-violet-700 ring-violet-100",
  };
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 sm:text-sm">
            {title}
          </p>
          <p className="mt-2 break-words text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>
        <div className={`rounded-xl p-3 ring-1 ${tones[tone]}`}>{icon}</div>
      </div>
    </section>
  );
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [purchaseStatus, setPurchaseStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const requestSequence = useRef(0);

  const fetchPurchases = useCallback(
    async (signal?: AbortSignal) => {
      const requestId = ++requestSequence.current;
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
        });
        const normalizedSearch = search.trim().replace(/\s+/g, " ");
        if (normalizedSearch) params.set("search", normalizedSearch);
        if (purchaseStatus) params.set("status", purchaseStatus);
        if (paymentStatus) params.set("paymentStatus", paymentStatus);

        const response = await fetch(
          `/api/admin/billing/purchases?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );
        const result: PurchaseResponse = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to fetch purchase bills.");
        }

        const data = result.data || result;
        const nextPurchases = Array.isArray(data.purchases)
          ? data.purchases
          : [];
        const nextTotalPages = Math.max(1, Number(data.totalPages) || 1);

        if (!signal?.aborted && requestId === requestSequence.current) {
          setPurchases(nextPurchases);
          setTotal(Math.max(0, Number(data.total) || 0));
          setTotalPages(nextTotalPages);
          if (page > nextTotalPages) setPage(nextTotalPages);
        }
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError")
          return;
        if (!signal?.aborted && requestId === requestSequence.current) {
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : "Something went wrong while loading purchase bills."
          );
          setPurchases([]);
        }
      } finally {
        if (!signal?.aborted && requestId === requestSequence.current) {
          setLoading(false);
        }
      }
    },
    [page, search, purchaseStatus, paymentStatus]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchPurchases(controller.signal);
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fetchPurchases, refreshKey]);

  const handleRefresh = () => {
    setSuccessMessage("");
    setRefreshKey((value) => value + 1);
  };

  const handleFilterChange = (
    setter: (value: string) => void,
    value: string
  ) => {
    setter(value);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setPurchaseStatus("");
    setPaymentStatus("");
    setPage(1);
  };

  const hasActiveFilters = Boolean(search || purchaseStatus || paymentStatus);

  const summary = useMemo(() => {
    const purchaseValue = purchases.reduce(
      (sum, item) => sum + Number(item.grandTotal || 0),
      0
    );
    const paidValue = purchases.reduce(
      (sum, item) => sum + Number(item.amountPaid || 0),
      0
    );
    const outstandingValue = purchases.reduce(
      (sum, item) => sum + Number(item.balanceDue || 0),
      0
    );
    const draftCount = purchases.filter(
      (item) => item.purchaseStatus === "DRAFT"
    ).length;
    const receivedCount = purchases.filter(
      (item) => item.purchaseStatus === "RECEIVED"
    ).length;
    return {
      purchaseValue,
      paidValue,
      outstandingValue,
      draftCount,
      receivedCount,
    };
  }, [purchases]);

  const getSupplierName = (purchase: Purchase) =>
    purchase.supplier?.supplierName ||
    purchase.supplier?.companyName ||
    purchase.supplierName ||
    "Unknown Supplier";

  const handleDeletePurchase = async (purchase: Purchase) => {
    if (purchase.purchaseStatus !== "DRAFT") {
      setError("Only draft purchase bills can be deleted.");
      return;
    }
    const confirmed = window.confirm(
      `Permanently delete draft ${purchase.purchaseNumber}? This action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(purchase._id);
      setError("");
      setSuccessMessage("");
      const response = await fetch(
        `/api/admin/billing/purchases/${purchase._id}/delete`,
        { method: "DELETE", credentials: "include" }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete purchase bill.");
      }
      setSuccessMessage(`${purchase.purchaseNumber} was deleted successfully.`);
      if (purchases.length === 1 && page > 1) setPage((value) => value - 1);
      else setRefreshKey((value) => value + 1);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Purchase deletion failed."
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Link
                href="/admin/distributor"
                className="transition hover:text-blue-700"
              >
                Billing
              </Link>
              <span className="text-slate-300">/</span>
              <span className="text-blue-700">Purchases</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-blue-50 p-3 text-blue-700 ring-1 ring-blue-100">
                <ShoppingCart size={24} />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                  Purchase Bills
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Manage supplier invoices, purchase payments and stock entries.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
            <Link
              href="/admin/billing/purchases/import_bulk"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-bold text-violet-800 transition hover:bg-violet-100"
            >
              <FileSpreadsheet size={17} />
              Bulk Import
            </Link>
            <Link
              href="/admin/billing/purchases/new"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 min-[420px]:col-span-2 sm:col-span-1"
            >
              <Plus size={18} />
              New Purchase
            </Link>
          </div>
        </header>

        {successMessage && (
          <div
            className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            role="status"
          >
            <div className="flex items-start gap-2">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage("")}
              aria-label="Dismiss success message"
              className="rounded-lg p-1 hover:bg-emerald-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {error && (
          <div
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            <div className="flex items-start gap-2">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="rounded-lg p-1 hover:bg-rose-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Purchase Bills"
            value={total.toLocaleString("en-IN")}
            description="All records matching current filters"
            icon={<FileText size={21} />}
            tone="blue"
          />
          <SummaryCard
            title="Purchase Value"
            value={formatCurrency(summary.purchaseValue)}
            description="Current page total"
            icon={<IndianRupee size={21} />}
            tone="green"
          />
          <SummaryCard
            title="Paid on This Page"
            value={formatCurrency(summary.paidValue)}
            description={`${purchases.length} visible purchase bills`}
            icon={<Wallet size={21} />}
            tone="purple"
          />
          <SummaryCard
            title="Outstanding"
            value={formatCurrency(summary.outstandingValue)}
            description={`${summary.draftCount} drafts · ${summary.receivedCount} received`}
            icon={<Truck size={21} />}
            tone="orange"
          />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">Search & Filters</h2>
              <p className="mt-1 text-xs text-slate-500">
                Search by purchase number, supplier or supplier invoice number.
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-blue-700 hover:text-blue-900"
              >
                <FilterX size={16} /> Clear filters
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(250px,1fr)_220px_220px]">
            <div className="relative">
              <Search
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) =>
                  handleFilterChange(setSearch, event.target.value)
                }
                placeholder="Search purchase / supplier / invoice..."
                aria-label="Search purchase bills"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => handleFilterChange(setSearch, "")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <select
              value={purchaseStatus}
              onChange={(event) =>
                handleFilterChange(setPurchaseStatus, event.target.value)
              }
              aria-label="Filter by purchase status"
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            >
              <option value="">All Purchase Status</option>
              <option value="DRAFT">Draft</option>
              <option value="RECEIVED">Received</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <select
              value={paymentStatus}
              onChange={(event) =>
                handleFilterChange(setPaymentStatus, event.target.value)
              }
              aria-label="Filter by payment status"
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            >
              <option value="">All Payment Status</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIAL">Partial</option>
              <option value="PAID">Paid</option>
            </select>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
            <div>
              <h2 className="font-bold text-slate-900">All Purchase Bills</h2>
              <p className="mt-1 text-xs text-slate-500">
                {total.toLocaleString("en-IN")} matching records · Page {page}{" "}
                of {totalPages}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <CalendarDays size={15} />
              Latest purchase records
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-4 text-center">
              <RefreshCw size={27} className="animate-spin text-blue-600" />
              <p className="text-sm font-medium text-slate-600">
                Loading purchase bills...
              </p>
              <p className="text-xs text-slate-400">
                Fetching the latest matching records
              </p>
            </div>
          ) : purchases.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-5 py-12 text-center">
              <div className="rounded-2xl bg-blue-50 p-4 text-blue-700">
                <ShoppingCart size={30} />
              </div>
              <h3 className="mt-4 font-bold text-slate-900">
                No purchase bills found
              </h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                {hasActiveFilters
                  ? "No purchase records match these filters. Try changing or clearing your search."
                  : "Create a purchase bill manually or import multiple purchase records in bulk."}
              </p>
              <div className="mt-5 flex w-full flex-col justify-center gap-2 min-[420px]:w-auto min-[420px]:flex-row">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FilterX size={16} /> Clear filters
                  </button>
                )}
                <Link
                  href="/admin/billing/purchases/new"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
                >
                  <Plus size={16} /> New Purchase
                </Link>
                <Link
                  href="/admin/billing/purchases/import_bulk"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-bold text-violet-800 hover:bg-violet-100"
                >
                  <FileSpreadsheet size={16} /> Bulk Import
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop and tablet table */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[1080px] text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-bold">Purchase Details</th>
                      <th className="px-5 py-4 font-bold">Supplier</th>
                      <th className="px-5 py-4 font-bold">Date</th>
                      <th className="px-5 py-4 text-right font-bold">Total</th>
                      <th className="px-5 py-4 text-right font-bold">Paid</th>
                      <th className="px-5 py-4 text-right font-bold">
                        Balance
                      </th>
                      <th className="px-5 py-4 font-bold">Purchase Status</th>
                      <th className="px-5 py-4 font-bold">Payment</th>
                      <th className="px-5 py-4 text-right font-bold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchases.map((purchase) => (
                      <tr
                        key={purchase._id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-900">
                            {purchase.purchaseNumber}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Supplier invoice:{" "}
                            {purchase.supplierInvoiceNumber || "—"}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-800">
                            {getSupplierName(purchase)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {purchase.supplier?.gstin || "No GSTIN"}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {purchase.items?.length || 0} line items
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          <div className="flex items-center gap-2">
                            <CalendarDays
                              size={14}
                              className="text-slate-400"
                            />
                            {formatDate(purchase.purchaseDate)}
                          </div>
                          {purchase.dueDate && (
                            <p className="mt-1 text-xs text-slate-400">
                              Due: {formatDate(purchase.dueDate)}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-bold text-slate-900">
                          {formatCurrency(purchase.grandTotal)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-emerald-700">
                          {formatCurrency(purchase.amountPaid)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-rose-700">
                          {formatCurrency(purchase.balanceDue)}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={purchase.purchaseStatus} />
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={purchase.paymentStatus} />
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/admin/billing/purchases/${purchase._id}`}
                              title="View purchase"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <Eye size={14} /> View
                            </Link>
                            {purchase.purchaseStatus === "DRAFT" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDeletePurchase(purchase)
                                }
                                disabled={deletingId === purchase._id}
                                title="Delete draft"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                              >
                                {deletingId === purchase._id ? (
                                  <RefreshCw
                                    size={14}
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Trash2 size={14} />
                                )}
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile and small tablet cards */}
              <div className="grid gap-3 p-3 sm:p-4 lg:hidden">
                {purchases.map((purchase) => (
                  <article
                    key={purchase._id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-col justify-between gap-3 min-[480px]:flex-row min-[480px]:items-start">
                      <div className="min-w-0">
                        <p className="break-all text-sm font-extrabold text-slate-950">
                          {purchase.purchaseNumber}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Supplier invoice:{" "}
                          {purchase.supplierInvoiceNumber || "—"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <StatusBadge status={purchase.purchaseStatus} />
                        <StatusBadge status={purchase.paymentStatus} />
                      </div>
                    </div>

                    <div className="mt-4 flex items-start gap-2 border-t border-slate-100 pt-3">
                      <Truck
                        size={16}
                        className="mt-0.5 shrink-0 text-slate-400"
                      />
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-slate-800">
                          {getSupplierName(purchase)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {purchase.supplier?.gstin || "No GSTIN"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Purchase Date
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {formatDate(purchase.purchaseDate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Items
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {purchase.items?.length || 0} products
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Grand Total
                        </p>
                        <p className="mt-1 text-sm font-extrabold text-slate-950">
                          {formatCurrency(purchase.grandTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Balance Due
                        </p>
                        <p className="mt-1 text-sm font-extrabold text-rose-700">
                          {formatCurrency(purchase.balanceDue)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-col gap-2 min-[420px]:flex-row">
                      <Link
                        href={`/admin/distributor/purchases/${purchase._id}`}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye size={15} /> View Details
                      </Link>
                      {purchase.purchaseStatus === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePurchase(purchase)}
                          disabled={deletingId === purchase._id}
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          {deletingId === purchase._id ? (
                            <RefreshCw size={15} className="animate-spin" />
                          ) : (
                            <Trash2 size={15} />
                          )}
                          Delete Draft
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          <footer className="flex flex-col gap-3 border-t border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs font-medium text-slate-500">
              {total === 0
                ? "No records"
                : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total} purchase bills`}
            </p>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span className="min-w-16 text-center text-sm font-bold tabular-nums text-slate-700">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() =>
                  setPage((value) => Math.min(totalPages, value + 1))
                }
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          </footer>
        </section>

        <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 sm:flex-row sm:items-center">
          <p className="flex items-start gap-2">
            <Clock3 size={15} className="mt-0.5 shrink-0" /> Purchase value,
            paid and outstanding cards represent the currently visible page, not
            the entire filtered dataset.
          </p>
          <Link
            href="/admin/billing/purchases/import_bulk"
            className="inline-flex shrink-0 items-center gap-1 font-bold text-blue-800 hover:text-blue-950"
          >
            <ArrowDownToLine size={14} /> Open bulk import
          </Link>
        </div>
      </div>
    </main>
  );
}
