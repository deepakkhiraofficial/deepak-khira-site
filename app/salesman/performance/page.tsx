"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
  AlertCircle,
  ArrowRight,
  IndianRupee,
  Package,
  ReceiptText,
  RotateCcw,
} from "lucide-react";

type Visit = {
  _id: string;
  visitDate?: string;
  checkInAt?: string;
  checkOutAt?: string;
  status?: string;
  outcome?: string;
  purpose?: string;
  notes?: string;
  customerId?: {
    _id?: string;
    customerName?: string;
    businessName?: string;
    phone?: string;
  } | null;
};

type VisitApiResponse = {
  success?: boolean;
  message?: string;
  visits?: Visit[];
};

type VisitPeriod = "all" | "today" | "week" | "month";

type SalesPeriod = "today" | "last7days" | "thismonth" | "thisyear" | "overall";

type SalesLine = {
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerBusinessName: string;
  customerPhone: string;
  productId: string;
  productName: string;
  sku: string;
  brand: string;
  quantity: number;
  unit: string;
  grossSales: number;
  returns: number;
  netSales: number;
};

type BrandSale = {
  brand: string;
  productsSold: number;
  totalQuantity: number;
  invoiceCount: number;
  grossSales: number;
  totalReturns: number;
  netSales: number;
};

type SalesSummary = {
  grossSales: number;
  totalReturns: number;
  netSales: number;
  productsSold: number;
  totalQuantity: number;
  invoiceCount: number;
};

type SalesApiResponse = {
  success?: boolean;
  message?: string;
  period?: SalesPeriod;
  assignedBrands?: string[];
  summary?: SalesSummary;
  brandWiseSales?: BrandSale[];
  salesHistory?: SalesLine[];
};

const EMPTY_SALES_SUMMARY: SalesSummary = {
  grossSales: 0,
  totalReturns: 0,
  netSales: 0,
  productsSold: 0,
  totalQuantity: 0,
  invoiceCount: 0,
};

const SALES_PERIODS: [SalesPeriod, string][] = [
  ["today", "Today"],
  ["last7days", "Last 7 Days"],
  ["thismonth", "This Month"],
  ["thisyear", "This Year"],
  ["overall", "Overall"],
];

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new Error("Invalid server response.");
  }
}

function dateValue(value?: string) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value?: string) {
  const date = dateValue(value);

  if (!date) return "Date unavailable";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: typeof Activity;
  tone: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 break-words text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>

        <div className={`rounded-xl p-3 ${tone}`}>
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

function SectionLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
      <Loader2 size={19} className="animate-spin text-blue-600" />
      Loading data...
    </div>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="px-5 py-12 text-center">
      <Activity size={32} className="mx-auto text-slate-300" />
      <p className="mt-3 font-semibold text-slate-700">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </div>
  );
}

