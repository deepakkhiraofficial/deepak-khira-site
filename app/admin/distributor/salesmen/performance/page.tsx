"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  IndianRupee,
  MapPin,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";

type SalesmanMetric = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isArchived: boolean;
  assignedBrands: string[];
  sales: number;
  returns: number;
  netSales: number;
  invoiceCount: number;
  productsSold: number;
  totalQuantity: number;
  totalVisits: number;
  completedVisits: number;
  inProgressVisits: number;
  cancelledVisits: number;
  gpsCaptured: number;
  orderReceived: number;
  paymentCollected: number;
  followUp: number;
  completionRate: number;
};

type PerformanceData = {
  businessProfile: { id: string; legalName: string; tradeName: string };
  summary: {
    sales: number;
    returns: number;
    netSales: number;
    invoices: number;
    quantity: number;
    visits: number;
    completedVisits: number;
    gpsCaptured: number;
    activeSalesmen: number;
  };
  salesmen: SalesmanMetric[];
  brandWiseSales: Array<{
    brand: string;
    salesmanId: string;
    salesmanName: string;
    sales: number;
    returns: number;
    netSales: number;
    quantity: number;
    invoiceCount: number;
  }>;
  monthlyTrend: Array<{ month: string; netSales: number }>;
  recentSales: Array<{
    invoiceId: string;
    invoiceNumber: string;
    invoiceDate: string;
    customer: string;
    salesmanId: string;
    salesmanName: string;
    brand: string;
    productName: string;
    quantity: number;
    grossSales: number;
    returns: number;
    netSales: number;
  }>;
  brandConflicts: Array<{ brand: string; salesmanCount: number }>;
  warnings: string[];
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  data?: PerformanceData;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

const number = (value: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(
    Number.isFinite(value) ? value : 0
  );

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function monthLabel(value: string) {
  const [year, month] = value.split("-").map(Number);
  if (!year || !month) return value;
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "2-digit",
  }).format(new Date(year, month - 1, 1));
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Users;
  tone: string;
}) {
  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500 sm:text-xs">
            {label}
          </p>
          <p className="mt-1 break-words text-lg font-extrabold tabular-nums text-slate-950 sm:text-2xl">
            {value}
          </p>
          <p className="mt-1 text-[10px] leading-4 text-slate-500 sm:text-xs">
            {note}
          </p>
        </div>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9 ${tone}`}
        >
          <Icon size={17} />
        </span>
      </div>
    </article>
  );
}

function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-bold ${
        active
          ? "bg-emerald-50 text-emerald-700"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export default function AdminSalesmanPerformancePage() {
  const today = useMemo(() => localDateString(new Date()), []);
  const monthStart = useMemo(() => {
    const date = new Date();
    date.setDate(1);
    return localDateString(date);
  }, []);

  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [salesmanFilter, setSalesmanFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<PerformanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        if (salesmanFilter !== "all") params.set("salesmanId", salesmanFilter);

        const response = await fetch(
          `/api/admin/distributor/salesmen/performance?${params.toString()}`,
          { method: "GET", credentials: "include", cache: "no-store" }
        );
        let result: ApiResponse;
        try {
          result = (await response.json()) as ApiResponse;
        } catch {
          throw new Error(`Invalid server response (HTTP ${response.status}).`);
        }
        if (!response.ok || !result.success || !result.data) {
          throw new Error(
            result.message || "Unable to load salesman performance."
          );
        }
        setData(result.data);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Unable to load performance."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [from, to, salesmanFilter]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const visibleSalesmen = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("en-IN");
    if (!query) return data?.salesmen || [];
    return (data?.salesmen || []).filter((salesman) =>
      [salesman.name, salesman.email, ...salesman.assignedBrands]
        .join(" ")
        .toLocaleLowerCase("en-IN")
        .includes(query)
    );
  }, [data?.salesmen, search]);

  const maxMonthValue = Math.max(
    1,
    ...(data?.monthlyTrend || []).map((item) => item.netSales)
  );

  function setPreset(preset: "today" | "7d" | "month" | "all") {
    const now = new Date();
    const end = localDateString(now);
    if (preset === "all") {
      setFrom("");
      setTo("");
      return;
    }
    const start = new Date(now);
    if (preset === "today") start.setDate(now.getDate());
    if (preset === "7d") start.setDate(now.getDate() - 6);
    if (preset === "month") start.setDate(1);
    setFrom(localDateString(start));
    setTo(end);
  }

  function exportCsv() {
    if (!data) return;
    const rows = [
      [
        "Salesman",
        "Email",
        "Assigned Brands",
        "Gross Sales",
        "Returns",
        "Net Sales",
        "Invoices",
        "Quantity",
        "Visits",
        "Completed Visits",
        "GPS Captured",
        "Completion Rate",
      ],
      ...visibleSalesmen.map((item) => [
        item.name,
        item.email,
        item.assignedBrands.join(" | "),
        item.sales,
        item.returns,
        item.netSales,
        item.invoiceCount,
        item.totalQuantity,
        item.totalVisits,
        item.completedVisits,
        item.gpsCaptured,
        `${item.completionRate}%`,
      ]),
    ];
    const escapeCell = (value: unknown) => {
      const raw = String(value ?? "");
      const safe = /^[\s]*[=+@\-]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = rows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `salesman-performance-${from || "all"}-to-${to || "all"}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-full w-full min-w-0 overflow-x-clip bg-slate-50 px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-7">
      <div className="mx-auto w-full max-w-7xl space-y-5">
        <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700 sm:text-xs">
              Distributor Management
            </p>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              Salesman Performance
            </h1>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Sales, returns and field activity by assigned brand.
            </p>
            {data?.businessProfile && (
              <p className="mt-2 truncate text-xs font-semibold text-slate-700">
                {data.businessProfile.tradeName ||
                  data.businessProfile.legalName}
              </p>
            )}
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={loading || refreshing}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-100 disabled:opacity-50 sm:text-sm"
            >
              <RefreshCw
                size={15}
                className={refreshing ? "animate-spin" : ""}
              />{" "}
              Refresh
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={!data || visibleSalesmen.length === 0}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-950 px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-900 disabled:opacity-50 sm:text-sm"
            >
              <Download size={15} /> Export CSV
            </button>
          </div>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-extrabold text-slate-800">
            <Filter size={15} className="text-blue-700" /> Filters
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block min-w-0">
              <span className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                From date
              </span>
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => setFrom(event.target.value)}
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                To date
              </span>
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => setTo(event.target.value)}
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              />
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                Salesman
              </span>
              <select
                value={salesmanFilter}
                onChange={(event) => setSalesmanFilter(event.target.value)}
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              >
                <option value="all">All Salesmen</option>
                {(data?.salesmen || []).map((salesman) => (
                  <option key={salesman.id} value={salesman.id}>
                    {salesman.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                Search
              </span>
              <span className="relative block">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name, email or brand"
                  className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-base text-slate-900 outline-none placeholder:text-slate-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
                />
              </span>
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {(
              [
                ["today", "Today"],
                ["7d", "Last 7 days"],
                ["month", "This month"],
                ["all", "All dates"],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => setPreset(preset)}
                className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSalesmanFilter("all");
                setPreset("month");
              }}
              className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X size={13} /> Reset
            </button>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <span className="min-w-0 break-words">{error}</span>
            <button
              type="button"
              onClick={() => void loadData(true)}
              className="min-h-10 rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {data?.warnings.map((warning) => (
          <div
            key={warning}
            role="status"
            className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />{" "}
            <span>{warning}</span>
          </div>
        ))}

        {loading && !data ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <div
                key={index}
                className="h-24 animate-pulse rounded-2xl bg-slate-200"
              />
            ))}
          </div>
        ) : data ? (
          <>
            <section className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              <MetricCard
                label="Net Sales"
                value={money(data.summary.netSales)}
                note={`${money(data.summary.sales)} gross sales`}
                icon={IndianRupee}
                tone="bg-emerald-50 text-emerald-700"
              />
              <MetricCard
                label="Returns"
                value={money(data.summary.returns)}
                note="Issued credit notes"
                icon={ArrowDownRight}
                tone="bg-rose-50 text-rose-700"
              />
              <MetricCard
                label="Invoices"
                value={number(data.summary.invoices)}
                note={`${number(data.summary.quantity)} units sold`}
                icon={ShoppingBag}
                tone="bg-blue-50 text-blue-700"
              />
              <MetricCard
                label="Visits"
                value={number(data.summary.visits)}
                note={`${number(data.summary.completedVisits)} completed`}
                icon={MapPin}
                tone="bg-violet-50 text-violet-700"
              />
              <MetricCard
                label="Active Salesmen"
                value={number(data.summary.activeSalesmen)}
                note={`${data.salesmen.length} listed`}
                icon={Users}
                tone="bg-indigo-50 text-indigo-700"
              />
              <MetricCard
                label="Completed Visits"
                value={number(data.summary.completedVisits)}
                note="Visit check-outs"
                icon={CheckCircle2}
                tone="bg-emerald-50 text-emerald-700"
              />
              <MetricCard
                label="GPS Captured"
                value={number(data.summary.gpsCaptured)}
                note="Visits with coordinates"
                icon={MapPin}
                tone="bg-amber-50 text-amber-700"
              />
              <MetricCard
                label="Products Sold"
                value={number(
                  data.salesmen.reduce((sum, row) => sum + row.productsSold, 0)
                )}
                note="Distinct brand + product"
                icon={Package}
                tone="bg-cyan-50 text-cyan-700"
              />
            </section>

            <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[1.15fr_0.85fr]">
              <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-950 sm:text-base">
                      Monthly Net Sales
                    </h2>
                    <p className="mt-1 text-[11px] text-slate-500">
                      By invoice date · INR
                    </p>
                  </div>
                  <BarChart3 size={18} className="text-blue-700" />
                </div>
                {data.monthlyTrend.length ? (
                  <div className="flex h-44 items-end gap-2 overflow-x-auto pb-1">
                    {data.monthlyTrend.map((item) => {
                      const height = Math.max(
                        5,
                        (item.netSales / maxMonthValue) * 130
                      );
                      return (
                        <div
                          key={item.month}
                          className="flex h-full min-w-12 flex-1 flex-col items-center justify-end gap-2"
                        >
                          <span className="max-w-full truncate text-[9px] font-semibold text-slate-500">
                            {money(item.netSales)}
                          </span>
                          <div
                            className="w-full rounded-t-lg bg-blue-600"
                            style={{ height }}
                            title={`${monthLabel(item.month)}: ${money(item.netSales)}`}
                          />
                          <span className="text-[10px] font-bold text-slate-600">
                            {monthLabel(item.month)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="py-12 text-center text-xs text-slate-500">
                    No issued invoice sales in this range.
                  </p>
                )}
              </article>

              <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-950 sm:text-base">
                      Brand Performance
                    </h2>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Attributed to current assigned owner
                    </p>
                  </div>
                  <FileSpreadsheet size={18} className="text-emerald-700" />
                </div>
                {data.brandWiseSales.length ? (
                  <div className="space-y-3">
                    {data.brandWiseSales.slice(0, 6).map((brand) => (
                      <div key={brand.brand} className="min-w-0">
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="break-words font-bold text-slate-800">
                              {brand.brand}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {brand.salesmanName} · {brand.invoiceCount}{" "}
                              invoices
                            </p>
                          </div>
                          <p className="shrink-0 font-extrabold tabular-nums text-slate-950">
                            {money(brand.netSales)}
                          </p>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{
                              width: `${Math.max(2, (brand.netSales / Math.max(1, data.summary.netSales)) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-10 text-center text-xs text-slate-500">
                    No brand sales found for this period.
                  </p>
                )}
              </article>
            </section>

            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-1 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-950 sm:text-base">
                    Salesman Scorecard
                  </h2>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Ranked by net sales, then completed visits.
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {visibleSalesmen.length} salesmen
                </span>
              </div>
              {visibleSalesmen.length ? (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[1050px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Salesman</th>
                          <th className="px-4 py-3">Assigned Brand</th>
                          <th className="px-4 py-3 text-right">Net Sales</th>
                          <th className="px-4 py-3 text-right">Invoices</th>
                          <th className="px-4 py-3 text-right">Qty</th>
                          <th className="px-4 py-3 text-right">Visits</th>
                          <th className="px-4 py-3 text-right">Completed</th>
                          <th className="px-4 py-3 text-right">GPS</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleSalesmen.map((salesman) => (
                          <tr key={salesman.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <p className="font-bold text-slate-900">
                                {salesman.name}
                              </p>
                              <p className="mt-0.5 text-[10px] text-slate-500">
                                {salesman.email}
                              </p>
                            </td>
                            <td className="max-w-48 px-4 py-3">
                              <span className="break-words text-slate-700">
                                {salesman.assignedBrands.join(", ") ||
                                  "No brand"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-extrabold tabular-nums text-slate-950">
                              {money(salesman.netSales)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {number(salesman.invoiceCount)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {number(salesman.totalQuantity)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {number(salesman.totalVisits)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="font-bold text-emerald-700">
                                {number(salesman.completedVisits)}
                              </span>
                              <span className="ml-1 text-[10px] text-slate-500">
                                ({salesman.completionRate}%)
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {number(salesman.gpsCaptured)}
                            </td>
                            <td className="px-4 py-3">
                              <StatusPill active={salesman.isActive} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
                    {visibleSalesmen.map((salesman) => (
                      <article
                        key={salesman.id}
                        className="min-w-0 rounded-xl border border-slate-200 p-3"
                      >
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="break-words text-sm font-extrabold text-slate-950">
                              {salesman.name}
                            </h3>
                            <p className="mt-0.5 break-all text-[10px] text-slate-500">
                              {salesman.email}
                            </p>
                          </div>
                          <StatusPill active={salesman.isActive} />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {salesman.assignedBrands.length ? (
                            salesman.assignedBrands.map((brand) => (
                              <span
                                key={brand}
                                className="max-w-full break-words rounded-md bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-800"
                              >
                                {brand}
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] text-slate-500">
                              No brand assigned
                            </span>
                          )}
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                          <div className="col-span-2">
                            <p className="text-[10px] text-slate-500">
                              Net Sales
                            </p>
                            <p className="mt-0.5 text-lg font-extrabold tabular-nums text-emerald-700">
                              {money(salesman.netSales)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">
                              Invoices / Qty
                            </p>
                            <p className="text-xs font-bold text-slate-800">
                              {number(salesman.invoiceCount)} /{" "}
                              {number(salesman.totalQuantity)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Visits</p>
                            <p className="text-xs font-bold text-slate-800">
                              {number(salesman.totalVisits)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">
                              Completed
                            </p>
                            <p className="text-xs font-bold text-emerald-700">
                              {number(salesman.completedVisits)} (
                              {salesman.completionRate}%)
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">
                              GPS captured
                            </p>
                            <p className="text-xs font-bold text-slate-800">
                              {number(salesman.gpsCaptured)}
                            </p>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              ) : (
                <div className="p-10 text-center text-sm text-slate-500">
                  No salesman matches the current search.
                </div>
              )}
            </section>

            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-4 py-4 sm:px-5">
                <h2 className="text-sm font-extrabold text-slate-950 sm:text-base">
                  Recent Sales Lines
                </h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  Latest issued invoice items attributed by assigned brand.
                </p>
              </div>
              {data.recentSales.length ? (
                <div className="divide-y divide-slate-100">
                  {data.recentSales.slice(0, 20).map((item, index) => (
                    <article
                      key={`${item.invoiceId}-${index}`}
                      className="grid min-w-0 grid-cols-1 gap-2 p-3 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {item.invoiceNumber || "Invoice"}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {dateLabel(item.invoiceDate)}
                          </span>
                        </div>
                        <p className="mt-1 break-words text-xs font-semibold text-slate-800">
                          {item.productName}
                        </p>
                        <p className="mt-0.5 break-words text-[10px] text-slate-500">
                          {item.customer} · {item.salesmanName} · {item.brand}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:block sm:text-right">
                        <span className="text-[10px] text-slate-500">
                          Qty {number(item.quantity)}
                        </span>
                        <div>
                          <p className="text-xs font-extrabold tabular-nums text-slate-900">
                            {money(item.netSales)}
                          </p>
                          {item.returns > 0 && (
                            <p className="text-[10px] text-rose-600">
                              Returns {money(item.returns)}
                            </p>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="p-10 text-center text-xs text-slate-500">
                  No issued invoice items found for the selected filters.
                </p>
              )}
            </section>

            <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-[10px] leading-5 text-blue-900 sm:text-xs">
              Sales attribution uses each salesman&apos;s currently assigned
              brand because historical invoices do not store a salesman ID.
              Brands assigned to more than one active salesman are excluded from
              this calculation to prevent double counting. Visit metrics are
              linked directly through salesman ID.
            </p>
          </>
        ) : null}
      </div>
    </main>
  );
}
