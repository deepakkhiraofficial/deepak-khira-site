"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  RefreshCw,
  Search,
  Users,
  Clock,
  CheckCircle2,
  Activity,
  MapPin,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  isDefault?: boolean;
  isActive?: boolean;
};

type Salesman = {
  _id: string;
  name: string;
  email?: string;
};

type VisitPerson = {
  _id: string;
  name?: string;
  email?: string;
  customerName?: string;
  businessName?: string;
  phone?: string;
};

type Visit = {
  _id: string;
  salesmanId: VisitPerson;
  customerId: VisitPerson;
  visitDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  purpose?: string;
  notes?: string;
  outcome?: string;
  status: string;
  location?: {
    address?: string;
    latitude?: number | null;
    longitude?: number | null;
  };
};

type VisitData = {
  visits: Visit[];
  summary: {
    total: number;
    inProgress: number;
    completed: number;
  };
};

const outcomeLabels: Record<string, string> = {
  ORDER_RECEIVED: "Order Received",
  PAYMENT_COLLECTED: "Payment Collected",
  FOLLOW_UP: "Follow Up",
  NO_ORDER: "No Order",
  CUSTOMER_UNAVAILABLE: "Customer Unavailable",
  OTHER: "Other",
};

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getPersonName(person?: VisitPerson | string | null, fallback = "—") {
  if (!person || typeof person === "string") return fallback;
  return person.name || person.customerName || person.businessName || fallback;
}

function StatCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className={`rounded-xl p-3 ${color}`}>{icon}</div>
      </div>
      <p className="mt-3 text-3xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

