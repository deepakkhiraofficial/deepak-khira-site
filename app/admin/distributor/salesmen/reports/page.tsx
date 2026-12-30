"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileBarChart,
  Filter,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

type Salesman = {
  id: string;
  name: string;
  email?: string;
  isActive?: boolean;
  isArchived?: boolean;
  assignedBrands?: string[];
};

type BusinessProfile = {
  id: string;
  legalName?: string;
  tradeName?: string;
};

type PopulatedSalesman = {
  _id?: string;
  id?: string;
  name?: string;
  email?: string;
  profile?: { mobile?: string; employeeId?: string };
};

type PopulatedCustomer = {
  _id?: string;
  id?: string;
  customerName?: string;
  businessName?: string;
  phone?: string;
  billingAddress?: { city?: string; state?: string };
};

type Visit = {
  _id: string;
  salesmanId: string | PopulatedSalesman;
  customerId: string | PopulatedCustomer;
  visitDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  purpose?: string;
  notes?: string;
  outcome?: string;
  status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  location?: {
    latitude?: number | null;
    longitude?: number | null;
    address?: string;
  };
};

type ActivitySummary = {
  totalVisits: number;
  completed: number;
  inProgress: number;
  cancelled: number;
  gpsCaptured: number;
  orderReceived: number;
  paymentCollected: number;
  followUp: number;
};

type SalesmanSummary = ActivitySummary & { salesmanId: string };

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type ReportPayload = {
  businessProfile?: BusinessProfile;
  summary?: ActivitySummary;
  salesmanSummaries?: SalesmanSummary[];
  visits?: Visit[];
  pagination?: Pagination;
};

type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
  salesmen?: Salesman[];
  businessProfile?: BusinessProfile;
};

const EMPTY_SUMMARY: ActivitySummary = {
  totalVisits: 0,
  completed: 0,
  inProgress: 0,
  cancelled: 0,
  gpsCaptured: 0,
  orderReceived: 0,
  paymentCollected: 0,
  followUp: 0,
};

const fieldClass =
  "min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-medium text-slate-900 shadow-sm outline-none placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm [color-scheme:light]";

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localDateString(date);
}

function getId(
  value: string | { _id?: string; id?: string } | null | undefined
) {
  if (!value) return "";
  return typeof value === "string"
    ? value
    : String(value._id || value.id || "");
}

function getSalesmanName(value: Visit["salesmanId"], salesmen: Salesman[]) {
  if (typeof value === "object" && value) {
    if (value.name) return value.name;
    const id = getId(value);
    return salesmen.find((item) => item.id === id)?.name || "Salesman";
  }
  return salesmen.find((item) => item.id === value)?.name || "Salesman";
}

