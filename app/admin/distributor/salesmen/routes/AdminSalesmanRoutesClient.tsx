"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
  Route as RouteIcon,
  Search,
  X,
} from "lucide-react";

type SalesmanOption = {
  id: string;
  name: string;
  email?: string;
  isActive?: boolean;
  assignedBrands?: string[];
  profile?: { mobile?: string; employeeId?: string };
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
  billingAddress?: {
    addressLine1?: string;
    city?: string;
    state?: string;
  };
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
  status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | string;
  location?: {
    latitude?: number | null;
    longitude?: number | null;
    address?: string;
  } | null;
};

type VisitSummary = { total: number; inProgress: number; completed: number };
type ApiResult<T> = { success: boolean; message?: string; data?: T };

type BusinessProfile = { id: string; legalName?: string; tradeName?: string };

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

function localDateString(date = new Date()) {
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return adjusted.toISOString().slice(0, 10);
}

function dateDaysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localDateString(date);
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getSalesmanName(
  value: Visit["salesmanId"],
  options: SalesmanOption[]
) {
  if (typeof value === "object" && value) return value.name || "Salesman";
  return options.find((item) => item.id === value)?.name || "Salesman";
}

function getCustomer(value: Visit["customerId"]) {
  return typeof value === "object" && value ? value : null;
}

function getCoordinates(visit: Visit): [number, number] | null {
  const latitude = visit.location?.latitude;
  const longitude = visit.location?.longitude;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return [latitude, longitude];
}

function statusClass(status: string) {
  if (status === "COMPLETED")
    return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (status === "IN_PROGRESS") return "bg-blue-50 text-blue-700 ring-blue-200";
  if (status === "CANCELLED") return "bg-rose-50 text-rose-700 ring-rose-200";
  return "bg-slate-100 text-slate-700 ring-slate-200";
}

function mapsUrl(visits: Visit[]) {
  const points = visits
    .map((visit) => getCoordinates(visit))
    .filter((point): point is [number, number] => point !== null)
    .slice(0, 10);
  if (points.length === 0) return "";
  if (points.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${points[0][0]},${points[0][1]}`;
  }
  const params = new URLSearchParams({
    api: "1",
    origin: `${points[0][0]},${points[0][1]}`,
    destination: `${points[points.length - 1][0]},${points[points.length - 1][1]}`,
    travelmode: "driving",
  });
  if (points.length > 2) {
    params.set(
      "waypoints",
      points
        .slice(1, -1)
        .map(([lat, lng]) => `${lat},${lng}`)
        .join("|")
    );
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: typeof Activity;
  tone: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500 sm:text-sm">
          {label}
        </p>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone}`}
        >
          <Icon size={16} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
        {value.toLocaleString("en-IN")}
      </p>
    </div>
  );
}

