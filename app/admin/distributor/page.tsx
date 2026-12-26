"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileText,
  IndianRupee,
  Loader2,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
  Boxes,
  CalendarDays,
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

type CustomerSnapshot = {
  customerName?: string;
  businessName?: string;
};

type DashboardData = {
  businessProfile: {
    id: string;
    legalName: string;
    tradeName?: string;
    registrationType: string;
  };

  sales: {
    invoiceCount: number;
    totalSales: number;
    totalCollected: number;
    totalOutstanding: number;
    totalGst: number;
    cgst: number;
    sgst: number;
    igst: number;
  };

  reconciliation: {
    sales: number;
    collected: number;
    outstanding: number;
    difference: number;
    isReconciled: boolean;
  };

  invoices: {
    draft: number;
    issued: number;
    paymentStatus: {
      PAID: number;
      PARTIAL: number;
      UNPAID: number;
    };
  };

  salesOrders: {
    total: number;
    DRAFT: number;
    CONFIRMED: number;
    INVOICED: number;
    CANCELLED: number;
  };

  inventory: {
    productCount: number;
    totalStockUnits: number;
    lowStockCount: number;
    outOfStockCount: number;
  };

  business: {
    salesmanCount: number;
    customerCount: number;
  };

  ledger: {
    totalDebit: number;
    totalCredit: number;
    entryCount: number;
    netDebit: number;
  };

  monthlySales: {
    key: string;
    label: string;
    sales: number;
    invoiceCount: number;
  }[];

  recentInvoices: {
    _id: string;
    invoiceNumber: string;
    invoiceDate: string;
    grandTotal: number;
    amountPaid: number;
    balanceDue: number;
    paymentStatus: string;
    customerSnapshot: CustomerSnapshot;
  }[];

  recentOrders: {
    _id: string;
    orderNumber: string;
    orderDate: string;
    grandTotal: number;
    status: string;
    customerSnapshot: CustomerSnapshot;
  }[];

  recentStockMovements: {
    _id: string;
    productId: {
      _id: string;
      name: string;
      sku?: string;
    } | null;
    movementType: string;
    referenceNumber: string;
    quantityIn: number;
    quantityOut: number;
    balanceAfter: number;
    unit: string;
    movementDate: string;
    notes?: string;
  }[];

  generatedAt: string;
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const integer = new Intl.NumberFormat("en-IN");

function money(value: number) {
  return currency.format(Number(value || 0));
}

function formatNumber(value: number) {
  return integer.format(Number(value || 0));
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

function compactMoney(value: number) {
  if (value >= 10000000) {
    return `₹${(value / 10000000).toFixed(2)}Cr`;
  }

  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(2)}L`;
  }

  if (value >= 1000) {
    return `₹${(value / 1000).toFixed(1)}K`;
  }

  return money(value);
}

function customerName(snapshot?: CustomerSnapshot) {
  return snapshot?.businessName || snapshot?.customerName || "Customer";
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: "bg-slate-100 text-slate-700",
    CONFIRMED: "bg-blue-100 text-blue-700",
    INVOICED: "bg-emerald-100 text-emerald-700",
    CANCELLED: "bg-red-100 text-red-700",
    PAID: "bg-emerald-100 text-emerald-700",
    PARTIAL: "bg-amber-100 text-amber-700",
    UNPAID: "bg-red-100 text-red-700",
  };

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        styles[status] || "bg-slate-100 text-slate-600"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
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
      <div className="shrink-0 rounded-xl bg-blue-50 p-2.5 text-blue-600">
        <Icon size={19} />
      </div>

      <div>
        <h2 className="text-base font-semibold leading-snug text-slate-900 sm:text-lg">
          {title}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-500 sm:text-sm">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  theme,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  theme: "blue" | "green" | "orange" | "purple";
}) {
  const themes = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    orange: "bg-orange-50 text-orange-600",
    purple: "bg-violet-50 text-violet-600",
  };

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 break-words text-sm font-semibold leading-snug text-slate-600">
          {title}
        </p>

        <div className={`shrink-0 rounded-xl p-2.5 ${themes[theme]}`}>
          <Icon size={20} />
        </div>
      </div>

      <p className="mt-3 break-words text-2xl font-bold leading-tight tracking-tight text-slate-900 min-[375px]:text-[26px] sm:text-3xl">
        {value}
      </p>

      <p className="mt-2 min-w-0 break-words text-[13px] leading-relaxed text-slate-500 sm:text-sm">
        {description}
      </p>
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

function BusinessProfileSelector({
  profiles,
  selectedProfileId,
  onChange,
  disabled,
}: {
  profiles: BusinessProfile[];
  selectedProfileId: string;
  onChange: (id: string) => void;
  disabled: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const selectedProfile = profiles.find(
    (profile) => profile._id === selectedProfileId
  );

  return (
    <div
      className="relative w-full min-w-0"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setIsOpen(false);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsOpen(false);
        }
      }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}
        className="flex min-h-12 w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-white/40 bg-white px-3 py-3 text-left text-slate-800 shadow-sm outline-none transition hover:bg-blue-50 focus:ring-2 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60 sm:px-4"
      >
        <span className="min-w-0 flex-1 whitespace-normal break-words text-sm font-semibold leading-snug sm:text-base">
          {selectedProfile
            ? selectedProfile.tradeName || selectedProfile.legalName
            : "Select Business Profile"}
        </span>

        <ChevronDown
          size={19}
          className={`shrink-0 text-slate-500 transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Select business profile"
          className="absolute left-0 right-0 top-full z-30 mt-2 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
        >
          {profiles.map((profile) => {
            const isSelected = profile._id === selectedProfileId;
            const profileName = profile.tradeName || profile.legalName;

            return (
              <button
                key={profile._id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(profile._id);
                  setIsOpen(false);
                }}
                className={`flex w-full min-w-0 items-start justify-between gap-2 rounded-lg px-3 py-3 text-left transition ${
                  isSelected
                    ? "bg-blue-50 text-blue-800"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="min-w-0 flex-1 whitespace-normal break-words text-sm font-medium leading-relaxed">
                  {profileName}
                </span>

                <span className="flex shrink-0 items-center gap-1.5">
                  {profile.isDefault && (
                    <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-800">
                      Default
                    </span>
                  )}

                  {isSelected && (
                    <CheckCircle2 size={17} className="mt-0.5 text-blue-600" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
export default function DistributorDashboardPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  const [profilesLoading, setProfilesLoading] = useState(true);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [error, setError] = useState("");

  const [lastUpdated, setLastUpdated] = useState("");

  // -----------------------------------------------
  // BUSINESS PROFILES
  // -----------------------------------------------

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

  // -----------------------------------------------
  // DASHBOARD DATA
  // -----------------------------------------------

  const loadDashboard = useCallback(async (profileId: string) => {
    if (!profileId) {
      setDashboard(null);
      return;
    }

    try {
      setDashboardLoading(true);
      setError("");

      const response = await fetch(
        `/api/admin/distributor/dashboard?businessProfileId=${encodeURIComponent(
          profileId
        )}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: ApiResponse<DashboardData> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load dashboard.");
      }

      setDashboard(result.data);
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      setDashboard(null);

      setError(
        err instanceof Error ? err.message : "Unable to load dashboard data."
      );
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (selectedProfileId) {
      void loadDashboard(selectedProfileId);
    } else {
      setDashboard(null);
    }
  }, [selectedProfileId, loadDashboard]);

  // -----------------------------------------------
  // DERIVED DATA
  // -----------------------------------------------

  const selectedProfile = profiles.find(
    (profile) => profile._id === selectedProfileId
  );

  const maxMonthlySales = useMemo(
    () =>
      Math.max(1, ...(dashboard?.monthlySales || []).map((item) => item.sales)),
    [dashboard]
  );

  const monthlyTotal = useMemo(
    () =>
      (dashboard?.monthlySales || []).reduce(
        (sum, month) => sum + month.sales,
        0
      ),
    [dashboard]
  );

  const isLoading = profilesLoading || dashboardLoading;

  // -----------------------------------------------
  // REFRESH
  // -----------------------------------------------

  async function handleRefresh() {
    await loadProfiles();

    if (selectedProfileId) {
      await loadDashboard(selectedProfileId);
    }
  }

  // -----------------------------------------------
  // UI
  // -----------------------------------------------

  return (
    <main className="min-h-screen min-w-0 w-full bg-slate-50">
      <div className="mx-auto w-full min-w-0 max-w-[1500px] space-y-5 sm:space-y-6">
        {/* HEADER */}

        <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-600">
              <Building2 size={17} />
              Distributor Management
            </div>

            <h1 className="mt-1 break-words text-xl font-bold tracking-tight text-slate-900 min-[375px]:text-2xl sm:text-3xl">
              Distributor Dashboard
            </h1>

            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 sm:text-sm">
              Business performance, sales, collections and inventory.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isLoading}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} />
            Refresh Data
          </button>
        </header>

        {/* PROFILE SELECTOR */}

        <section className="min-w-0 overflow-visible rounded-2xl bg-gradient-to-r from-blue-800 to-blue-600 p-4 text-white shadow-md sm:p-7">
          <div className="flex min-w-0 flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-blue-100">
                Active Business Profile
              </p>

              <h2 className="mt-2 break-words text-xl font-bold leading-snug sm:text-2xl">
                {selectedProfile?.tradeName ||
                  selectedProfile?.legalName ||
                  "Select Business Profile"}
              </h2>

              <p className="mt-2 break-words text-xs leading-relaxed text-blue-100 sm:text-sm">
                {selectedProfile?.registrationType || "Business"}
                {" · "}
                Only selected business data is displayed.
              </p>
            </div>

            <div className="w-full min-w-0 lg:max-w-sm">
              <label className="mb-2 block text-xs font-semibold text-blue-100">
                Switch Business
              </label>

              <BusinessProfileSelector
                profiles={profiles}
                selectedProfileId={selectedProfileId}
                onChange={setSelectedProfileId}
                disabled={profilesLoading || profiles.length === 0}
              />
            </div>
          </div>
        </section>
        {/* ERROR */}

        {error && (
          <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle size={19} />
              {error}
            </div>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        {/* NO PROFILE */}

        {!profilesLoading && profiles.length === 0 && !error && (
          <EmptyState message="No active business profile found. Please activate or create a business profile first." />
        )}

        {/* LOADING */}

        {isLoading && (
          <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-12 text-sm font-medium text-slate-600">
            <Loader2 className="animate-spin text-blue-600" size={23} />
            Loading business dashboard...
          </div>
        )}

        {/* DASHBOARD */}

        {dashboard && !dashboardLoading && !error && (
          <>
            {/* KPI CARDS */}

            <section className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
              <MetricCard
                title="Total Sales"
                value={money(dashboard.sales.totalSales)}
                description={`${formatNumber(
                  dashboard.sales.invoiceCount
                )} issued invoices`}
                icon={TrendingUp}
                theme="blue"
              />

              <MetricCard
                title="Total Collected"
                value={money(dashboard.sales.totalCollected)}
                description="Received against invoices"
                icon={Wallet}
                theme="green"
              />

              <MetricCard
                title="Outstanding"
                value={money(dashboard.sales.totalOutstanding)}
                description="Pending invoice balance"
                icon={ArrowDownRight}
                theme="orange"
              />

              <MetricCard
                title="GST on Sales"
                value={money(dashboard.sales.totalGst)}
                description="CGST + SGST + IGST"
                icon={IndianRupee}
                theme="purple"
              />
            </section>

            {/* RECONCILIATION */}

            {!dashboard.reconciliation.isReconciled && (
              <section className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <AlertTriangle
                  size={21}
                  className="mt-0.5 shrink-0 text-amber-600"
                />

                <div className="min-w-0">
                  <h3 className="font-semibold text-amber-900">
                    Financial Reconciliation Required
                  </h3>

                  <p className="mt-1 text-sm text-amber-800">
                    Sales minus collected amount and outstanding differs by{" "}
                    <strong>
                      {money(Math.abs(dashboard.reconciliation.difference))}
                    </strong>
                    . Please verify invoice and payment records.
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-amber-900 sm:grid-cols-3">
                    <div>
                      Sales:{" "}
                      <strong>{money(dashboard.reconciliation.sales)}</strong>
                    </div>

                    <div>
                      Collected:{" "}
                      <strong>
                        {money(dashboard.reconciliation.collected)}
                      </strong>
                    </div>

                    <div>
                      Outstanding:{" "}
                      <strong>
                        {money(dashboard.reconciliation.outstanding)}
                      </strong>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {dashboard.reconciliation.isReconciled && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
                <CheckCircle2 size={18} />
                Invoice sales and collection figures are reconciled.
              </div>
            )}

            {/* MONTHLY SALES AND INVENTORY */}

            <section className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-3">
              {/* MONTHLY SALES */}

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5 xl:col-span-2">
                <SectionHeading
                  title="Monthly Sales"
                  subtitle="Issued invoice revenue · Last six months"
                  icon={TrendingUp}
                />

                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">Six-month total</p>
                    <p className="text-xl font-bold text-slate-900">
                      {money(monthlyTotal)}
                    </p>
                  </div>

                  <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                    <CalendarDays size={14} className="mr-1 inline" />
                    Last 6 months
                  </span>
                </div>

                <div className="flex h-48 min-w-0 items-end gap-1.5 border-b border-slate-100 pb-2 min-[375px]:h-52 sm:h-60 sm:gap-4">
                  {dashboard.monthlySales.map((month) => {
                    const height =
                      month.sales > 0
                        ? Math.max(5, (month.sales / maxMonthlySales) * 100)
                        : 0;

                    return (
                      <div
                        key={month.key}
                        className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                      >
                        <span className="max-w-full truncate text-[10px] font-medium text-slate-500 sm:text-xs">
                          {month.sales > 0 ? compactMoney(month.sales) : "—"}
                        </span>

                        <div className="flex h-[78%] w-full items-end justify-center">
                          <div
                            title={`${month.label}: ${money(month.sales)} · ${month.invoiceCount} invoices`}
                            className="w-full max-w-14 rounded-t-lg bg-gradient-to-t from-blue-700 to-blue-400 transition-all duration-500"
                            style={{ height: `${height}%` }}
                          />
                        </div>

                        <span className="text-[10px] text-slate-500 sm:text-xs">
                          {month.label.split(" ")[0]}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                  <span>Monthly invoice count included</span>
                  <span className="font-semibold text-slate-700">
                    {dashboard.monthlySales.reduce(
                      (sum, item) => sum + item.invoiceCount,
                      0
                    )}{" "}
                    invoices
                  </span>
                </div>
              </div>

              {/* INVENTORY */}

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
                <SectionHeading
                  title="Inventory Overview"
                  subtitle="Active goods products"
                  icon={Boxes}
                />

                <div className="rounded-xl bg-blue-50 p-4">
                  <p className="text-sm text-blue-700">Total Products</p>

                  <p className="mt-1 text-3xl font-bold text-blue-900">
                    {formatNumber(dashboard.inventory.productCount)}
                  </p>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <span className="text-sm text-slate-600">
                      Total Stock Units
                    </span>
                    <strong className="text-slate-900">
                      {formatNumber(dashboard.inventory.totalStockUnits)}
                    </strong>
                  </div>

                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <span className="text-sm text-slate-600">Low Stock</span>
                    <strong className="text-orange-600">
                      {formatNumber(dashboard.inventory.lowStockCount)}
                    </strong>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-sm text-slate-600">Out of Stock</span>
                    <strong className="text-red-600">
                      {formatNumber(dashboard.inventory.outOfStockCount)}
                    </strong>
                  </div>
                </div>
              </div>
            </section>

            {/* BUSINESS SUMMARY */}

            <section className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
              {[
                {
                  title: "Customers",
                  value: dashboard.business.customerCount,
                  icon: Users,
                  color: "text-blue-600 bg-blue-50",
                },
                {
                  title: "Salesmen",
                  value: dashboard.business.salesmanCount,
                  icon: Users,
                  color: "text-violet-600 bg-violet-50",
                },
                {
                  title: "Sales Orders",
                  value: dashboard.salesOrders.total,
                  icon: ShoppingCart,
                  color: "text-emerald-600 bg-emerald-50",
                },
                {
                  title: "Draft Invoices",
                  value: dashboard.invoices.draft,
                  icon: FileText,
                  color: "text-orange-600 bg-orange-50",
                },
              ].map((item) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.title}
                    className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500 sm:text-sm">
                        {item.title}
                      </span>

                      <span className={`rounded-lg p-2 ${item.color}`}>
                        <Icon size={17} />
                      </span>
                    </div>

                    <p className="mt-3 text-2xl font-bold text-slate-900">
                      {formatNumber(item.value)}
                    </p>
                  </div>
                );
              })}
            </section>

            {/* INVOICE PAYMENT SUMMARY */}

            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
              <SectionHeading
                title="Invoice Payment Summary"
                subtitle="Issued invoice payment status"
                icon={Wallet}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  {
                    label: "Paid",
                    count: dashboard.invoices.paymentStatus.PAID,
                    style: "bg-emerald-50 text-emerald-700",
                  },
                  {
                    label: "Partial",
                    count: dashboard.invoices.paymentStatus.PARTIAL,
                    style: "bg-amber-50 text-amber-700",
                  },
                  {
                    label: "Unpaid",
                    count: dashboard.invoices.paymentStatus.UNPAID,
                    style: "bg-red-50 text-red-700",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`rounded-xl p-4 ${item.style}`}
                  >
                    <p className="text-sm font-medium">{item.label} Invoices</p>

                    <p className="mt-2 text-3xl font-bold">
                      {formatNumber(item.count)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* SALES ORDER STATUS */}

            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
              <SectionHeading
                title="Sales Order Pipeline"
                subtitle="Order status overview"
                icon={ShoppingCart}
              />

              <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
                {[
                  [
                    "Draft",
                    dashboard.salesOrders.DRAFT,
                    "bg-slate-100 text-slate-700",
                  ],
                  [
                    "Confirmed",
                    dashboard.salesOrders.CONFIRMED,
                    "bg-blue-50 text-blue-700",
                  ],
                  [
                    "Invoiced",
                    dashboard.salesOrders.INVOICED,
                    "bg-emerald-50 text-emerald-700",
                  ],
                  [
                    "Cancelled",
                    dashboard.salesOrders.CANCELLED,
                    "bg-red-50 text-red-700",
                  ],
                ].map(([label, value, style]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-slate-100 p-3"
                  >
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}
                    >
                      {label}
                    </span>

                    <p className="mt-3 text-2xl font-bold text-slate-900">
                      {formatNumber(Number(value))}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* RECENT INVOICES */}

            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
              <SectionHeading
                title="Recent Invoices"
                subtitle="Latest issued invoices"
                icon={FileText}
              />

              {dashboard.recentInvoices.length === 0 ? (
                <EmptyState message="No issued invoices found." />
              ) : (
                <>
                  {/* MOBILE INVOICE CARDS */}
                  <div className="space-y-3 md:hidden">
                    {dashboard.recentInvoices.map((invoice) => (
                      <article
                        key={invoice._id}
                        className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                      >
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-sm font-bold leading-snug text-blue-700">
                              {invoice.invoiceNumber}
                            </p>

                            <p className="mt-1 break-words text-sm font-medium leading-relaxed text-slate-800">
                              {customerName(invoice.customerSnapshot)}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {formatDate(invoice.invoiceDate)}
                            </p>
                          </div>

                          <div className="shrink-0">
                            <StatusBadge status={invoice.paymentStatus} />
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                          <div className="min-w-0">
                            <p className="text-xs text-slate-500">
                              Invoice Amount
                            </p>
                            <p className="mt-1 break-words text-sm font-bold text-slate-900">
                              {money(invoice.grandTotal)}
                            </p>
                          </div>

                          <div className="min-w-0 text-right">
                            <p className="text-xs text-slate-500">Due Amount</p>
                            <p className="mt-1 break-words text-sm font-bold text-orange-700">
                              {money(invoice.balanceDue)}
                            </p>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                  <div className="hidden max-w-full overflow-x-auto overscroll-x-contain rounded-lg md:block">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-xs text-slate-500">
                          <th className="px-3 py-3 font-semibold">Invoice</th>
                          <th className="px-3 py-3 font-semibold">Customer</th>
                          <th className="px-3 py-3 font-semibold">Date</th>
                          <th className="px-3 py-3 text-right font-semibold">
                            Amount
                          </th>
                          <th className="px-3 py-3 text-right font-semibold">
                            Due
                          </th>
                          <th className="px-3 py-3 font-semibold">Payment</th>
                        </tr>
                      </thead>

                      <tbody>
                        {dashboard.recentInvoices.map((invoice) => (
                          <tr
                            key={invoice._id}
                            className="border-b border-slate-50 last:border-0 hover:bg-slate-50"
                          >
                            <td className="px-3 py-3 font-semibold text-blue-700">
                              {invoice.invoiceNumber}
                            </td>

                            <td className="px-3 py-3 text-slate-700">
                              {customerName(invoice.customerSnapshot)}
                            </td>

                            <td className="px-3 py-3 text-slate-500">
                              {formatDate(invoice.invoiceDate)}
                            </td>

                            <td className="px-3 py-3 text-right font-medium text-slate-800">
                              {money(invoice.grandTotal)}
                            </td>

                            <td className="px-3 py-3 text-right font-medium text-orange-700">
                              {money(invoice.balanceDue)}
                            </td>

                            <td className="px-3 py-3">
                              <StatusBadge status={invoice.paymentStatus} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* RECENT ORDERS + STOCK MOVEMENTS */}

            <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {/* ORDERS */}

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
                <SectionHeading
                  title="Recent Sales Orders"
                  subtitle="Latest distributor orders"
                  icon={ShoppingCart}
                />

                {dashboard.recentOrders.length === 0 ? (
                  <EmptyState message="No sales orders found." />
                ) : (
                  <div className="space-y-3">
                    {dashboard.recentOrders.map((order) => (
                      <div
                        key={order._id}
                        className="flex min-w-0 flex-col items-stretch justify-between gap-2 rounded-xl border border-slate-100 p-3 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-3"
                      >
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold leading-snug text-slate-800">
                            {order.orderNumber}
                          </p>

                          <p className="mt-1 whitespace-normal break-words text-xs leading-relaxed text-slate-500">
                            {customerName(order.customerSnapshot)}
                            {" · "}
                            {formatDate(order.orderDate)}
                          </p>

                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {money(order.grandTotal)}
                          </p>
                        </div>

                        <StatusBadge status={order.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* STOCK MOVEMENTS */}

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
                <SectionHeading
                  title="Recent Stock Movements"
                  subtitle="Latest inventory activity"
                  icon={Activity}
                />

                {dashboard.recentStockMovements.length === 0 ? (
                  <EmptyState message="No stock movements found." />
                ) : (
                  <div className="space-y-3">
                    {dashboard.recentStockMovements.map((movement) => {
                      const isIn = movement.quantityIn > 0;

                      return (
                        <div
                          key={movement._id}
                          className="flex min-w-0 flex-col items-stretch justify-between gap-2 rounded-xl border border-slate-100 p-3 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`rounded-xl p-2 ${
                                isIn
                                  ? "bg-emerald-50 text-emerald-600"
                                  : "bg-orange-50 text-orange-600"
                              }`}
                            >
                              {isIn ? (
                                <ArrowDownRight size={18} />
                              ) : (
                                <ArrowUpRight size={18} />
                              )}
                            </div>

                            <div className="min-w-0">
                              <p className="whitespace-normal break-words text-sm font-semibold leading-snug text-slate-800">
                                {movement.productId?.name || "Product"}
                              </p>

                              <p className="mt-1 whitespace-normal break-words text-xs leading-relaxed text-slate-500">
                                {movement.movementType.replaceAll("_", " ")}
                                {" · "}
                                {formatDate(movement.movementDate)}
                              </p>

                              {movement.referenceNumber && (
                                <p className="mt-1 whitespace-normal break-words text-[11px] leading-relaxed text-slate-400">
                                  Ref: {movement.referenceNumber}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <p
                              className={`text-sm font-bold ${
                                isIn ? "text-emerald-600" : "text-orange-600"
                              }`}
                            >
                              {isIn ? "+" : "-"}
                              {formatNumber(
                                isIn
                                  ? movement.quantityIn
                                  : movement.quantityOut
                              )}{" "}
                              {movement.unit}
                            </p>

                            <p className="text-[11px] text-slate-500">
                              Balance: {formatNumber(movement.balanceAfter)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* GST BREAKDOWN */}

            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
              <SectionHeading
                title="GST Breakdown"
                subtitle="Tax recorded on issued invoices"
                icon={IndianRupee}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  ["CGST", dashboard.sales.cgst],
                  ["SGST", dashboard.sales.sgst],
                  ["IGST", dashboard.sales.igst],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl bg-slate-50 p-4"
                  >
                    <p className="text-sm text-slate-500">{label}</p>

                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {money(Number(value))}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* LEDGER SUMMARY */}

            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
              <SectionHeading
                title="Customer Ledger Summary"
                subtitle="Informational debit and credit totals"
                icon={Wallet}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-blue-50 p-4">
                  <p className="text-sm text-blue-700">Total Debit</p>
                  <p className="mt-1 text-xl font-bold text-blue-900">
                    {money(dashboard.ledger.totalDebit)}
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-700">Total Credit</p>
                  <p className="mt-1 text-xl font-bold text-emerald-900">
                    {money(dashboard.ledger.totalCredit)}
                  </p>
                </div>

                <div className="rounded-xl bg-violet-50 p-4">
                  <p className="text-sm text-violet-700">Net Debit</p>
                  <p className="mt-1 text-xl font-bold text-violet-900">
                    {money(dashboard.ledger.netDebit)}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-500">
                {formatNumber(dashboard.ledger.entryCount)} ledger entries. This
                is not the same as invoice outstanding.
              </p>
            </section>

            {/* FOOTER */}

            <footer className="flex flex-col gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Dashboard figures belong to the selected business profile.
              </span>

              <span>
                Last updated: {formatDate(lastUpdated || dashboard.generatedAt)}
              </span>
            </footer>
          </>
        )}
      </div>
    </main>
  );
}