function getCustomerName(value: Visit["customerId"]) {
  return typeof value === "object" && value
    ? value.businessName || value.customerName || "Customer"
    : "Customer";
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function statusLabel(status: Visit["status"]) {
  if (status === "IN_PROGRESS") return "In Progress";
  if (status === "COMPLETED") return "Completed";
  return "Cancelled";
}

function outcomeLabel(outcome?: string) {
  const labels: Record<string, string> = {
    ORDER_RECEIVED: "Order Received",
    PAYMENT_COLLECTED: "Payment Collected",
    FOLLOW_UP: "Follow Up",
    NO_ORDER: "No Order",
    CUSTOMER_UNAVAILABLE: "Customer Unavailable",
    OTHER: "Other",
  };
  return outcome ? labels[outcome] || outcome.replaceAll("_", " ") : "—";
}

export default function AdminSalesmanReportsPage() {
  const requestId = useRef(0);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [businessProfile, setBusinessProfile] =
    useState<BusinessProfile | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [summary, setSummary] = useState<ActivitySummary>(EMPTY_SUMMARY);
  const [salesmanSummaries, setSalesmanSummaries] = useState<SalesmanSummary[]>(
    []
  );
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [metaLoading, setMetaLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [salesmanFilter, setSalesmanFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const loadMeta = useCallback(async () => {
    setMetaLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load salesman records.");
      }
      setSalesmen(Array.isArray(result.salesmen) ? result.salesmen : []);
      setBusinessProfile(result.businessProfile || null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load salesman records."
      );
    } finally {
      setMetaLoading(false);
    }
  }, []);

  const loadReport = useCallback(
    async (isRefresh = false) => {
      if (!businessProfile?.id) return;
      const currentRequest = ++requestId.current;
      if (isRefresh) setRefreshing(true);
      else setReportLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          businessProfileId: businessProfile.id,
          page: String(page),
          limit: "50",
        });
        if (salesmanFilter) params.set("salesmanId", salesmanFilter);
        if (statusFilter) params.set("status", statusFilter);
        if (fromDate) params.set("from", fromDate);
        if (toDate) params.set("to", toDate);

        const response = await fetch(
          `/api/admin/distributor/salesmen/reports?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: { Accept: "application/json" },
          }
        );
        const result: ApiEnvelope<ReportPayload> = await response.json();
        if (currentRequest !== requestId.current) return;
        if (response.status === 401 || response.status === 403) {
          throw new Error(
            result.message || "Your admin session or permission is unavailable."
          );
        }
        if (!response.ok || !result.success || !result.data) {
          throw new Error(
            result.message || "Unable to load salesman activity report."
          );
        }

        setVisits(Array.isArray(result.data.visits) ? result.data.visits : []);
        setSummary(result.data.summary || EMPTY_SUMMARY);
        setSalesmanSummaries(
          Array.isArray(result.data.salesmanSummaries)
            ? result.data.salesmanSummaries
            : []
        );
        setPagination(result.data.pagination || null);
      } catch (err) {
        if (currentRequest === requestId.current) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load salesman reports."
          );
          setVisits([]);
          setSummary(EMPTY_SUMMARY);
          setSalesmanSummaries([]);
          setPagination(null);
        }
      } finally {
        if (currentRequest === requestId.current) {
          setReportLoading(false);
          setRefreshing(false);
        }
      }
    },
    [businessProfile?.id, page, salesmanFilter, statusFilter, fromDate, toDate]
  );

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (businessProfile?.id) void loadReport();
  }, [businessProfile?.id, loadReport]);

  const filteredVisits = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return visits;
    return visits.filter((visit) => {
      const customer =
        typeof visit.customerId === "object" ? visit.customerId : null;
      const salesmanName = getSalesmanName(visit.salesmanId, salesmen);
      return [
        salesmanName,
        customer?.customerName,
        customer?.businessName,
        customer?.phone,
        visit.purpose,
        visit.notes,
        visit.outcome,
        visit.location?.address,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [visits, search, salesmen]);

  const salesmanBreakdown = useMemo(() => {
    const map = new Map(
      salesmanSummaries.map((item) => [item.salesmanId, item])
    );
    return salesmen
      .filter((salesman) => !salesman.isArchived)
      .map((salesman) => ({
        salesman,
        metrics: map.get(salesman.id) || {
          ...EMPTY_SUMMARY,
          salesmanId: salesman.id,
        },
      }))
      .sort(
        (a, b) =>
          b.metrics.totalVisits - a.metrics.totalVisits ||
          a.salesman.name.localeCompare(b.salesman.name)
      );
  }, [salesmen, salesmanSummaries]);

  const completionRate =
    summary.totalVisits > 0
      ? Math.round((summary.completed / summary.totalVisits) * 100)
      : 0;

  function setPreset(preset: "today" | "7d" | "30d" | "all") {
    const today = localDateString();
    setPage(1);
    if (preset === "all") {
      setFromDate("");
      setToDate("");
    } else {
      setToDate(today);
      setFromDate(
        preset === "today" ? today : preset === "7d" ? daysAgo(6) : daysAgo(29)
      );
    }
  }

  function updateFilter(callback: () => void) {
    setPage(1);
    callback();
  }

  function exportCsv() {
    const headers = [
      "Visit Date",
      "Salesman",
      "Customer",
      "Business",
      "Phone",
      "Purpose",
      "Outcome",
      "Status",
      "Check In",
      "Check Out",
      "GPS Latitude",
      "GPS Longitude",
      "GPS Address",
      "Notes",
    ];
    const rows = filteredVisits.map((visit) => {
      const customer =
        typeof visit.customerId === "object" ? visit.customerId : null;
      return [
        formatDate(visit.visitDate),
        getSalesmanName(visit.salesmanId, salesmen),
        customer?.customerName || "",
        customer?.businessName || "",
        customer?.phone || "",
        visit.purpose || "",
        outcomeLabel(visit.outcome),
        statusLabel(visit.status),
        formatTime(visit.checkInAt),
        formatTime(visit.checkOutAt),
        visit.location?.latitude ?? "",
        visit.location?.longitude ?? "",
        visit.location?.address || "",
        visit.notes || "",
      ]
        .map(csvCell)
        .join(",");
    });
    const csv = [headers.map(csvCell).join(","), ...rows].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `salesman-activity-page-${page}-${localDateString()}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  const loading = metaLoading || reportLoading;

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1600px] space-y-5 px-3 py-4 text-slate-900 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #salesman-report-print,
          #salesman-report-print * {
            visibility: visible !important;
          }
          #salesman-report-print {
            position: absolute !important;
            inset: 0 !important;
            width: 100% !important;
            padding: 16px !important;
            background: #fff !important;
            color: #111827 !important;
          }
          .salesman-report-no-print {
            display: none !important;
          }
          .salesman-report-table {
            display: table !important;
            width: 100% !important;
            border-collapse: collapse !important;
          }
          .salesman-report-table th,
          .salesman-report-table td {
            border: 1px solid #cbd5e1 !important;
            padding: 6px !important;
            color: #111827 !important;
            font-size: 9px !important;
          }
        }
      `}</style>

      <section className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-700">
            Salesman Management
          </p>
          <h1 className="mt-1 break-words text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Salesman Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Visit activity, attendance and field outcomes.
          </p>
          {businessProfile && (
            <p className="mt-2 text-xs font-semibold text-slate-500">
              {businessProfile.tradeName ||
                businessProfile.legalName ||
                "Business Profile"}
            </p>
          )}
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => void loadReport(true)}
            disabled={loading || refreshing}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />{" "}
            Refresh
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={visits.length === 0}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
          >
            <Printer size={16} /> Print
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex min-w-0 items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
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

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <MetricCard
          title="Total Visits"
          value={summary.totalVisits}
          icon={<Activity size={18} />}
          tone="blue"
        />
        <MetricCard
          title="Completed"
          value={summary.completed}
          icon={<CheckCircle2 size={18} />}
          tone="green"
        />
        <MetricCard
          title="In Progress"
          value={summary.inProgress}
          icon={<Clock3 size={18} />}
          tone="amber"
        />
        <MetricCard
          title="GPS Captured"
          value={summary.gpsCaptured}
          icon={<MapPin size={18} />}
          tone="violet"
        />
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              Completion Rate
            </p>
            <CheckCircle2 size={18} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-700">
            {completionRate}%
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${completionRate}%` }}
            />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <OutcomeCard
          label="Order Received"
          value={summary.orderReceived}
          tone="blue"
        />
        <OutcomeCard
          label="Payment Collected"
          value={summary.paymentCollected}
          tone="green"
        />
        <OutcomeCard
          label="Follow-up Required"
          value={summary.followUp}
          tone="amber"
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 salesman-report-no-print">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-blue-700" />
            <h2 className="font-extrabold text-slate-950">Report Filters</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setSalesmanFilter("");
              setStatusFilter("");
              setFromDate("");
              setToDate("");
              setSearch("");
              setPage(1);
            }}
            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 text-xs font-bold text-blue-700 hover:bg-blue-50"
          >
            <X size={14} /> Clear
          </button>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {(
            [
              ["today", "Today"],
              ["7d", "7 Days"],
              ["30d", "30 Days"],
              ["all", "All Dates"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setPreset(value)}
              className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-blue-300 hover:bg-blue-50"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="min-w-0 text-xs font-bold text-slate-700">
            Salesman
            <select
              value={salesmanFilter}
              onChange={(event) =>
                updateFilter(() => setSalesmanFilter(event.target.value))
              }
              className={`${fieldClass} mt-1`}
            >
              <option value="">All Salesmen</option>
              {salesmen
                .filter((item) => !item.isArchived)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="min-w-0 text-xs font-bold text-slate-700">
            Visit Status
            <select
              value={statusFilter}
              onChange={(event) =>
                updateFilter(() => setStatusFilter(event.target.value))
              }
              className={`${fieldClass} mt-1`}
            >
              <option value="">All Statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
          <label className="min-w-0 text-xs font-bold text-slate-700">
            From Date
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(event) =>
                updateFilter(() => setFromDate(event.target.value))
              }
              className={`${fieldClass} mt-1`}
            />
          </label>
          <label className="min-w-0 text-xs font-bold text-slate-700">
            To Date
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) =>
                updateFilter(() => setToDate(event.target.value))
              }
              className={`${fieldClass} mt-1`}
            />
          </label>
        </div>
        <div className="relative mt-3 max-w-xl">
          <Search
            size={17}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customer, salesman, phone, purpose..."
            className={`${fieldClass} pl-10`}
          />
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              Salesman-wise Activity
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Visit counts for the selected period and filters.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            {salesmanBreakdown.length} salesmen
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {metaLoading ? (
            [1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-2xl bg-slate-200"
              />
            ))
          ) : salesmanBreakdown.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No salesman records found.
            </div>
          ) : (
            salesmanBreakdown.map(({ salesman, metrics }) => {
              const rate =
                metrics.totalVisits > 0
                  ? Math.round((metrics.completed / metrics.totalVisits) * 100)
                  : 0;
              return (
                <article
                  key={salesman.id}
                  className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words font-extrabold text-slate-950">
                        {salesman.name}
                      </h3>
                      <p className="mt-0.5 break-all text-xs text-slate-500">
                        {salesman.email || "Salesman account"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                      {metrics.totalVisits} Visits
                    </span>
                  </div>
                  {salesman.assignedBrands?.length ? (
                    <p className="mt-2 text-xs text-slate-600">
                      Brand:{" "}
                      <span className="font-semibold text-slate-800">
                        {salesman.assignedBrands.join(", ")}
                      </span>
                    </p>
                  ) : null}
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                    <MiniMetric
                      label="Completed"
                      value={metrics.completed}
                      tone="green"
                    />
                    <MiniMetric
                      label="In Progress"
                      value={metrics.inProgress}
                      tone="amber"
                    />
                    <MiniMetric
                      label="GPS"
                      value={metrics.gpsCaptured}
                      tone="violet"
                    />
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-500">
                      <span>Completion</span>
                      <span>{rate}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      <section
        id="salesman-report-print"
        className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <h2 className="font-extrabold text-slate-950">
              Visit Activity Details
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {pagination
                ? `${pagination.total} matching visits`
                : "Recorded field activity"}{" "}
              · CSV exports the visible page
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto salesman-report-no-print">
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredVisits.length === 0}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 sm:flex-none"
            >
              <Download size={15} /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={filteredVisits.length === 0}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 sm:flex-none"
            >
              <Printer size={15} /> Print
            </button>
          </div>
        </div>

        {loading && visits.length === 0 ? (
          <div className="space-y-3 p-4">
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : filteredVisits.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <FileBarChart size={30} className="mx-auto text-slate-300" />
            <h3 className="mt-3 font-bold text-slate-800">
              No visit activity found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Try another date range or clear the filters.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="salesman-report-table w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Salesman</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Purpose / Outcome</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">GPS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVisits.map((visit) => (
                    <tr key={visit._id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-semibold text-slate-800">
                          {formatDate(visit.visitDate)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatTime(visit.checkInAt)} –{" "}
                          {formatTime(visit.checkOutAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {getSalesmanName(visit.salesmanId, salesmen)}
                      </td>
                      <td className="max-w-56 px-4 py-3">
                        <p className="break-words font-semibold text-slate-800">
                          {getCustomerName(visit.customerId)}
                        </p>
                        {typeof visit.customerId === "object" &&
                        visit.customerId.phone ? (
                          <p className="text-xs text-slate-500">
                            {visit.customerId.phone}
                          </p>
                        ) : null}
                      </td>
                      <td className="max-w-52 px-4 py-3">
                        <p className="break-words text-slate-800">
                          {visit.purpose || "—"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {outcomeLabel(visit.outcome)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={visit.status} />
                      </td>
                      <td className="px-4 py-3">
                        {visit.location?.latitude != null &&
                        visit.location.longitude != null ? (
                          <a
                            className="font-semibold text-blue-700 underline"
                            href={`https://www.google.com/maps?q=${visit.location.latitude},${visit.location.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open Map
                          </a>
                        ) : (
                          <span className="text-slate-400">Not captured</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
              {filteredVisits.map((visit) => (
                <article
                  key={visit._id}
                  className="min-w-0 rounded-xl border border-slate-200 p-3.5"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-extrabold text-slate-950">
                        {getCustomerName(visit.customerId)}
                      </p>
                      <p className="mt-0.5 break-words text-xs text-slate-600">
                        {getSalesmanName(visit.salesmanId, salesmen)}
                      </p>
                    </div>
                    <StatusBadge status={visit.status} />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                    <div>
                      <p className="text-slate-500">Date</p>
                      <p className="mt-0.5 font-semibold text-slate-800">
                        {formatDate(visit.visitDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Check-in / out</p>
                      <p className="mt-0.5 font-semibold text-slate-800">
                        {formatTime(visit.checkInAt)} –{" "}
                        {formatTime(visit.checkOutAt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Purpose</p>
                      <p className="mt-0.5 break-words font-semibold text-slate-800">
                        {visit.purpose || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Outcome</p>
                      <p className="mt-0.5 break-words font-semibold text-slate-800">
                        {outcomeLabel(visit.outcome)}
                      </p>
                    </div>
                  </div>
                  {visit.location?.latitude != null &&
                  visit.location.longitude != null ? (
                    <a
                      href={`https://www.google.com/maps?q=${visit.location.latitude},${visit.location.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700"
                    >
                      <MapPin size={14} /> Open GPS Location
                    </a>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">
                      GPS location not captured
                    </p>
                  )}
                  {visit.notes ? (
                    <p className="mt-2 break-words text-xs leading-relaxed text-slate-600">
                      {visit.notes}
                    </p>
                  ) : null}
                </article>
              ))}
            </div>
          </>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 salesman-report-no-print">
            <p className="text-xs font-semibold text-slate-600">
              Page {pagination.page} of {pagination.totalPages} ·{" "}
              {pagination.total} records
            </p>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button
                type="button"
                disabled={!pagination.hasPreviousPage || reportLoading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 disabled:opacity-40"
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <button
                type="button"
                disabled={!pagination.hasNextPage || reportLoading}
                onClick={() => setPage((value) => value + 1)}
                className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 disabled:opacity-40"
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-center text-[11px] text-slate-500">
        Visit activity is reported from recorded check-ins. Sales revenue is not
        attributed to individual salesmen by the current Sales Order schema.
      </p>
    </main>
  );
}

function MetricCard({
  title,
  value,
  icon,
  tone,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  tone: "blue" | "green" | "amber" | "violet";
}) {
  const styles = {
    blue: "border-blue-200 bg-blue-50 text-blue-800",
    green: "border-emerald-200 bg-emerald-50 text-emerald-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    violet: "border-violet-200 bg-violet-50 text-violet-800",
  };
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">{title}</p>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${styles[tone]}`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
        {value.toLocaleString("en-IN")}
      </p>
    </div>
  );
}

function MiniMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "green" | "amber" | "violet";
}) {
  const styles = {
    green: "text-emerald-700",
    amber: "text-amber-700",
    violet: "text-violet-700",
  };
  return (
    <div className="min-w-0">
      <p className="truncate text-[10px] font-semibold text-slate-500">
        {label}
      </p>
      <p
        className={`mt-0.5 text-lg font-extrabold tabular-nums ${styles[tone]}`}
      >
        {value}
      </p>
    </div>
  );
}

function OutcomeCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "blue" | "green" | "amber";
}) {
  const styles = {
    blue: "border-blue-200 bg-blue-50 text-blue-800",
    green: "border-emerald-200 bg-emerald-50 text-emerald-800",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
  };
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <p className="min-w-0 text-xs font-semibold text-slate-600">{label}</p>
      <span
        className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-extrabold tabular-nums ${styles[tone]}`}
      >
        {value.toLocaleString("en-IN")}
      </span>
    </div>
  );
}

function StatusBadge({ status }: { status: Visit["status"] }) {
  const styles = {
    COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-800",
    IN_PROGRESS: "border-blue-200 bg-blue-50 text-blue-800",
    CANCELLED: "border-slate-200 bg-slate-100 text-slate-700",
  };
  return (
    <span
      className={`inline-flex shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-extrabold ${styles[status]}`}
    >
      {statusLabel(status)}
    </span>
  );
}
