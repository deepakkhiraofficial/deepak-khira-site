"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Users,
  Search,
  RefreshCw,
  ArrowLeft,
  Phone,
  Mail,
  MapPin,
  CalendarDays,
  BriefcaseBusiness,
  UserRound,
  AlertCircle,
  Pencil,
  Plus,
  UserCheck,
  UserX,
  Filter,
  X,
  ChevronRight,
  ImageOff,
} from "lucide-react";

type SalesmanProfile = {
  mobile?: string;
  photo?: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  joiningDate?: string;
  employeeId?: string;
  emergencyContact?: string;
  remarks?: string;
};

type Salesman = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isArchived?: boolean;
  assignedBrands: string[];
  createdAt: string;
  profile?: SalesmanProfile;
};

type ApiResponse = {
  success: boolean;
  message: string;
  salesmen?: Salesman[];
};

function formatDate(value?: string) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function ProfileAvatar({ name, photo }: { name: string; photo?: string }) {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-blue-100 bg-blue-50 text-sm font-bold text-blue-700">
      {photo && !imageError ? (
        <img
          src={photo}
          alt={`${name} profile`}
          className="h-full w-full object-cover"
          onError={() => setImageError(true)}
        />
      ) : (
        getInitials(name)
      )}
    </div>
  );
}