export default function SalesmanPerformancePage() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [visitPeriod, setVisitPeriod] = useState<VisitPeriod>("month");
  const [visitsLoading, setVisitsLoading] = useState(true);
  const [visitError, setVisitError] = useState("");

  const [salesPeriod, setSalesPeriod] = useState<SalesPeriod>("overall");

  const [salesSummary, setSalesSummary] =
    useState<SalesSummary>(EMPTY_SALES_SUMMARY);

  const [brandWiseSales, setBrandWiseSales] = useState<BrandSale[]>([]);
  const [salesHistory, setSalesHistory] = useState<SalesLine[]>([]);
  const [assignedBrands, setAssignedBrands] = useState<string[]>([]);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState("");

  const loadVisits = useCallback(async () => {
    setVisitsLoading(true);
    setVisitError("");

    try {
      const response = await fetch("/api/salesman/visits", {
        cache: "no-store",
        credentials: "same-origin",
      });

      const data = await readJson<VisitApiResponse>(response);

      if (!response.ok || !data.success || !Array.isArray(data.visits)) {
        throw new Error(data.message || "Unable to load visit data.");
      }

      setVisits(data.visits);
    } catch (err) {
      setVisitError(
        err instanceof Error ? err.message : "Unable to load visits."
      );
    } finally {
      setVisitsLoading(false);
    }
  }, []);

  const loadSales = useCallback(async (period: SalesPeriod) => {
    setSalesLoading(true);
    setSalesError("");

    try {
      const response = await fetch(
        `/api/salesman/sales-performance?period=${period}`,
        {
          cache: "no-store",
          credentials: "same-origin",
        }
      );

      const data = await readJson<SalesApiResponse>(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load sales performance.");
      }

      setSalesSummary(data.summary || EMPTY_SALES_SUMMARY);
      setBrandWiseSales(
        Array.isArray(data.brandWiseSales) ? data.brandWiseSales : []
      );
      setSalesHistory(
        Array.isArray(data.salesHistory) ? data.salesHistory : []
      );
      setAssignedBrands(
        Array.isArray(data.assignedBrands) ? data.assignedBrands : []
      );
    } catch (err) {
      setSalesError(
        err instanceof Error ? err.message : "Unable to load sales performance."
      );
    } finally {
      setSalesLoading(false);
    }
  }, []);

  const refreshAll = useCallback(() => {
    void loadVisits();
    void loadSales(salesPeriod);
  }, [loadVisits, loadSales, salesPeriod]);

  useEffect(() => {
    void loadVisits();
  }, [loadVisits]);

  useEffect(() => {
    void loadSales(salesPeriod);
  }, [loadSales, salesPeriod]);

  const filteredVisits = useMemo(() => {
    const now = new Date();

    return visits.filter((visit) => {
      if (visitPeriod === "all") return true;

      const date = dateValue(visit.visitDate || visit.checkInAt);

      if (!date) return false;

      if (visitPeriod === "today") {
        return date.toDateString() === now.toDateString();
      }

      if (visitPeriod === "week") {
        const start = new Date(now);
        start.setDate(now.getDate() - 6);
        start.setHours(0, 0, 0, 0);

        return date >= start && date <= now;
      }

      const start = new Date(now.getFullYear(), now.getMonth(), 1);

      return date >= start && date <= now;
    });
  }, [visits, visitPeriod]);

  const metrics = useMemo(() => {
    const completed = filteredVisits.filter(
      (visit) => visit.status === "COMPLETED"
    ).length;

    const inProgress = filteredVisits.filter(
      (visit) => visit.status === "IN_PROGRESS"
    ).length;

    const orders = filteredVisits.filter(
      (visit) => visit.outcome === "ORDER_RECEIVED"
    ).length;

    const payments = filteredVisits.filter(
      (visit) => visit.outcome === "PAYMENT_COLLECTED"
    ).length;

    const followUps = filteredVisits.filter(
      (visit) => visit.outcome === "FOLLOW_UP"
    ).length;

    const uniqueCustomers = new Set(
      filteredVisits
        .map((visit) => visit.customerId?._id || visit.customerId?.customerName)
        .filter(Boolean)
    ).size;

    return {
      total: filteredVisits.length,
      completed,
      inProgress,
      orders,
      payments,
      followUps,
      uniqueCustomers,
    };
  }, [filteredVisits]);

  return (
    <main className="mx-auto max-w-7xl space-y-7 px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600">
            <TrendingUp size={15} />
            Salesman Portal
          </div>

          <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            My Performance
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Track your sales performance and customer visit activities.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshAll}
          disabled={visitsLoading || salesLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            size={16}
            className={visitsLoading || salesLoading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </header>

      {/* SALES ANALYTICS */}
      <section className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-blue-50 p-2 text-blue-700">
                <IndianRupee size={20} />
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                My Sales Performance
              </h2>
            </div>

            <p className="mt-2 text-xs text-slate-500">
              Sales from your assigned brands only.
            </p>

            {assignedBrands.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {assignedBrands.map((brand) => (
                  <span
                    key={brand}
                    className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700"
                  >
                    {brand}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {SALES_PERIODS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setSalesPeriod(value)}
                aria-pressed={salesPeriod === value}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  salesPeriod === value
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {salesError && (
          <div
            role="alert"
            className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={18} className="shrink-0" />
            <span>{salesError}</span>
            <button
              type="button"
              onClick={() => void loadSales(salesPeriod)}
              className="ml-auto shrink-0 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {salesLoading ? (
          <SectionLoading />
        ) : (
          <>
            {/* Sales Metrics */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <MetricCard
                title="Gross Sales"
                value={formatCurrency(salesSummary.grossSales)}
                description="Total issued invoice item sales"
                icon={IndianRupee}
                tone="bg-blue-50 text-blue-700"
              />

              <MetricCard
                title="Total Returns"
                value={formatCurrency(salesSummary.totalReturns)}
                description="Issued credit note amounts"
                icon={RotateCcw}
                tone="bg-orange-50 text-orange-700"
              />

              <MetricCard
                title="Net Sales"
                value={formatCurrency(salesSummary.netSales)}
                description="Gross sales minus credit notes"
                icon={TrendingUp}
                tone="bg-emerald-50 text-emerald-700"
              />

              <MetricCard
                title="Products Sold"
                value={salesSummary.productsSold}
                description="Distinct products sold"
                icon={Package}
                tone="bg-violet-50 text-violet-700"
              />

              <MetricCard
                title="Total Quantity"
                value={salesSummary.totalQuantity}
                description="Total units sold"
                icon={ShoppingBag}
                tone="bg-cyan-50 text-cyan-700"
              />

              <MetricCard
                title="Invoices"
                value={salesSummary.invoiceCount}
                description="Invoices containing your brands"
                icon={ReceiptText}
                tone="bg-amber-50 text-amber-700"
              />
            </div>

            {/* Brand Wise Sales */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 p-4 sm:p-5">
                <h3 className="font-bold text-slate-900">Brand-wise Sales</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Sales breakdown for your assigned brands.
                </p>
              </div>

              {brandWiseSales.length === 0 ? (
                <EmptyState
                  title="No brand sales found"
                  description="Sales for your assigned brands will appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Brand</th>
                        <th className="px-5 py-3 text-center font-semibold">
                          Products
                        </th>
                        <th className="px-5 py-3 text-center font-semibold">
                          Quantity
                        </th>
                        <th className="px-5 py-3 text-center font-semibold">
                          Invoices
                        </th>
                        <th className="px-5 py-3 text-right font-semibold">
                          Gross Sales
                        </th>
                        <th className="px-5 py-3 text-right font-semibold">
                          Returns
                        </th>
                        <th className="px-5 py-3 text-right font-semibold">
                          Net Sales
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {brandWiseSales.map((brand) => (
                        <tr
                          key={brand.brand}
                          className="transition hover:bg-slate-50"
                        >
                          <td className="px-5 py-4 font-semibold text-slate-800">
                            {brand.brand}
                          </td>
                          <td className="px-5 py-4 text-center text-slate-600">
                            {brand.productsSold}
                          </td>
                          <td className="px-5 py-4 text-center text-slate-600">
                            {brand.totalQuantity}
                          </td>
                          <td className="px-5 py-4 text-center text-slate-600">
                            {brand.invoiceCount}
                          </td>
                          <td className="px-5 py-4 text-right text-slate-700">
                            {formatCurrency(brand.grossSales)}
                          </td>
                          <td className="px-5 py-4 text-right text-orange-600">
                            {formatCurrency(brand.totalReturns)}
                          </td>
                          <td className="px-5 py-4 text-right font-bold text-emerald-700">
                            {formatCurrency(brand.netSales)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Sales History */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col justify-between gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:p-5">
                <div>
                  <h3 className="font-bold text-slate-900">Sales History</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Product-wise invoice sales for the selected period.
                  </p>
                </div>

                <span className="text-xs font-semibold text-slate-500">
                  {salesHistory.length} sales entries
                </span>
              </div>

              {salesHistory.length === 0 ? (
                <EmptyState
                  title="No sales history found"
                  description="Your issued invoice sales will appear here."
                />
              ) : (
                <>
                  {/* Mobile Sales Cards */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {salesHistory.map((line, index) => (
                      <div
                        key={`${line.invoiceId}-${line.productId}-${index}`}
                        className="space-y-3 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900">
                              {line.productName}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {line.brand}
                              {line.sku ? ` · ${line.sku}` : ""}
                            </p>
                          </div>

                          <span className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                            {line.invoiceNumber}
                          </span>
                        </div>

                        <div className="text-xs text-slate-500">
                          <p className="font-semibold text-slate-700">
                            {line.customerBusinessName || line.customerName}
                          </p>
                          {line.customerBusinessName && line.customerName && (
                            <p>{line.customerName}</p>
                          )}
                          <p className="mt-1">{formatDate(line.invoiceDate)}</p>
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                          <div>
                            <p className="text-slate-500">Quantity</p>
                            <p className="mt-1 font-bold text-slate-800">
                              {line.quantity} {line.unit}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Gross Sales</p>
                            <p className="mt-1 font-bold text-slate-800">
                              {formatCurrency(line.grossSales)}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Returns</p>
                            <p className="mt-1 font-semibold text-orange-600">
                              {formatCurrency(line.returns)}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Net Sales</p>
                            <p className="mt-1 font-bold text-emerald-700">
                              {formatCurrency(line.netSales)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Sales Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[1050px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Invoice</th>
                          <th className="px-4 py-3 font-semibold">Date</th>
                          <th className="px-4 py-3 font-semibold">Customer</th>
                          <th className="px-4 py-3 font-semibold">Product</th>
                          <th className="px-4 py-3 font-semibold">Brand</th>
                          <th className="px-4 py-3 text-center font-semibold">
                            Qty
                          </th>
                          <th className="px-4 py-3 text-right font-semibold">
                            Gross
                          </th>
                          <th className="px-4 py-3 text-right font-semibold">
                            Returns
                          </th>
                          <th className="px-4 py-3 text-right font-semibold">
                            Net Sales
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {salesHistory.map((line, index) => (
                          <tr
                            key={`${line.invoiceId}-${line.productId}-${index}`}
                            className="transition hover:bg-slate-50"
                          >
                            <td className="px-4 py-4 font-semibold text-blue-700">
                              {line.invoiceNumber}
                            </td>
                            <td className="px-4 py-4 text-slate-600">
                              {formatDate(line.invoiceDate)}
                            </td>
                            <td className="max-w-[180px] px-4 py-4">
                              <p className="truncate font-semibold text-slate-800">
                                {line.customerBusinessName || line.customerName}
                              </p>
                              <p className="mt-1 truncate text-xs text-slate-500">
                                {line.customerName}
                              </p>
                            </td>
                            <td className="max-w-[230px] px-4 py-4">
                              <p className="font-medium text-slate-800">
                                {line.productName}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {line.sku}
                              </p>
                            </td>
                            <td className="px-4 py-4 text-slate-600">
                              {line.brand}
                            </td>
                            <td className="px-4 py-4 text-center text-slate-700">
                              {line.quantity} {line.unit}
                            </td>
                            <td className="px-4 py-4 text-right text-slate-700">
                              {formatCurrency(line.grossSales)}
                            </td>
                            <td className="px-4 py-4 text-right text-orange-600">
                              {formatCurrency(line.returns)}
                            </td>
                            <td className="px-4 py-4 text-right font-bold text-emerald-700">
                              {formatCurrency(line.netSales)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </section>

      {/* VISIT ANALYTICS - EXISTING FEATURE PRESERVED */}
      <section className="space-y-5 border-t border-slate-200 pt-7">
        <div>
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-violet-50 p-2 text-violet-700">
              <MapPin size={20} />
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Visit Analytics
            </h2>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Track your customer visits and recorded outcomes.
          </p>
        </div>

        {visitError && (
          <div
            role="alert"
            className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={18} className="shrink-0" />
            <span>{visitError}</span>
            <button
              type="button"
              onClick={() => void loadVisits()}
              className="ml-auto shrink-0 font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold text-slate-900">
              Visit Performance Overview
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Filter visit activity by date range.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex">
            {(
              [
                ["today", "Today"],
                ["week", "Last 7 Days"],
                ["month", "This Month"],
                ["all", "All Records"],
              ] as [VisitPeriod, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setVisitPeriod(value)}
                aria-pressed={visitPeriod === value}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  visitPeriod === value
                    ? "bg-violet-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {visitsLoading ? (
          <SectionLoading />
        ) : (
          <>
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                title="Total Visits"
                value={metrics.total}
                description="Recorded visits in selected period"
                icon={MapPin}
                tone="bg-blue-50 text-blue-700"
              />

              <MetricCard
                title="Completed Visits"
                value={metrics.completed}
                description="Successfully completed visits"
                icon={CheckCircle2}
                tone="bg-emerald-50 text-emerald-700"
              />

              <MetricCard
                title="Orders Received"
                value={metrics.orders}
                description="Visits marked as order received"
                icon={ShoppingBag}
                tone="bg-violet-50 text-violet-700"
              />

              <MetricCard
                title="Payments Collected"
                value={metrics.payments}
                description="Visits marked as payment collected"
                icon={CreditCard}
                tone="bg-amber-50 text-amber-700"
              />
            </section>

            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <MetricCard
                title="In Progress"
                value={metrics.inProgress}
                description="Visits not yet checked out"
                icon={Clock}
                tone="bg-orange-50 text-orange-700"
              />

              <MetricCard
                title="Follow-ups"
                value={metrics.followUps}
                description="Visits marked for follow-up"
                icon={CalendarDays}
                tone="bg-cyan-50 text-cyan-700"
              />

              <MetricCard
                title="Customers Visited"
                value={metrics.uniqueCustomers}
                description="Distinct customers in fetched records"
                icon={Users}
                tone="bg-pink-50 text-pink-700"
              />
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col justify-between gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:p-5">
                <div>
                  <h3 className="font-bold text-slate-900">
                    Recent Visit Activity
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Latest records available from your visit history.
                  </p>
                </div>

                <Link
                  href="/salesman/visits"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-800"
                >
                  Open Visits <ArrowRight size={15} />
                </Link>
              </div>

              {filteredVisits.length === 0 ? (
                <EmptyState
                  title="No visit records found"
                  description="Your recorded activity will appear here."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredVisits.slice(0, 15).map((visit, index) => {
                    const customer =
                      visit.customerId?.businessName ||
                      visit.customerId?.customerName ||
                      "Customer";

                    const status =
                      visit.status === "COMPLETED"
                        ? "Completed"
                        : visit.status === "IN_PROGRESS"
                          ? "In Progress"
                          : visit.status === "CANCELLED"
                            ? "Cancelled"
                            : visit.status || "Unknown";

                    return (
                      <div
                        key={visit._id || index}
                        className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                            <MapPin size={19} />
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-800">
                              {customer}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {formatDate(visit.visitDate || visit.checkInAt)}
                              {visit.purpose ? ` · ${visit.purpose}` : ""}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              Outcome:{" "}
                              {visit.outcome?.replaceAll("_", " ") ||
                                "Not recorded"}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`self-start rounded-full px-3 py-1.5 text-xs font-semibold sm:self-center ${
                            visit.status === "COMPLETED"
                              ? "bg-emerald-50 text-emerald-700"
                              : visit.status === "IN_PROGRESS"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {filteredVisits.length > 15 && (
                <p className="border-t border-slate-100 px-4 py-3 text-center text-xs text-slate-500">
                  Showing 15 of {filteredVisits.length} matching records.
                </p>
              )}
            </section>
          </>
        )}
      </section>

      <p className="text-center text-xs text-slate-400">
        Sales metrics are calculated from issued invoice items and issued credit
        notes. Visit metrics are calculated from recorded visit activity.
      </p>
    </main>
  );
}