export default function SalesmanVisitsPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [selectedProfile, setSelectedProfile] = useState("");
  const [selectedSalesman, setSelectedSalesman] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");

  const [visits, setVisits] = useState<Visit[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    inProgress: 0,
    completed: 0,
  });

  const [profilesLoading, setProfilesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchProfiles = useCallback(async () => {
    setProfilesLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/billing/business-profile", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load profiles.");
      }

      const list: BusinessProfile[] = Array.isArray(result.data)
        ? result.data.filter(
            (profile: BusinessProfile) => profile.isActive !== false
          )
        : [];

      setProfiles(list);

      const defaultProfile =
        list.find((profile) => profile.isDefault) || list[0];

      if (defaultProfile) {
        setSelectedProfile(defaultProfile._id);
      } else {
        setError("No active Business Profile found.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load profiles.");
    } finally {
      setProfilesLoading(false);
    }
  }, []);

  const fetchSalesmen = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/distributor/salesmen", {
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load salesmen.");
      }

      const uniqueSalesmen = new Map<string, Salesman>();

      (result.salesmen || []).forEach(
        (
          item: Salesman & {
            _id?: string;
            id?: string;
            isActive?: boolean;
            isArchived?: boolean;
          }
        ) => {
          const id = item._id || item.id;

          if (
            id &&
            item.isActive !== false &&
            item.isArchived !== true &&
            !uniqueSalesmen.has(id)
          ) {
            uniqueSalesmen.set(id, {
              ...item,
              _id: id,
            });
          }
        }
      );

      setSalesmen(Array.from(uniqueSalesmen.values()));
    } catch (err) {
      console.error("[VISITS SALESMEN]", err);
    }
  }, []);

  const fetchVisits = useCallback(async () => {
    if (!selectedProfile) return;

    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        businessProfileId: selectedProfile,
      });

      if (selectedSalesman) params.set("salesmanId", selectedSalesman);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (status) params.set("status", status);

      const response = await fetch(
        `/api/admin/distributor/salesmen/visits?${params.toString()}`,
        {
          credentials: "include",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load visits.");
      }

      setVisits(result.data?.visits || []);
      setSummary(
        result.data?.summary || {
          total: 0,
          inProgress: 0,
          completed: 0,
        }
      );
    } catch (err) {
      setVisits([]);
      setSummary({ total: 0, inProgress: 0, completed: 0 });
      setError(err instanceof Error ? err.message : "Unable to load visits.");
    } finally {
      setLoading(false);
    }
  }, [selectedProfile, selectedSalesman, from, to, status]);

  useEffect(() => {
    void fetchProfiles();
    void fetchSalesmen();
  }, [fetchProfiles, fetchSalesmen]);

  useEffect(() => {
    if (selectedProfile) void fetchVisits();
  }, [selectedProfile, fetchVisits]);

  const filteredVisits = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return visits;

    return visits.filter((visit) => {
      const salesman = getPersonName(visit.salesmanId, "");
      const customer = getPersonName(visit.customerId, "");
      const business =
        typeof visit.customerId === "object"
          ? visit.customerId.businessName || ""
          : "";

      return [
        salesman,
        customer,
        business,
        visit.purpose || "",
        visit.notes || "",
        outcomeLabels[visit.outcome || ""] || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [visits, search]);

  const resetFilters = () => {
    setSelectedSalesman("");
    setFrom("");
    setTo("");
    setStatus("");
    setSearch("");
  };

  return (
    <div className="min-h-screen space-y-6 bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/distributor/salesmen"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Salesmen
          </Link>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Salesman Visits
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track customer visits, check-ins, check-outs and visit outcomes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchVisits()}
          disabled={loading || !selectedProfile}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="ml-auto"
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="mb-2 block text-sm font-semibold text-slate-700">
          Business Profile
        </label>

        <select
          value={selectedProfile}
          onChange={(event) => setSelectedProfile(event.target.value)}
          disabled={profilesLoading || profiles.length === 0}
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-xl"
        >
          <option value="">Select Business Profile</option>
          {profiles.map((profile) => (
            <option key={profile._id} value={profile._id}>
              {profile.tradeName || profile.legalName}
              {profile.isDefault ? " (Default)" : ""}
            </option>
          ))}
        </select>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Visits"
          value={summary.total}
          icon={<Users size={21} />}
          color="bg-blue-50 text-blue-600"
        />
        <StatCard
          title="In Progress"
          value={summary.inProgress}
          icon={<Activity size={21} />}
          color="bg-amber-50 text-amber-600"
        />
        <StatCard
          title="Completed"
          value={summary.completed}
          icon={<CheckCircle2 size={21} />}
          color="bg-emerald-50 text-emerald-600"
        />
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <CalendarDays size={19} className="text-blue-600" />
          <h2 className="font-semibold text-slate-900">Visit Filters</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              Salesman
            </label>
            <select
              value={selectedSalesman}
              onChange={(event) => setSelectedSalesman(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
            >
              <option value="">All Salesmen</option>
              {salesmen.map((salesman) => (
                <option key={`salesman-${salesman._id}`} value={salesman._id}>
                  {salesman.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              From Date
            </label>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              To Date
            </label>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">
              Visit Status
            </label>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search salesman, customer, purpose or outcome..."
              className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-2 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Visit Records</h2>
            <p className="mt-1 text-xs text-slate-500">
              Showing {filteredVisits.length} records (maximum 200 from API)
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {selectedProfile
              ? profiles.find((p) => p._id === selectedProfile)?.tradeName ||
                profiles.find((p) => p._id === selectedProfile)?.legalName
              : "No profile selected"}
          </span>
        </div>

        {loading || profilesLoading ? (
          <div className="flex min-h-56 items-center justify-center">
            <Loader2 size={28} className="animate-spin text-blue-600" />
            <span className="ml-3 text-sm text-slate-500">
              Loading visit records...
            </span>
          </div>
        ) : filteredVisits.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <MapPin size={38} className="mx-auto text-slate-300" />
            <h3 className="mt-3 font-semibold text-slate-800">
              No visits found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Visits will appear here after a salesman checks in with a
              customer.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredVisits.map((visit) => {
              const isCompleted = visit.status === "COMPLETED";
              const customer = visit.customerId;

              return (
                <article
                  key={visit._id}
                  className="space-y-4 p-5 transition hover:bg-slate-50/70"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900">
                        {getPersonName(customer, "Customer")}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {typeof customer === "object"
                          ? customer.businessName || customer.phone || ""
                          : ""}
                      </p>
                      <p className="mt-2 text-xs text-slate-500">
                        Salesman:{" "}
                        <span className="font-semibold text-slate-700">
                          {getPersonName(visit.salesmanId, "Salesman")}
                        </span>
                      </p>
                    </div>

                    <span
                      className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${
                        isCompleted
                          ? "bg-emerald-50 text-emerald-700"
                          : visit.status === "IN_PROGRESS"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {visit.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Visit Date</p>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {formatDate(visit.visitDate)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Check In</p>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {formatDate(visit.checkInAt)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Check Out</p>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {formatDate(visit.checkOutAt)}
                      </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Outcome</p>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {outcomeLabels[visit.outcome || ""] || "—"}
                      </p>
                    </div>
                  </div>

                  {visit.purpose && (
                    <p className="text-sm text-slate-600">
                      <span className="font-semibold text-slate-800">
                        Purpose:
                      </span>{" "}
                      {visit.purpose}
                    </p>
                  )}

                  {visit.notes && (
                    <p className="text-sm text-slate-600">
                      <span className="font-semibold text-slate-800">
                        Notes:
                      </span>{" "}
                      {visit.notes}
                    </p>
                  )}

                  {visit.location?.address && (
                    <p className="flex items-start gap-2 text-xs text-slate-500">
                      <MapPin size={15} className="mt-0.5 shrink-0" />
                      {visit.location.address}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