export default function AdminSalesmanRoutesClient() {
  const [businessProfile, setBusinessProfile] =
    useState<BusinessProfile | null>(null);
  const [salesmen, setSalesmen] = useState<SalesmanOption[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [summary, setSummary] = useState<VisitSummary>({
    total: 0,
    inProgress: 0,
    completed: 0,
  });

  const [salesmenLoading, setSalesmenLoading] = useState(true);
  const [visitsLoading, setVisitsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [salesmanFilter, setSalesmanFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  // Show recent visit history on first load; date filters are optional.
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");

  const loadSalesmen = useCallback(async () => {
    setSalesmenLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load salesman list.");
      }
      const list = Array.isArray(result.salesmen) ? result.salesmen : [];
      setSalesmen(list);
      setBusinessProfile(result.businessProfile || null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load salesman data."
      );
    } finally {
      setSalesmenLoading(false);
    }
  }, []);

  const loadVisits = useCallback(
    async (isRefresh = false) => {
      if (!businessProfile?.id) return;
      if (isRefresh) setRefreshing(true);
      else setVisitsLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({
          businessProfileId: businessProfile.id,
        });
        if (salesmanFilter) params.set("salesmanId", salesmanFilter);
        if (statusFilter) params.set("status", statusFilter);
        if (fromDate) params.set("from", fromDate);
        if (toDate) params.set("to", toDate);

        const response = await fetch(
          `/api/admin/distributor/salesmen/visits?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );
        const result: ApiResult<{ visits?: Visit[]; summary?: VisitSummary }> =
          await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load route activity.");
        }
        setVisits(Array.isArray(result.data?.visits) ? result.data.visits : []);
        setSummary(
          result.data?.summary || { total: 0, inProgress: 0, completed: 0 }
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load route activity."
        );
        setVisits([]);
        setSummary({ total: 0, inProgress: 0, completed: 0 });
      } finally {
        setVisitsLoading(false);
        setRefreshing(false);
      }
    },
    [businessProfile?.id, salesmanFilter, statusFilter, fromDate, toDate]
  );

  useEffect(() => {
    void loadSalesmen();
  }, [loadSalesmen]);

  useEffect(() => {
    if (businessProfile?.id) void loadVisits();
  }, [businessProfile?.id, loadVisits]);

  const filteredVisits = useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = visits.filter((visit) => {
      if (!query) return true;
      const customer = getCustomer(visit.customerId);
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
    return result;
  }, [visits, search, salesmen]);

  const chronologicalGpsVisits = useMemo(
    () =>
      filteredVisits
        .filter((visit) => getCoordinates(visit) !== null)
        .sort(
          (a, b) =>
            new Date(a.checkInAt || a.visitDate).getTime() -
            new Date(b.checkInAt || b.visitDate).getTime()
        ),
    [filteredVisits]
  );

  const gpsCount = filteredVisits.filter(
    (visit) => getCoordinates(visit) !== null
  ).length;
  const uniqueSalesmen = new Set(
    filteredVisits.map((visit) =>
      typeof visit.salesmanId === "object" && visit.salesmanId
        ? visit.salesmanId._id ||
          visit.salesmanId.id ||
          visit.salesmanId.name ||
          "unknown"
        : visit.salesmanId
    )
  ).size;
  const routeMapUrl = salesmanFilter ? mapsUrl(chronologicalGpsVisits) : "";

  function setDatePreset(preset: "today" | "7d" | "30d" | "all") {
    const today = localDateString();
    setToDate(preset === "all" ? "" : today);
    setFromDate(
      preset === "today"
        ? today
        : preset === "7d"
          ? dateDaysAgo(6)
          : preset === "30d"
            ? dateDaysAgo(29)
            : ""
    );
  }

  async function handleRefresh() {
    if (businessProfile?.id) await loadVisits(true);
    else await loadSalesmen();
  }

  const isInitialLoading = salesmenLoading || visitsLoading;
  const selectedSalesman = salesmen.find(
    (salesman) => salesman.id === salesmanFilter
  );

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1600px] space-y-4 px-3 pb-8 pt-3 sm:space-y-6 sm:px-5 sm:pb-10 sm:pt-5 lg:px-6">
      <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-700 sm:text-xs">
            <RouteIcon size={15} /> Field Operations
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Salesman Routes
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Review GPS-enabled customer visits and the recorded travel sequence.
          </p>
          {businessProfile && (
            <p className="mt-1 truncate text-xs font-medium text-slate-500">
              {businessProfile.tradeName ||
                businessProfile.legalName ||
                "Business Profile"}
            </p>
          )}
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-2">
          <Link
            href="/admin/distributor/salesmen/visits"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <ArrowLeft size={16} /> Visits
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || salesmenLoading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />{" "}
            Refresh
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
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

      {!salesmenLoading && !businessProfile?.id && !error && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          No active business profile was returned for this admin account.
          Configure a business profile before viewing salesman routes.
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <SummaryCard
          label="Recorded Visits"
          value={summary.total}
          icon={Activity}
          tone="bg-blue-50 text-blue-700"
        />
        <SummaryCard
          label="In Progress"
          value={summary.inProgress}
          icon={Clock3}
          tone="bg-amber-50 text-amber-700"
        />
        <SummaryCard
          label="Completed"
          value={summary.completed}
          icon={CheckCircle2}
          tone="bg-emerald-50 text-emerald-700"
        />
        <SummaryCard
          label="GPS Points"
          value={gpsCount}
          icon={MapPin}
          tone="bg-violet-50 text-violet-700"
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-bold text-slate-900">Route Filters</h2>
          <span className="text-xs text-slate-500">
            Latest 200 visits · All dates by default
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Salesman
            </span>
            <select
              value={salesmanFilter}
              onChange={(event) => setSalesmanFilter(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">All salesmen</option>
              {salesmen.map((salesman) => (
                <option key={salesman.id} value={salesman.id}>
                  {salesman.name}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Visit status
            </span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              From date
            </span>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(event) => setFromDate(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              To date
            </span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) => setToDate(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Search visits
            </span>
            <span className="relative block">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Customer, phone, purpose..."
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              />
            </span>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold text-slate-500">
            Quick range:
          </span>
          {(
            [
              ["today", "Today"],
              ["7d", "7 days"],
              ["30d", "30 days"],
              ["all", "All dates"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDatePreset(value)}
              className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setSalesmanFilter("");
              setStatusFilter("");
              setSearch("");
              setDatePreset("all");
            }}
            className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X size={14} /> Reset
          </button>
        </div>
      </section>

      {salesmanFilter && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <Navigation size={19} />
              </span>
              <div className="min-w-0">
                <h2 className="font-bold text-slate-950">
                  Recorded route ·{" "}
                  {selectedSalesman?.name || "Selected salesman"}
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  {chronologicalGpsVisits.length} GPS stops in chronological
                  check-in order. Only visits with saved GPS coordinates are
                  included.
                </p>
              </div>
            </div>
            {routeMapUrl ? (
              <a
                href={routeMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800"
              >
                <MapPin size={16} /> Open Route in Maps{" "}
                <ExternalLink size={14} />
              </a>
            ) : (
              <span className="text-xs font-medium text-slate-500">
                No GPS route points for this filter.
              </span>
            )}
          </div>
          {chronologicalGpsVisits.length > 0 && (
            <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {chronologicalGpsVisits.slice(0, 10).map((visit, index) => {
                const customer = getCustomer(visit.customerId);
                const coordinates = getCoordinates(visit);
                return (
                  <li
                    key={visit._id}
                    className="flex min-w-0 items-start gap-2 rounded-xl border border-blue-100 bg-white/80 p-3"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {customer?.businessName ||
                          customer?.customerName ||
                          "Customer"}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatTime(visit.checkInAt)} ·{" "}
                        {coordinates?.[0].toFixed(5)},{" "}
                        {coordinates?.[1].toFixed(5)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {chronologicalGpsVisits.length > 10 && (
            <p className="mt-2 text-xs text-slate-500">
              Showing the first 10 GPS stops in this preview and map link.
            </p>
          )}
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Visit Route Activity
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {filteredVisits.length} records shown · {uniqueSalesmen} salesmen
            </p>
          </div>
          {visitsLoading && (
            <RefreshCw size={16} className="animate-spin text-blue-600" />
          )}
        </div>

        {isInitialLoading ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-20 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : filteredVisits.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <RouteIcon size={22} />
            </span>
            <h3 className="mt-3 font-bold text-slate-900">
              No route activity found
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              No visits were returned for this business profile. Check that a
              salesman has completed a check-in, or adjust the filters and
              refresh. GPS points appear only when location was captured during
              check-in.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-3 p-3 md:hidden">
              {filteredVisits.map((visit) => {
                const customer = getCustomer(visit.customerId);
                const coordinates = getCoordinates(visit);
                const mapLink = coordinates
                  ? `https://www.google.com/maps/search/?api=1&query=${coordinates[0]},${coordinates[1]}`
                  : "";
                const duration = visit.checkOutAt
                  ? Math.max(
                      0,
                      Math.round(
                        (new Date(visit.checkOutAt).getTime() -
                          new Date(visit.checkInAt).getTime()) /
                          60000
                      )
                    )
                  : null;
                return (
                  <article
                    key={visit._id}
                    className="min-w-0 rounded-xl border border-slate-200 p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-950">
                          {customer?.businessName ||
                            customer?.customerName ||
                            "Customer"}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {customer?.customerName && customer.businessName
                            ? customer.customerName
                            : getSalesmanName(visit.salesmanId, salesmen)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ring-inset ${statusClass(visit.status)}`}
                      >
                        {visit.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                      <div>
                        <p className="text-slate-500">Salesman</p>
                        <p className="mt-0.5 truncate font-semibold text-slate-800">
                          {getSalesmanName(visit.salesmanId, salesmen)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Visit date</p>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {formatDate(visit.visitDate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Check-in / out</p>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {formatTime(visit.checkInAt)} /{" "}
                          {formatTime(visit.checkOutAt)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Duration</p>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {duration === null
                            ? "In progress"
                            : `${duration} min`}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="min-w-0 truncate text-xs text-slate-500">
                        {visit.purpose ||
                          visit.outcome?.replaceAll("_", " ") ||
                          "Visit"}
                      </span>
                      {mapLink ? (
                        <a
                          href={mapLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                        >
                          <MapPin size={14} /> Map
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">
                          GPS unavailable
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Salesman</th>
                    <th className="px-4 py-3">Visit date</th>
                    <th className="px-4 py-3">Check-in / out</th>
                    <th className="px-4 py-3">Purpose / outcome</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">GPS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVisits.map((visit) => {
                    const customer = getCustomer(visit.customerId);
                    const coordinates = getCoordinates(visit);
                    const duration = visit.checkOutAt
                      ? Math.max(
                          0,
                          Math.round(
                            (new Date(visit.checkOutAt).getTime() -
                              new Date(visit.checkInAt).getTime()) /
                              60000
                          )
                        )
                      : null;
                    return (
                      <tr key={visit._id} className="hover:bg-slate-50/80">
                        <td className="max-w-[240px] px-4 py-3">
                          <p className="truncate font-semibold text-slate-900">
                            {customer?.businessName ||
                              customer?.customerName ||
                              "Customer"}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {customer?.phone || customer?.customerName || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">
                          {getSalesmanName(visit.salesmanId, salesmen)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatDate(visit.visitDate)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatTime(visit.checkInAt)} /{" "}
                          {formatTime(visit.checkOutAt)}
                          <p className="mt-0.5 text-xs text-slate-400">
                            {duration === null
                              ? "In progress"
                              : `${duration} min`}
                          </p>
                        </td>
                        <td className="max-w-[200px] px-4 py-3">
                          <p className="truncate font-medium text-slate-700">
                            {visit.purpose || "—"}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {visit.outcome?.replaceAll("_", " ") || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ring-inset ${statusClass(visit.status)}`}
                          >
                            {visit.status.replaceAll("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {coordinates ? (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${coordinates[0]},${coordinates[1]}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                            >
                              <MapPin size={14} /> Open map
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Not captured
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <p className="text-[11px] leading-5 text-slate-500">
        Route sequence is reconstructed from saved GPS check-ins for the
        selected salesman and date filters. It does not create planned routes or
        alter visit records.
      </p>
    </main>
  );
}
