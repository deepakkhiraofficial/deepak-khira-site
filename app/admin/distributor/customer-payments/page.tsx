"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Download,
  Filter,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  isDefault?: boolean;
  isActive?: boolean;
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  phone?: string;
};

type Payment = {
  _id: string;
  customerId: Customer | string;
  paymentNumber: string;
  paymentDate: string;
  paymentMode: string;
  transactionReference?: string;
  amount: number;
  allocatedAmount: number;
  advanceAmount: number;
  status: "POSTED" | "CANCELLED";
  notes?: string;
  createdAt?: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

const PAGE_SIZE = 20;

const PAYMENT_MODES = [
  { value: "", label: "All payment modes" },
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
];

const STATUSES = [
  { value: "", label: "All statuses" },
  { value: "POSTED", label: "Posted" },
  { value: "CANCELLED", label: "Cancelled" },
];

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value: string) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getCustomer(customer: Payment["customerId"]): Customer | null {
  return typeof customer === "object" && customer !== null ? customer : null;
}

function getModeLabel(mode: string) {
  return PAYMENT_MODES.find((item) => item.value === mode)?.label || mode;
}

function getModeIcon(mode: string) {
  switch (mode) {
    case "CASH":
      return Wallet;
    case "UPI":
      return Activity;
    case "BANK_TRANSFER":
      return ArrowDownLeft;
    case "CARD":
      return CreditCard;
    default:
      return CircleDollarSign;
  }
}

export default function DistributorCustomerPaymentsPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");

  const [payments, setPayments] = useState<Payment[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [status, setStatus] = useState("");
  const [paymentMode, setPaymentMode] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [page, setPage] = useState(1);

  const [profilesLoading, setProfilesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [showFilters, setShowFilters] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");

  const selectedProfile = profiles.find(
    (profile) => profile._id === selectedProfileId
  );

  const loadProfiles = useCallback(async () => {
    try {
      setProfilesLoading(true);
      setError("");

      const response = await fetch("/api/admin/billing/business-profile", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result: ApiResponse<BusinessProfile[]> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load business profiles.");
      }

      const activeProfiles = (result.data || []).filter(
        (profile) => profile.isActive !== false
      );

      setProfiles(activeProfiles);

      setSelectedProfileId((current) => {
        if (
          current &&
          activeProfiles.some((profile) => profile._id === current)
        ) {
          return current;
        }

        const defaultProfile = activeProfiles.find(
          (profile) => profile.isDefault
        );

        return defaultProfile?._id || activeProfiles[0]?._id || "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load business profiles."
      );
    } finally {
      setProfilesLoading(false);
    }
  }, []);

  const loadPayments = useCallback(
    async (profileId: string, signal?: AbortSignal) => {
      if (!profileId) {
        setPayments([]);
        setPagination(null);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          businessProfileId: profileId,
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        if (search.trim()) {
          params.set("search", search.trim());
        }

        if (status) {
          params.set("status", status);
        }

        if (paymentMode) {
          params.set("paymentMode", paymentMode);
        }

        if (fromDate) {
          params.set("fromDate", fromDate);
        }

        if (toDate) {
          params.set("toDate", toDate);
        }

        const response = await fetch(
          `/api/admin/distributor/customer-payments?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );

        const result: ApiResponse<{
          payments: Payment[];
          pagination: Pagination;
        }> = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load customer payments."
          );
        }

        setPayments(result.data?.payments || []);
        setPagination(result.data?.pagination || null);
        setLastUpdated(new Date().toISOString());
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setPayments([]);
        setPagination(null);
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load customer payments."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, search, status, paymentMode, fromDate, toDate]
  );

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (!selectedProfileId) return;

    const controller = new AbortController();

    void loadPayments(selectedProfileId, controller.signal);

    return () => controller.abort();
  }, [selectedProfileId, loadPayments]);

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setPaymentMode("");
    setFromDate("");
    setToDate("");
    setPage(1);
    setShowFilters(false);
  }

  function handleProfileChange(value: string) {
    setSelectedProfileId(value);
    setPage(1);
    setPayments([]);
    setPagination(null);
  }

  const activeFilterCount = [status, paymentMode, fromDate, toDate].filter(
    Boolean
  ).length;

  const pageStats = useMemo(() => {
    const posted = payments.filter((payment) => payment.status === "POSTED");

    const cancelled = payments.filter(
      (payment) => payment.status === "CANCELLED"
    );

    return {
      postedCount: posted.length,
      cancelledCount: cancelled.length,
      postedAmount: posted.reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      ),
      advanceAmount: posted.reduce(
        (sum, payment) => sum + Number(payment.advanceAmount || 0),
        0
      ),
    };
  }, [payments]);

  const totalPages = pagination?.totalPages || 0;

  const canGoPrevious = page > 1;
  const canGoNext = page < totalPages;

  async function refreshPayments() {
    await loadPayments(selectedProfileId);
  }

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
              <Link
                href="/admin/distributor"
                className="transition hover:text-blue-600"
              >
                Distributor
              </Link>
              <span>/</span>
              <span className="text-slate-700">Customer Payments</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <Wallet size={24} />
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Customer Payments
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Manage customer collections, receipts and advances.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={refreshPayments}
              disabled={loading || !selectedProfileId}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <Link
              href={`/admin/distributor/customer-payments/create?businessProfileId=${encodeURIComponent(
                selectedProfileId
              )}`}
              aria-disabled={!selectedProfileId}
              className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 ${
                !selectedProfileId ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <Plus size={17} />
              Receive Payment
            </Link>
          </div>
        </section>

        {/* Business profile */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Business Profile
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Payments are shown for the selected business.
              </p>
            </div>

            <div className="relative w-full sm:max-w-sm">
              <select
                value={selectedProfileId}
                onChange={(event) => handleProfileChange(event.target.value)}
                disabled={profilesLoading || profiles.length === 0}
                className="h-11 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 px-4 pr-10 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:opacity-50"
              >
                {profiles.length === 0 && (
                  <option value="">No business profile available</option>
                )}

                {profiles.map((profile) => (
                  <option key={profile._id} value={profile._id}>
                    {profile.tradeName || profile.legalName}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={17}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
            </div>
          </div>

          {selectedProfile && (
            <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <CheckCircle2 size={14} className="text-emerald-600" />
              Active profile:
              <span className="font-semibold text-slate-700">
                {selectedProfile.tradeName || selectedProfile.legalName}
              </span>
            </div>
          )}
        </section>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <XCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>

            <button
              type="button"
              onClick={refreshPayments}
              className="font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        )}

        {/* Page-level summary */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800">
              Current Page Overview
            </h2>
            <span className="text-xs text-slate-400">
              Based on currently loaded records only
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Activity size={20} />
                </div>
                <span className="text-xs font-medium text-slate-400">
                  All matching records
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold text-slate-900">
                {pagination?.total ?? "—"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Total matching receipts
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={20} />
              </div>
              <p className="mt-4 text-2xl font-bold text-slate-900">
                {pageStats.postedCount}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Posted receipts on this page
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <CircleDollarSign size={20} />
              </div>
              <p className="mt-4 break-words text-2xl font-bold text-slate-900">
                {formatCurrency(pageStats.postedAmount)}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Posted amount on this page
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Wallet size={20} />
              </div>
              <p className="mt-4 break-words text-2xl font-bold text-slate-900">
                {formatCurrency(pageStats.advanceAmount)}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Advance amount on this page
              </p>
            </div>
          </div>
        </section>

        {/* Search and filters */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <form
                onSubmit={handleSearch}
                className="flex w-full gap-2 lg:max-w-xl"
              >
                <div className="relative min-w-0 flex-1">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search receipt, UTR, customer or shop name..."
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  <Search size={16} />
                  <span className="hidden sm:inline">Search</span>
                </button>
              </form>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowFilters((value) => !value)}
                  className={`inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${
                    showFilters || activeFilterCount > 0
                      ? "border-blue-200 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <SlidersHorizontal size={16} />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[10px] text-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {(search || activeFilterCount > 0) && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
                  >
                    <X size={15} />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {showFilters && (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 xl:grid-cols-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Payment Status
                  </label>
                  <select
                    value={status}
                    onChange={(event) => {
                      setStatus(event.target.value);
                      setPage(1);
                    }}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  >
                    {STATUSES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(event) => {
                      setPaymentMode(event.target.value);
                      setPage(1);
                    }}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  >
                    {PAYMENT_MODES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    max={toDate || undefined}
                    onChange={(event) => {
                      setFromDate(event.target.value);
                      setPage(1);
                    }}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    min={fromDate || undefined}
                    onChange={(event) => {
                      setToDate(event.target.value);
                      setPage(1);
                    }}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Table heading */}
          <div className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <h2 className="font-bold text-slate-900">Payment History</h2>
              <p className="mt-1 text-xs text-slate-500">
                {pagination
                  ? `${pagination.total} matching records`
                  : "Customer payment receipts"}
              </p>
            </div>

            {lastUpdated && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Clock3 size={13} />
                Updated {formatDate(lastUpdated)}
              </div>
            )}
          </div>

          {/* Loading */}
          {loading && (
            <div className="flex items-center justify-center gap-3 border-t border-slate-100 py-16 text-sm text-slate-500">
              <RefreshCw size={18} className="animate-spin text-blue-600" />
              Loading payment records...
            </div>
          )}

          {/* Empty state */}
          {!loading && payments.length === 0 && (
            <div className="border-t border-slate-100 px-4 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Wallet size={25} />
              </div>
              <h3 className="mt-4 font-semibold text-slate-800">
                No payment records found
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                No receipts match the selected profile and filters. Try clearing
                filters or receive a new payment.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {(search || activeFilterCount > 0) && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear filters
                  </button>
                )}
                <Link
                  href={`/admin/distributor/customer-payments/create?businessProfileId=${encodeURIComponent(
                    selectedProfileId
                  )}`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <Plus size={16} />
                  Receive Payment
                </Link>
              </div>
            </div>
          )}

          {/* Desktop table */}
          {!loading && payments.length > 0 && (
            <>
              <div className="hidden overflow-x-auto border-t border-slate-100 md:block">
                <table className="w-full min-w-[1050px] text-left">
                  <thead className="bg-slate-50">
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3">Receipt / Date</th>
                      <th className="px-5 py-3">Customer</th>
                      <th className="px-5 py-3">Payment Mode</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3 text-right">Allocated</th>
                      <th className="px-5 py-3 text-right">Advance</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {payments.map((payment) => {
                      const customer = getCustomer(payment.customerId);
                      const ModeIcon = getModeIcon(payment.paymentMode);

                      return (
                        <tr
                          key={payment._id}
                          className="transition hover:bg-slate-50/80"
                        >
                          <td className="px-5 py-4">
                            <Link
                              href={`/admin/distributor/customer-payments/${payment._id}?businessProfileId=${encodeURIComponent(
                                selectedProfileId
                              )}`}
                              className="font-semibold text-blue-700 hover:text-blue-800 hover:underline"
                            >
                              {payment.paymentNumber}
                            </Link>
                            <p className="mt-1 text-xs text-slate-500">
                              {formatDate(payment.paymentDate)}
                            </p>
                            {payment.transactionReference && (
                              <p className="mt-1 max-w-[180px] truncate text-[11px] text-slate-400">
                                Ref: {payment.transactionReference}
                              </p>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <p className="font-semibold text-slate-800">
                              {customer?.customerName || "Customer unavailable"}
                            </p>
                            {customer?.businessName && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {customer.businessName}
                              </p>
                            )}
                            {customer?.phone && (
                              <p className="mt-1 text-xs text-slate-400">
                                {customer.phone}
                              </p>
                            )}
                          </td>

                          <td className="px-5 py-4">
                            <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                              <ModeIcon size={14} className="text-blue-600" />
                              {getModeLabel(payment.paymentMode)}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-right font-bold tabular-nums text-slate-900">
                            {formatCurrency(payment.amount)}
                          </td>

                          <td className="px-5 py-4 text-right text-sm tabular-nums text-slate-700">
                            {formatCurrency(payment.allocatedAmount)}
                          </td>

                          <td className="px-5 py-4 text-right text-sm tabular-nums text-amber-700">
                            {formatCurrency(payment.advanceAmount)}
                          </td>

                          <td className="px-5 py-4">
                            {payment.status === "POSTED" ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 size={13} />
                                Posted
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                                <XCircle size={13} />
                                Cancelled
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-4 text-right">
                            <Link
                              href={`/admin/distributor/customer-payments/${payment._id}?businessProfileId=${encodeURIComponent(
                                selectedProfileId
                              )}`}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                            >
                              View
                              <ArrowRight size={14} />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="space-y-3 border-t border-slate-100 p-3 md:hidden">
                {payments.map((payment) => {
                  const customer = getCustomer(payment.customerId);
                  const ModeIcon = getModeIcon(payment.paymentMode);

                  return (
                    <Link
                      key={payment._id}
                      href={`/admin/distributor/customer-payments/${payment._id}?businessProfileId=${encodeURIComponent(
                        selectedProfileId
                      )}`}
                      className="block rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-200 hover:bg-blue-50/30"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-blue-700">
                            {payment.paymentNumber}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatDate(payment.paymentDate)}
                          </p>
                        </div>

                        {payment.status === "POSTED" ? (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                            Posted
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                            Cancelled
                          </span>
                        )}
                      </div>

                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {customer?.customerName || "Customer unavailable"}
                        </p>
                        {customer?.businessName && (
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {customer.businessName}
                          </p>
                        )}
                        {customer?.phone && (
                          <p className="mt-1 text-xs text-slate-400">
                            {customer.phone}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <ModeIcon size={14} />
                          {getModeLabel(payment.paymentMode)}
                        </span>
                        <span className="text-lg font-bold tabular-nums text-slate-900">
                          {formatCurrency(payment.amount)}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-slate-400">
                            Allocated
                          </p>
                          <p className="mt-1 text-sm font-semibold text-slate-700">
                            {formatCurrency(payment.allocatedAmount)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] font-semibold uppercase text-slate-400">
                            Advance
                          </p>
                          <p className="mt-1 text-sm font-semibold text-amber-700">
                            {formatCurrency(payment.advanceAmount)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-end gap-1 text-xs font-semibold text-blue-600">
                        View payment details
                        <ArrowRight size={14} />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </>
          )}

          {/* Pagination */}
          {!loading && payments.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-xs text-slate-500">
                Showing{" "}
                <span className="font-semibold text-slate-800">
                  {(page - 1) * PAGE_SIZE + 1}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-slate-800">
                  {Math.min(page * PAGE_SIZE, pagination?.total || 0)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-slate-800">
                  {pagination?.total || 0}
                </span>{" "}
                records
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={!canGoPrevious}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft size={14} />
                  Previous
                </button>

                <span className="min-w-[90px] text-center text-xs font-semibold text-slate-600">
                  Page {page} of {Math.max(1, totalPages)}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setPage((value) => Math.min(totalPages, value + 1))
                  }
                  disabled={!canGoNext}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Footer info */}
        <div className="flex flex-col gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <CalendarDays size={17} className="mt-0.5 shrink-0 text-blue-600" />
            <p className="text-xs leading-5 text-blue-800">
              Payment records are scoped to the selected business profile.
              Cancelled receipts remain visible for audit history.
            </p>
          </div>

          <Link
            href="/admin/distributor"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900"
          >
            Back to dashboard
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </main>
  );
}
