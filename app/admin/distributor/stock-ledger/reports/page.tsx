"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ExcelJS from "exceljs";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  Download,
  Loader2,
  Package,
  RefreshCw,
  TrendingUp,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  registrationType: string;
  isDefault?: boolean;
  isActive?: boolean;
};

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

type MovementTotal = {
  totalIn: number;
  totalOut: number;
  recordCount: number;
};

type DailySummary = {
  date: string;
  totalIn: number;
  totalOut: number;
  recordCount: number;
};

type ProductSummary = {
  productId: string;
  productName: string;
  sku?: string;
  brand?: string;
  unit: string;
  currentStock: number;
  openingIn: number;
  purchaseIn: number;
  salesOut: number;
  purchaseReturnOut: number;
  salesReturnIn: number;
  adjustmentIn: number;
  adjustmentOut: number;
  totalIn: number;
  totalOut: number;
  recordCount: number;
};

type AdjustmentRecord = {
  _id?: string;
  product?: {
    name?: string;
    sku?: string;
  } | null;
  productName?: string;
  quantityIn?: number;
  quantityOut?: number;
  quantity?: number;
  unit?: string;
  movementDate?: string;
  notes?: string;
  reason?: string;
  referenceNumber?: string;
};

type ReportsData = {
  businessProfile: {
    id: string;
    legalName: string;
    tradeName?: string;
    registrationType: string;
  };
  filters: {
    from: string | null;
    to: string | null;
  };
  totals: {
    totalIn: number;
    totalOut: number;
    recordCount: number;
    byMovement: Record<string, MovementTotal>;
  };
  dailySummary: DailySummary[];
  productSummary: ProductSummary[];
  adjustmentOutReport: {
    records: AdjustmentRecord[];
    totalRecords: number;
    returnedRecords: number;
    note?: string;
  };
  damagedStockReport: {
    records: AdjustmentRecord[];
    totalRecords: number;
    note?: string;
  };
  totalMatchingRecords: number;
};

const MOVEMENT_LABELS: Record<string, string> = {
  OPENING: "Opening Stock",
  PURCHASE: "Purchase",
  SALE: "Sale",
  PURCHASE_RETURN: "Purchase Return",
  SALE_RETURN: "Sale Return",
  ADJUSTMENT_IN: "Adjustment In",
  ADJUSTMENT_OUT: "Adjustment Out",
};

const numberFormat = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 3,
});

function formatNumber(value: number) {
  return numberFormat.format(Number(value || 0));
}

function formatDate(value: string) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  color: "blue" | "green" | "red" | "purple";
}) {
  const styles = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-rose-50 text-rose-600",
    purple: "bg-violet-50 text-violet-600",
  };

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 break-words text-2xl font-bold text-slate-900 sm:text-3xl">
            {value}
          </p>
          <p className="mt-2 text-xs text-slate-500">{description}</p>
        </div>
        <div className={`shrink-0 rounded-xl p-2.5 sm:p-3 ${styles[color]}`}>
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

function SectionHeading({
  title,
  subtitle,
  icon: Icon,
}: {
  title: string;
  subtitle: string;
  icon: React.ElementType;
}) {
  return (
    <div className="mb-4 flex min-w-0 items-start gap-3 sm:mb-5 sm:items-center">
      <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
        <Icon size={19} />
      </div>
      <div className="min-w-0">
        <h2 className="break-words text-base font-semibold leading-snug text-slate-900 sm:text-lg">
          {title}
        </h2>
        <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-500 sm:text-sm">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 px-4 py-9 text-center text-sm text-slate-500">
      {message}
    </div>
  );
}