export default function SalesmanProfilesPage() {
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchSalesmen = useCallback(async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/admin/distributor/salesmen", {
        credentials: "include",
        cache: "no-store",
        signal,
      });

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load salesman profiles.");
      }

      setSalesmen(
        Array.isArray(result.salesmen)
          ? result.salesmen.filter((salesman) => !salesman.isArchived)
          : []
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }

      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    void fetchSalesmen(controller.signal);

    return () => controller.abort();
  }, [fetchSalesmen]);

  const filteredSalesmen = useMemo(() => {
    const query = search.trim().toLowerCase();

    return salesmen.filter((salesman) => {
      const profile = salesman.profile || {};

      const matchesSearch =
        !query ||
        salesman.name.toLowerCase().includes(query) ||
        salesman.email.toLowerCase().includes(query) ||
        (profile.mobile || "").toLowerCase().includes(query) ||
        (profile.employeeId || "").toLowerCase().includes(query) ||
        (profile.city || "").toLowerCase().includes(query) ||
        (profile.state || "").toLowerCase().includes(query) ||
        salesman.assignedBrands.some((brand) =>
          brand.toLowerCase().includes(query)
        );

      const matchesStatus =
        status === "all" ||
        (status === "active" && salesman.isActive) ||
        (status === "inactive" && !salesman.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [salesmen, search, status]);

  const activeCount = salesmen.filter((salesman) => salesman.isActive).length;

  const inactiveCount = salesmen.filter(
    (salesman) => !salesman.isActive
  ).length;

  const incompleteCount = salesmen.filter(
    (salesman) =>
      !salesman.profile?.mobile ||
      !salesman.profile?.employeeId ||
      !salesman.profile?.city
  ).length;

  const clearFilters = () => {
    setSearch("");
    setStatus("all");
  };

  return (
    <div className="min-h-screen bg-slate-50 px-3 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6 pb-10">
        {/* HEADER */}

        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <Link
              href="/admin/distributor/salesmen"
              className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-blue-600 transition hover:text-blue-800"
            >
              <ArrowLeft size={16} />
              Back to Salesman Management
            </Link>

            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Users size={16} />
              Distributor Management
              <ChevronRight size={14} />
              <span className="font-medium text-blue-600">
                Employee Directory
              </span>
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Salesman Profiles
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage employee information, contact details and brand
              assignments.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void fetchSalesmen()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <Link
              href="/admin/distributor/salesmen/profiles/create"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus size={18} />
              Create Profile
            </Link>
          </div>
        </div>

        {/* SUMMARY CARDS */}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Total Salesmen
              </p>
              <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                <Users size={21} />
              </div>
            </div>

            <p className="mt-3 text-2xl font-bold text-slate-900">
              {salesmen.length}
            </p>

            <p className="mt-1 text-xs text-slate-400">Registered employees</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Active Accounts
              </p>
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                <UserCheck size={21} />
              </div>
            </div>

            <p className="mt-3 text-2xl font-bold text-emerald-700">
              {activeCount}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              Currently active employees
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Inactive Accounts
              </p>
              <div className="rounded-xl bg-red-50 p-3 text-red-600">
                <UserX size={21} />
              </div>
            </div>

            <p className="mt-3 text-2xl font-bold text-red-700">
              {inactiveCount}
            </p>

            <p className="mt-1 text-xs text-slate-400">Deactivated employees</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Incomplete Profiles
              </p>
              <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
                <AlertCircle size={21} />
              </div>
            </div>

            <p className="mt-3 text-2xl font-bold text-amber-700">
              {incompleteCount}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              Profiles needing attention
            </p>
          </div>
        </div>

        {/* SEARCH AND FILTER */}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, mobile, employee ID, city, brand..."
                className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-10 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X size={17} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 lg:w-64">
              <Filter size={17} className="shrink-0 text-slate-400" />

              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500"
              >
                <option value="all">All Accounts</option>
                <option value="active">Active Accounts</option>
                <option value="inactive">Inactive Accounts</option>
              </select>
            </div>

            {(search || status !== "all") && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                <X size={16} />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* ERROR STATE */}

        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />

            <div className="min-w-0 flex-1">
              <p className="font-semibold">Unable to load profiles</p>
              <p className="mt-1">{error}</p>

              <button
                type="button"
                onClick={() => void fetchSalesmen()}
                className="mt-3 font-semibold underline"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* DIRECTORY */}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-slate-900">
                Employee Directory
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Showing {filteredSalesmen.length} of {salesmen.length} employees
              </p>
            </div>

            <span className="inline-flex w-fit items-center rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
              {filteredSalesmen.length} Matching Profiles
            </span>
          </div>

          {/* LOADING */}

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <RefreshCw size={25} className="animate-spin text-blue-600" />
              Loading employee profiles...
            </div>
          ) : filteredSalesmen.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-4 text-center">
              <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
                <Users size={32} />
              </div>

              <h3 className="mt-4 font-semibold text-slate-800">
                No profiles found
              </h3>

              <p className="mt-1 max-w-sm text-sm text-slate-500">
                No employee matches your current search or filter.
              </p>

              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE */}

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1050px] text-left">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Employee</th>

                      <th className="px-5 py-4 font-semibold">Contact</th>

                      <th className="px-5 py-4 font-semibold">Location</th>

                      <th className="px-5 py-4 font-semibold">Joining Date</th>

                      <th className="px-5 py-4 font-semibold">Brands</th>

                      <th className="px-5 py-4 text-center font-semibold">
                        Status
                      </th>

                      <th className="px-5 py-4 text-center font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredSalesmen.map((salesman) => {
                      const profile = salesman.profile || {};

                      return (
                        <tr
                          key={salesman.id}
                          className="transition hover:bg-slate-50/70"
                        >
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <ProfileAvatar
                                name={salesman.name}
                                photo={profile.photo}
                              />

                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900">
                                  {salesman.name}
                                </p>

                                <p className="mt-1 text-xs text-slate-500">
                                  ID: {profile.employeeId || "Not assigned"}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <p className="flex items-center gap-2 text-sm text-slate-700">
                              <Phone
                                size={14}
                                className="shrink-0 text-slate-400"
                              />
                              {profile.mobile || "Not added"}
                            </p>

                            <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                              <Mail size={13} className="shrink-0" />
                              <span className="max-w-48 truncate">
                                {salesman.email}
                              </span>
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="flex items-center gap-2 text-sm text-slate-700">
                              <MapPin
                                size={14}
                                className="shrink-0 text-slate-400"
                              />
                              {profile.city || "—"}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {profile.state || ""}
                              {profile.pinCode ? ` - ${profile.pinCode}` : ""}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <p className="flex items-center gap-2 text-sm text-slate-600">
                              <CalendarDays
                                size={14}
                                className="shrink-0 text-slate-400"
                              />
                              {formatDate(profile.joiningDate)}
                            </p>
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex max-w-48 flex-wrap gap-1">
                              {salesman.assignedBrands.length ? (
                                <>
                                  {salesman.assignedBrands
                                    .slice(0, 2)
                                    .map((brand) => (
                                      <span
                                        key={brand}
                                        className="rounded-lg bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700"
                                      >
                                        {brand}
                                      </span>
                                    ))}

                                  {salesman.assignedBrands.length > 2 && (
                                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600">
                                      +{salesman.assignedBrands.length - 2}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  No brands
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-5 py-4 text-center">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                salesman.isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-red-50 text-red-700"
                              }`}
                            >
                              {salesman.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-center">
                            <Link
                              href={`/admin/distributor/salesmen/profiles/${salesman.id}/edit`}
                              className="inline-flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100"
                            >
                              <Pencil size={14} />
                              Edit
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE CARDS */}

              <div className="divide-y divide-slate-100 md:hidden">
                {filteredSalesmen.map((salesman) => {
                  const profile = salesman.profile || {};

                  return (
                    <div
                      key={salesman.id}
                      className="space-y-4 p-4 transition hover:bg-slate-50/70"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <ProfileAvatar
                            name={salesman.name}
                            photo={profile.photo}
                          />

                          <div className="min-w-0">
                            <p className="break-words font-semibold text-slate-900">
                              {salesman.name}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {profile.employeeId || "Employee ID not assigned"}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                            salesman.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {salesman.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <div className="space-y-3 text-sm text-slate-600">
                        <p className="flex items-center gap-2 break-all">
                          <Mail size={15} className="shrink-0 text-slate-400" />
                          {salesman.email}
                        </p>

                        <p className="flex items-center gap-2">
                          <Phone
                            size={15}
                            className="shrink-0 text-slate-400"
                          />
                          {profile.mobile || "Mobile not added"}
                        </p>

                        <p className="flex items-center gap-2">
                          <MapPin
                            size={15}
                            className="shrink-0 text-slate-400"
                          />
                          {[profile.city, profile.state, profile.pinCode]
                            .filter(Boolean)
                            .join(", ") || "Location not added"}
                        </p>

                        <p className="flex items-start gap-2">
                          <BriefcaseBusiness
                            size={15}
                            className="mt-0.5 shrink-0 text-slate-400"
                          />

                          <span className="break-words">
                            {salesman.assignedBrands.length
                              ? salesman.assignedBrands.join(", ")
                              : "No brands assigned"}
                          </span>
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Joining Date</p>

                        <p className="mt-1 text-sm font-semibold text-slate-800">
                          {formatDate(profile.joiningDate)}
                        </p>
                      </div>

                      <Link
                        href={`/admin/distributor/salesmen/profiles/${salesman.id}/edit`}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                      >
                        <Pencil size={16} />
                        Edit Profile
                      </Link>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* FOOTER */}

        <div className="flex flex-col justify-between gap-2 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>Employee Directory · Salesman Management</p>

          <p>Showing active and inactive, non-archived employees.</p>
        </div>
      </div>
    </div>
  );
}