export default function StockLedgerReportsPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [report, setReport] = useState<ReportsData | null>(null);

  const [profilesLoading, setProfilesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const selectedProfile = profiles.find(
    (profile) => profile._id === selectedProfileId
  );

  // Load active business profiles.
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
        if (current && activeProfiles.some((p) => p._id === current)) {
          return current;
        }

        const defaultProfile = activeProfiles.find((p) => p.isDefault);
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

  // Load reports for selected profile and date range.
  const loadReport = useCallback(async () => {
    if (!selectedProfileId) {
      setReport(null);
      return;
    }

    if (from && to && from > to) {
      setError("From date cannot be later than To date.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        businessProfileId: selectedProfileId,
      });

      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const response = await fetch(
        `/api/admin/distributor/stock-ledger/reports?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: ApiResponse<ReportsData> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load stock reports.");
      }

      setReport(result.data);
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      setReport(null);
      setError(
        err instanceof Error ? err.message : "Unable to load stock reports."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedProfileId, from, to]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (selectedProfileId) {
      void loadReport();
    } else {
      setReport(null);
    }
  }, [selectedProfileId, loadReport]);

  const maxDailyMovement = useMemo(() => {
    return Math.max(
      1,
      ...(report?.dailySummary || []).flatMap((item) => [
        item.totalIn,
        item.totalOut,
      ])
    );
  }, [report]);

  const totals = report?.totals;
  const movementEntries = Object.entries(totals?.byMovement || {}) as [
    string,
    MovementTotal,
  ][];

  const purchaseIn = totals?.byMovement?.PURCHASE?.totalIn || 0;
  const salesOut = totals?.byMovement?.SALE?.totalOut || 0;

  // Export all report sections to Excel.
  async function handleExport() {
    if (!report) return;

    try {
      setExporting(true);

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "KhiraMart";
      workbook.created = new Date();

      const headerStyle = {
        font: { bold: true, color: { argb: "FFFFFFFF" } },
        fill: {
          type: "pattern" as const,
          pattern: "solid" as const,
          fgColor: { argb: "FF1D4ED8" },
        },
      };

      // Summary sheet
      const summarySheet = workbook.addWorksheet("Stock Summary");
      summarySheet.addRows([
        ["STOCK LEDGER ANALYTICS REPORT"],
        [
          "Business",
          report.businessProfile.tradeName || report.businessProfile.legalName,
        ],
        ["Registration", report.businessProfile.registrationType],
        ["From Date", report.filters.from || "All"],
        ["To Date", report.filters.to || "All"],
        [],
        ["Metric", "Quantity"],
        ["Total Stock In", report.totals.totalIn],
        ["Total Stock Out", report.totals.totalOut],
        ["Ledger Records", report.totals.recordCount],
        ["Purchase In", purchaseIn],
        ["Sales Out", salesOut],
      ]);
      summarySheet.getRow(7).eachCell((cell) => {
        Object.assign(cell, headerStyle);
      });
      summarySheet.columns = [{ width: 28 }, { width: 22 }];

      // Daily movement sheet
      const dailySheet = workbook.addWorksheet("Daily Movement");
      dailySheet.addRow(["Date", "Stock In", "Stock Out", "Records"]);
      report.dailySummary.forEach((item) => {
        dailySheet.addRow([
          item.date,
          item.totalIn,
          item.totalOut,
          item.recordCount,
        ]);
      });
      dailySheet.getRow(1).eachCell((cell) => {
        Object.assign(cell, headerStyle);
      });
      dailySheet.columns = [
        { width: 18 },
        { width: 16 },
        { width: 16 },
        { width: 14 },
      ];

      // Product movement sheet
      const productSheet = workbook.addWorksheet("Product Summary");
      productSheet.addRow([
        "Product",
        "SKU",
        "Brand",
        "Unit",
        "Opening In",
        "Purchase In",
        "Sales Out",
        "Purchase Return Out",
        "Sales Return In",
        "Adjustment In",
        "Adjustment Out",
        "Total In",
        "Total Out",
        "Current Stock",
        "Records",
      ]);

      report.productSummary.forEach((item) => {
        productSheet.addRow([
          item.productName,
          item.sku || "",
          item.brand || "",
          item.unit,
          item.openingIn,
          item.purchaseIn,
          item.salesOut,
          item.purchaseReturnOut,
          item.salesReturnIn,
          item.adjustmentIn,
          item.adjustmentOut,
          item.totalIn,
          item.totalOut,
          item.currentStock,
          item.recordCount,
        ]);
      });

      productSheet.getRow(1).eachCell((cell) => {
        Object.assign(cell, headerStyle);
      });
      productSheet.columns = [
        { width: 38 },
        { width: 24 },
        { width: 22 },
        { width: 12 },
        ...Array.from({ length: 11 }, () => ({ width: 18 })),
        { width: 14 },
      ];

      // Damaged stock sheet
      const damagedSheet = workbook.addWorksheet("Damaged Stock");
      damagedSheet.addRow([
        "Product",
        "Quantity",
        "Unit",
        "Date",
        "Reason",
        "Reference",
      ]);

      report.damagedStockReport.records.forEach((item) => {
        damagedSheet.addRow([
          item.product?.name || item.productName || "Unknown Product",
          item.quantityOut ?? item.quantity ?? 0,
          item.unit || "",
          item.movementDate ? formatDate(item.movementDate) : "",
          item.reason || item.notes || "",
          item.referenceNumber || "",
        ]);
      });

      damagedSheet.getRow(1).eachCell((cell) => {
        Object.assign(cell, headerStyle);
      });
      damagedSheet.columns = [
        { width: 36 },
        { width: 14 },
        { width: 12 },
        { width: 18 },
        { width: 35 },
        { width: 22 },
      ];

      // All adjustment-out records sheet
      const adjustmentSheet = workbook.addWorksheet("Stock Adjustments");
      adjustmentSheet.addRow([
        "Product",
        "Quantity Out",
        "Unit",
        "Date",
        "Reason / Notes",
        "Reference",
      ]);

      report.adjustmentOutReport.records.forEach((item) => {
        adjustmentSheet.addRow([
          item.product?.name || item.productName || "Unknown Product",
          item.quantityOut ?? item.quantity ?? 0,
          item.unit || "",
          item.movementDate ? formatDate(item.movementDate) : "",
          item.reason || item.notes || "",
          item.referenceNumber || "",
        ]);
      });

      adjustmentSheet.getRow(1).eachCell((cell) => {
        Object.assign(cell, headerStyle);
      });
      adjustmentSheet.columns = [
        { width: 36 },
        { width: 16 },
        { width: 12 },
        { width: 18 },
        { width: 35 },
        { width: 22 },
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer as BlobPart], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Stock-Ledger-Report-${new Date()
        .toISOString()
        .slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to export Excel report."
      );
    } finally {
      setExporting(false);
    }
  }

  function resetDates() {
    setFrom("");
    setTo("");
  }

  const isLoading = profilesLoading || loading;

  return (
    <main className="min-h-screen min-w-0 w-full bg-slate-50 px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-[1500px] space-y-5 sm:space-y-6">
        {/* Header */}
        <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-600">
              <Building2 size={17} />
              Distributor Management
            </div>
            <h1 className="mt-1 break-words text-xl font-bold tracking-tight text-slate-900 min-[375px]:text-2xl sm:text-3xl">
              Stock Ledger Analytics
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Stock movement, product performance and adjustment reports.
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex sm:w-auto">
            <button
              type="button"
              onClick={() => void loadReport()}
              disabled={isLoading || !selectedProfileId}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={!report || loading || exporting}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Download size={17} />
              )}
              {exporting ? "Exporting..." : "Export Excel"}
            </button>
          </div>
        </header>

        {/* Business Profile */}
        <section className="min-w-0 overflow-visible rounded-2xl bg-gradient-to-r from-blue-800 to-blue-600 p-4 text-white shadow-md sm:p-6">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-end">
            <div>
              <p className="text-sm text-blue-100">Active Business Profile</p>
              <h2 className="mt-2 break-words text-xl font-bold leading-snug sm:text-2xl">
                {selectedProfile?.tradeName ||
                  selectedProfile?.legalName ||
                  "Select Business Profile"}
              </h2>
              <p className="mt-2 text-sm text-blue-100">
                {selectedProfile?.registrationType || "Business"}
                {" · "}
                Only selected business data is displayed.
              </p>
            </div>

            <div>
              <label
                htmlFor="reportBusinessProfile"
                className="mb-2 block text-xs font-semibold text-blue-100"
              >
                Switch Business
              </label>
              <select
                id="reportBusinessProfile"
                value={selectedProfileId}
                onChange={(event) => setSelectedProfileId(event.target.value)}
                disabled={profilesLoading || profiles.length === 0}
                className="min-h-12 w-full rounded-xl border border-white/30 bg-white px-4 text-sm font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-200"
              >
                {profiles.length === 0 && (
                  <option value="">No active business profiles</option>
                )}
                {profiles.map((profile) => (
                  <option key={profile._id} value={profile._id}>
                    {profile.tradeName || profile.legalName}
                    {profile.isDefault ? " (Default)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Date Filters */}
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <SectionHeading
            title="Report Date Filter"
            subtitle="Select a date range or view all stock movements."
            icon={CalendarDays}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-600">
                From Date
              </label>
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => setFrom(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-600">
                To Date
              </label>
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => setTo(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <button
              type="button"
              onClick={() => void loadReport()}
              disabled={loading || !selectedProfileId}
              className="mt-auto min-h-11 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Apply Date Filter
            </button>

            <button
              type="button"
              onClick={resetDates}
              disabled={loading || (!from && !to)}
              className="mt-auto min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Clear Dates
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            {from || "All dates"} {" → "} {to || "All dates"}
          </p>
        </section>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-12 text-sm font-medium text-slate-600">
            <Loader2 className="animate-spin text-blue-600" size={23} />
            Loading stock reports...
          </div>
        )}

        {/* Report Content */}
        {report && !loading && !error && (
          <>
            {/* KPI Cards */}
            <section className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
              <MetricCard
                title="Total Stock In"
                value={formatNumber(report.totals.totalIn)}
                description="All incoming stock movements"
                icon={ArrowDownRight}
                color="green"
              />
              <MetricCard
                title="Total Stock Out"
                value={formatNumber(report.totals.totalOut)}
                description="All outgoing stock movements"
                icon={ArrowUpRight}
                color="red"
              />
              <MetricCard
                title="Purchase In"
                value={formatNumber(purchaseIn)}
                description="Quantity received from purchases"
                icon={Package}
                color="blue"
              />
              <MetricCard
                title="Sales Out"
                value={formatNumber(salesOut)}
                description="Quantity issued through sales"
                icon={TrendingUp}
                color="purple"
              />
            </section>

            {/* Record Count */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm">
              <span className="font-medium text-blue-900">
                {formatNumber(report.totals.recordCount)} stock ledger records
              </span>
              <span className="text-xs text-blue-700">
                {lastUpdated
                  ? `Updated ${new Date(lastUpdated).toLocaleString("en-IN")}`
                  : ""}
              </span>
            </div>

            {/* Daily Chart */}
            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <SectionHeading
                title="Daily Stock Movement"
                subtitle="Date-wise incoming and outgoing stock quantities."
                icon={BarChart3}
              />

              {report.dailySummary.length === 0 ? (
                <EmptyState message="No daily movement data found for this date range." />
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-4 text-xs font-medium">
                    <span className="flex items-center gap-2 text-emerald-700">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                      Stock In
                    </span>
                    <span className="flex items-center gap-2 text-rose-700">
                      <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                      Stock Out
                    </span>
                  </div>

                  <div className="space-y-4">
                    {report.dailySummary.map((item) => (
                      <div key={item.date}>
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-700">
                            {formatDate(item.date)}
                          </span>
                          <span className="text-slate-500">
                            {item.recordCount} records
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{
                                  width: `${Math.max(
                                    item.totalIn > 0 ? 1 : 0,
                                    (item.totalIn / maxDailyMovement) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="w-20 text-right text-xs font-semibold text-emerald-700">
                              {formatNumber(item.totalIn)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-rose-500 transition-all"
                                style={{
                                  width: `${Math.max(
                                    item.totalOut > 0 ? 1 : 0,
                                    (item.totalOut / maxDailyMovement) * 100
                                  )}%`,
                                }}
                              />
                            </div>
                            <span className="w-20 text-right text-xs font-semibold text-rose-700">
                              {formatNumber(item.totalOut)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Movement Summary */}
            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <SectionHeading
                title="Movement Type Summary"
                subtitle="Stock quantity grouped by movement type."
                icon={Activity}
              />

              {movementEntries.length === 0 ? (
                <EmptyState message="No movement summary found." />
              ) : (
                <>
                  <div className="space-y-3 md:hidden">
                    {movementEntries.map(([type, value]) => (
                      <article
                        key={type}
                        className="min-w-0 rounded-xl border border-slate-200 p-3"
                      >
                        <p className="break-words text-sm font-semibold text-slate-800">
                          {MOVEMENT_LABELS[type] || type}
                        </p>
                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-500">
                              Stock In
                            </p>
                            <p className="mt-1 break-words text-sm font-bold text-emerald-700">
                              {formatNumber(value.totalIn)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-500">
                              Stock Out
                            </p>
                            <p className="mt-1 break-words text-sm font-bold text-rose-700">
                              {formatNumber(value.totalOut)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-500">
                              Records
                            </p>
                            <p className="mt-1 break-words text-sm font-semibold text-slate-700">
                              {formatNumber(value.recordCount)}
                            </p>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>

                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="px-3 py-3">Movement</th>
                          <th className="px-3 py-3 text-right">Stock In</th>
                          <th className="px-3 py-3 text-right">Stock Out</th>
                          <th className="px-3 py-3 text-right">Records</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {movementEntries.map(([type, value]) => (
                          <tr key={type} className="hover:bg-slate-50">
                            <td className="px-3 py-3 font-medium text-slate-800">
                              {MOVEMENT_LABELS[type] || type}
                            </td>
                            <td className="px-3 py-3 text-right font-semibold text-emerald-700">
                              {formatNumber(value.totalIn)}
                            </td>
                            <td className="px-3 py-3 text-right font-semibold text-rose-700">
                              {formatNumber(value.totalOut)}
                            </td>
                            <td className="px-3 py-3 text-right text-slate-600">
                              {formatNumber(value.recordCount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Product Summary */}
            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="p-4 sm:p-5">
                <SectionHeading
                  title="Product-wise Movement Summary"
                  subtitle="Opening, purchases, sales, returns and current stock."
                  icon={Package}
                />
              </div>

              {report.productSummary.length === 0 ? (
                <div className="px-4 pb-5">
                  <EmptyState message="No product movement data found." />
                </div>
              ) : (
                <>
                  <div className="space-y-3 px-3 pb-4 md:hidden">
                    {report.productSummary.map((item) => (
                      <article
                        key={item.productId}
                        className="min-w-0 rounded-xl border border-slate-200 p-3"
                      >
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold leading-relaxed text-slate-900">
                            {item.productName}
                          </p>
                          <p className="mt-1 break-words text-xs text-slate-500">
                            {item.sku || "No SKU"}
                            {item.brand ? ` · ${item.brand}` : ""}
                          </p>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-slate-100 pt-3 min-[420px]:grid-cols-3">
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Opening
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-700">
                              {formatNumber(item.openingIn)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Purchase In
                            </p>
                            <p className="mt-1 text-sm font-semibold text-emerald-700">
                              {formatNumber(item.purchaseIn)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Sales Out
                            </p>
                            <p className="mt-1 text-sm font-semibold text-rose-700">
                              {formatNumber(item.salesOut)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Purchase Return
                            </p>
                            <p className="mt-1 text-sm font-semibold text-rose-700">
                              {formatNumber(item.purchaseReturnOut)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Sales Return
                            </p>
                            <p className="mt-1 text-sm font-semibold text-emerald-700">
                              {formatNumber(item.salesReturnIn)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Adjustment In
                            </p>
                            <p className="mt-1 text-sm font-semibold text-emerald-700">
                              {formatNumber(item.adjustmentIn)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">
                              Adjustment Out
                            </p>
                            <p className="mt-1 text-sm font-semibold text-rose-700">
                              {formatNumber(item.adjustmentOut)}
                            </p>
                          </div>
                          <div className="rounded-lg bg-slate-50 p-2">
                            <p className="text-[11px] text-slate-500">
                              Current Stock
                            </p>
                            <p className="mt-1 break-words text-sm font-bold text-slate-900">
                              {formatNumber(item.currentStock)} {item.unit}
                            </p>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>

                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[1150px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3 text-right">Opening</th>
                          <th className="px-4 py-3 text-right">Purchase</th>
                          <th className="px-4 py-3 text-right">Sales</th>
                          <th className="px-4 py-3 text-right">
                            Purchase Return
                          </th>
                          <th className="px-4 py-3 text-right">Sales Return</th>
                          <th className="px-4 py-3 text-right">
                            Adjustment In
                          </th>
                          <th className="px-4 py-3 text-right">
                            Adjustment Out
                          </th>
                          <th className="px-4 py-3 text-right">
                            Current Stock
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.productSummary.map((item) => (
                          <tr
                            key={item.productId}
                            className="hover:bg-slate-50"
                          >
                            <td className="px-4 py-3">
                              <p className="break-words font-semibold text-slate-900">
                                {item.productName}
                              </p>
                              <p className="mt-1 break-words text-xs text-slate-500">
                                {item.sku || "No SKU"}
                                {item.brand ? ` · ${item.brand}` : ""}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right text-slate-700">
                              {formatNumber(item.openingIn)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                              {formatNumber(item.purchaseIn)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-rose-700">
                              {formatNumber(item.salesOut)}
                            </td>
                            <td className="px-4 py-3 text-right text-rose-700">
                              {formatNumber(item.purchaseReturnOut)}
                            </td>
                            <td className="px-4 py-3 text-right text-emerald-700">
                              {formatNumber(item.salesReturnIn)}
                            </td>
                            <td className="px-4 py-3 text-right text-emerald-700">
                              {formatNumber(item.adjustmentIn)}
                            </td>
                            <td className="px-4 py-3 text-right text-rose-700">
                              {formatNumber(item.adjustmentOut)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="font-bold text-slate-900">
                                {formatNumber(item.currentStock)}
                              </span>
                              <span className="ml-1 text-xs text-slate-500">
                                {item.unit}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* Damaged Stock */}
            <section className="min-w-0 overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
              <div className="border-b border-amber-100 p-4 sm:p-5">
                <SectionHeading
                  title="Damaged Stock Report"
                  subtitle="Adjustment-out records whose reason contains damage-related wording."
                  icon={AlertTriangle}
                />
                <div className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                  This report uses reason/notes keyword matching. It is not a
                  complete damage register unless damaged stock is recorded with
                  a clear reason.
                </div>
              </div>

              <div className="p-4 sm:p-5">
                <div className="mb-4">
                  <p className="text-xs text-slate-500">
                    Matching damaged-stock records
                  </p>
                  <p className="mt-1 text-2xl font-bold text-amber-700">
                    {formatNumber(report.damagedStockReport.totalRecords)}
                  </p>
                </div>

                {report.damagedStockReport.records.length === 0 ? (
                  <EmptyState message="No damage-related adjustment records found." />
                ) : (
                  <>
                    <div className="space-y-3 md:hidden">
                      {report.damagedStockReport.records.map((item, index) => (
                        <article
                          key={item._id || index}
                          className="min-w-0 rounded-xl border border-amber-100 p-3"
                        >
                          <p className="break-words text-sm font-semibold text-slate-800">
                            {item.product?.name ||
                              item.productName ||
                              "Unknown Product"}
                          </p>
                          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                            <div>
                              <p className="text-[11px] text-slate-500">
                                Quantity
                              </p>
                              <p className="mt-1 text-sm font-bold text-rose-700">
                                {formatNumber(
                                  item.quantityOut ?? item.quantity ?? 0
                                )}{" "}
                                {item.unit || ""}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500">Date</p>
                              <p className="mt-1 break-words text-sm text-slate-700">
                                {item.movementDate
                                  ? formatDate(item.movementDate)
                                  : "—"}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 border-t border-slate-100 pt-3">
                            <p className="text-[11px] text-slate-500">Reason</p>
                            <p className="mt-1 break-words text-sm leading-relaxed text-slate-700">
                              {item.reason || item.notes || "—"}
                            </p>
                          </div>
                        </article>
                      ))}
                    </div>

                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[650px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500">
                          <tr>
                            <th className="px-3 py-3">Product</th>
                            <th className="px-3 py-3 text-right">Quantity</th>
                            <th className="px-3 py-3">Date</th>
                            <th className="px-3 py-3">Reason</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.damagedStockReport.records.map(
                            (item, index) => (
                              <tr key={item._id || index}>
                                <td className="px-3 py-3 font-medium text-slate-800">
                                  {item.product?.name ||
                                    item.productName ||
                                    "Unknown Product"}
                                </td>
                                <td className="px-3 py-3 text-right font-semibold text-rose-700">
                                  {formatNumber(
                                    item.quantityOut ?? item.quantity ?? 0
                                  )}{" "}
                                  {item.unit || ""}
                                </td>
                                <td className="px-3 py-3 text-slate-600">
                                  {item.movementDate
                                    ? formatDate(item.movementDate)
                                    : "—"}
                                </td>
                                <td className="max-w-sm whitespace-normal break-words px-3 py-3 text-slate-600">
                                  {item.reason || item.notes || "—"}
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* All Adjustment Out */}
            <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="p-4 sm:p-5">
                <SectionHeading
                  title="Stock Adjustment Out Report"
                  subtitle="All adjustment-out records, not only damaged stock."
                  icon={ArrowUpRight}
                />
                <p className="mb-4 text-xs text-slate-500">
                  Showing {report.adjustmentOutReport.returnedRecords} of{" "}
                  {report.adjustmentOutReport.totalRecords} matching records.
                </p>

                {report.adjustmentOutReport.records.length === 0 ? (
                  <EmptyState message="No stock-out adjustments found." />
                ) : (
                  <>
                    <div className="space-y-3 md:hidden">
                      {report.adjustmentOutReport.records.map((item, index) => (
                        <article
                          key={item._id || index}
                          className="min-w-0 rounded-xl border border-slate-200 p-3"
                        >
                          <p className="break-words text-sm font-semibold text-slate-800">
                            {item.product?.name ||
                              item.productName ||
                              "Unknown Product"}
                          </p>
                          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                            <div>
                              <p className="text-[11px] text-slate-500">
                                Quantity Out
                              </p>
                              <p className="mt-1 text-sm font-bold text-rose-700">
                                {formatNumber(
                                  item.quantityOut ?? item.quantity ?? 0
                                )}{" "}
                                {item.unit || ""}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-slate-500">Date</p>
                              <p className="mt-1 break-words text-sm text-slate-700">
                                {item.movementDate
                                  ? formatDate(item.movementDate)
                                  : "—"}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 border-t border-slate-100 pt-3">
                            <p className="text-[11px] text-slate-500">
                              Reason / Notes
                            </p>
                            <p className="mt-1 break-words text-sm leading-relaxed text-slate-700">
                              {item.reason || item.notes || "—"}
                            </p>
                          </div>
                        </article>
                      ))}
                    </div>

                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[650px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-500">
                          <tr>
                            <th className="px-3 py-3">Product</th>
                            <th className="px-3 py-3 text-right">
                              Quantity Out
                            </th>
                            <th className="px-3 py-3">Date</th>
                            <th className="px-3 py-3">Reason / Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {report.adjustmentOutReport.records.map(
                            (item, index) => (
                              <tr key={item._id || index}>
                                <td className="px-3 py-3 font-medium text-slate-800">
                                  {item.product?.name ||
                                    item.productName ||
                                    "Unknown Product"}
                                </td>
                                <td className="px-3 py-3 text-right font-semibold text-rose-700">
                                  {formatNumber(
                                    item.quantityOut ?? item.quantity ?? 0
                                  )}{" "}
                                  {item.unit || ""}
                                </td>
                                <td className="px-3 py-3 text-slate-600">
                                  {item.movementDate
                                    ? formatDate(item.movementDate)
                                    : "—"}
                                </td>
                                <td className="max-w-sm whitespace-normal break-words px-3 py-3 text-slate-600">
                                  {item.reason || item.notes || "—"}
                                </td>
                              </tr>
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </section>
          </>
        )}

        {!profilesLoading && profiles.length === 0 && !error && !loading && (
          <EmptyState message="No active business profile found. Please activate or create a business profile first." />
        )}

        {!loading && !report && !error && selectedProfileId && (
          <EmptyState message="No stock report data is available." />
        )}
      </div>
    </main>
  );
}
