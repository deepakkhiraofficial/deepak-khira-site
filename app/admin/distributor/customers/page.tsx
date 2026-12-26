"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  Users,
  RefreshCw,
  Eye,
  Pencil,
  Phone,
  Mail,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Building2,
  Wallet,
  Filter,
  AlertCircle,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  registrationType: string;
  isDefault?: boolean;
  isActive: boolean;
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  customerType: "REGISTERED" | "UNREGISTERED";
  gstin?: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  billingAddress?: {
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
  };
  openingBalance: number;
  balanceType: "RECEIVABLE" | "PAYABLE";
  creditLimit: number;
  currentBalance: number;
  balanceStatus: "RECEIVABLE" | "ADVANCE" | "SETTLED";
  isActive: boolean;
  createdAt: string;
};

type ApiResponse = {
  success: boolean;
  message: string;
  data: {
    businessProfile?: {
      id: string;
      legalName: string;
      tradeName?: string;
      registrationType: string;
    };
    customers: Customer[];
    pagination: {
      page: number;
      limit: number;
      totalRecords: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
    summary: {
      recordsOnPage: number;
    };
  };
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value || 0);

export default function DistributorCustomersPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [profileId, setProfileId] = useState("");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const [search, setSearch] = useState("");
  const [customerType, setCustomerType] = useState("all");
  const [status, setStatus] = useState("active");

  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [profileError, setProfileError] = useState("");

  // Load business profiles
  useEffect(() => {
    const controller = new AbortController();

    const loadProfiles = async () => {
      try {
        setLoadingProfiles(true);
        setProfileError("");

        const response = await fetch("/api/admin/billing/business-profile", {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load business profiles."
          );
        }

        const profileList: BusinessProfile[] = Array.isArray(result.data)
          ? result.data.filter((item: BusinessProfile) => item.isActive)
          : [];

        setProfiles(profileList);

        setProfileId((current) => {
          if (current && profileList.some((p) => p._id === current)) {
            return current;
          }

          return (
            profileList.find((p) => p.isDefault)?._id ||
            profileList[0]?._id ||
            ""
          );
        });

        if (!profileList.length) {
          setProfileError("No active business profile found.");
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setProfileError(
          err instanceof Error
            ? err.message
            : "Failed to load business profiles."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingProfiles(false);
        }
      }
    };

    loadProfiles();

    return () => controller.abort();
  }, []);

  // Fetch customers
  const fetchCustomers = useCallback(
    async (signal?: AbortSignal) => {
      if (!profileId) {
        setCustomers([]);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          businessProfileId: profileId,
          page: String(page),
          limit: String(limit),
          status,
        });

        if (search.trim()) {
          params.set("search", search.trim());
        }

        if (customerType !== "all") {
          params.set("customerType", customerType);
        }

        const response = await fetch(
          `/api/admin/distributor/customers?${params.toString()}`,
          {
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );

        const result: ApiResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to fetch customers.");
        }

        setCustomers(result.data.customers || []);
        setTotalRecords(result.data.pagination.totalRecords || 0);
        setTotalPages(result.data.pagination.totalPages || 0);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setCustomers([]);
        setTotalRecords(0);
        setTotalPages(0);

        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading customers."
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [profileId, page, limit, search, customerType, status]
  );

  useEffect(() => {
    const controller = new AbortController();

    const timer = setTimeout(() => {
      fetchCustomers(controller.signal);
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchCustomers]);

  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const handleProfileChange = (value: string) => {
    setProfileId(value);
    setPage(1);
  };

  const activeProfile = profiles.find((p) => p._id === profileId);

  const totalReceivable = customers.reduce(
    (sum, customer) => sum + Math.max(0, customer.currentBalance || 0),
    0
  );

  const totalAdvance = customers.reduce(
    (sum, customer) =>
      sum + Math.abs(Math.min(0, customer.currentBalance || 0)),
    0
  );

  return (
    <div className="min-h-screen w-full min-w-0 bg-slate-50 px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl min-w-0 space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 sm:text-sm">
              <Users size={16} />
              <span>Distributor Management</span>
              <span>/</span>
              <span className="text-blue-600">Customers</span>
            </div>

            <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl lg:text-3xl">
              Customer Management
            </h1>

            <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-500">
              Manage customers, outstanding balances and account details.
            </p>
          </div>

          <Link
            href="/admin/distributor/customers/create"
            className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto sm:px-5"
          >
            <Plus size={18} />
            Add Customer
          </Link>
        </div>

        {/* Business Profile */}
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="shrink-0 rounded-xl bg-blue-50 p-3 text-blue-600">
                <Building2 size={22} />
              </div>

              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Selected Business Profile
                </p>
                <p className="break-words text-sm font-semibold text-slate-900 sm:text-base">
                  {activeProfile?.tradeName ||
                    activeProfile?.legalName ||
                    "Select business profile"}
                </p>
              </div>
            </div>

            <select
              value={profileId}
              onChange={(e) => handleProfileChange(e.target.value)}
              disabled={loadingProfiles || profiles.length === 0}
              className="min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-base text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-xs sm:px-4 sm:text-sm"
            >
              {profiles.map((profile) => (
                <option key={profile._id} value={profile._id}>
                  {profile.tradeName || profile.legalName}
                </option>
              ))}
            </select>
          </div>

          {profileError && (
            <p className="mt-3 text-sm text-red-600">{profileError}</p>
          )}
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3 sm:gap-4">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Customers</p>
              <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                <Users size={20} />
              </div>
            </div>
            <p className="mt-3 break-words text-xl font-bold tabular-nums text-slate-900 sm:text-2xl">
              {totalRecords}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Matching customer records
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Receivable on Page</p>
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                <Wallet size={20} />
              </div>
            </div>
            <p className="mt-3 break-words text-xl font-bold tabular-nums text-emerald-700 sm:text-2xl">
              {formatCurrency(totalReceivable)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Positive customer balances
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm min-[420px]:col-span-2 sm:p-5 xl:col-span-1">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">
                Customer Advances on Page
              </p>
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
                <Wallet size={20} />
              </div>
            </div>
            <p className="mt-3 break-words text-xl font-bold tabular-nums text-amber-700 sm:text-2xl">
              {formatCurrency(totalAdvance)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Negative customer balances
            </p>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
          <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="relative min-w-0 lg:col-span-6">
              <Search
                size={19}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                aria-label="Search customers by name, business, phone or GSTIN"
                value={search}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search name, business, phone, GSTIN..."
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-200 py-3 pl-10 pr-3 text-base outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:pr-4 sm:text-sm"
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:col-span-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
              <Filter
                size={18}
                className="hidden shrink-0 text-slate-400 lg:block"
              />

              <select
                value={customerType}
                onChange={(e) => {
                  setCustomerType(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by customer type"
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 sm:text-sm"
              >
                <option value="all">All Customer Types</option>
                <option value="REGISTERED">GST Registered</option>
                <option value="UNREGISTERED">Unregistered</option>
              </select>

              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by customer status"
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 sm:text-sm"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="all">All Status</option>
              </select>

              <button
                type="button"
                onClick={() => fetchCustomers()}
                disabled={loading}
                title="Refresh customers"
                aria-label="Refresh customers"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 p-3 text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 min-[420px]:col-span-2 lg:col-span-1"
              >
                <RefreshCw
                  size={18}
                  className={loading ? "animate-spin" : ""}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex min-w-0 items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:p-4"
          >
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Unable to load customers</p>
              <p className="mt-1 break-words">{error}</p>
            </div>
          </div>
        )}

        {/* Customer List */}
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b border-slate-100 px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <h2 className="font-semibold text-slate-900">
                Customer Directory
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {totalRecords} matching records
              </p>
            </div>

            <span className="text-xs text-slate-400">
              Page {page} of {Math.max(totalPages, 1)}
            </span>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500">
              <RefreshCw size={19} className="animate-spin text-blue-600" />
              Loading customers...
            </div>
          ) : customers.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-4 text-center">
              <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
                <Users size={30} />
              </div>
              <h3 className="mt-4 font-semibold text-slate-800">
                No customers found
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Try changing your search or filters, or create a new customer.
              </p>
              <Link
                href="/admin/distributor/customers/create"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Add Customer
              </Link>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Customer</th>
                      <th className="px-5 py-4 font-semibold">Contact</th>
                      <th className="px-5 py-4 font-semibold">Type</th>
                      <th className="px-5 py-4 font-semibold">Location</th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Current Balance
                      </th>
                      <th className="px-5 py-4 text-center font-semibold">
                        Status
                      </th>
                      <th className="px-5 py-4 text-right font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {customers.map((customer) => (
                      <tr
                        key={customer._id}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-4">
                          <p className="break-words font-semibold text-slate-900">
                            {customer.customerName}
                          </p>
                          <p className="mt-1 break-words text-xs text-slate-500">
                            {customer.businessName || "Individual customer"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2 text-sm text-slate-700">
                            <Phone size={14} className="text-slate-400" />
                            {customer.phone}
                          </div>
                          {customer.email && (
                            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                              <Mail size={13} />
                              {customer.email}
                            </div>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              customer.customerType === "REGISTERED"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {customer.customerType === "REGISTERED"
                              ? "GST Registered"
                              : "Unregistered"}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center gap-1.5 text-sm text-slate-600">
                            <MapPin size={14} className="text-slate-400" />
                            {customer.billingAddress?.city || "-"}
                          </div>
                          <p className="mt-1 text-xs text-slate-400">
                            {customer.billingAddress?.state || ""}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-right">
                          <p
                            className={`font-semibold tabular-nums ${
                              customer.currentBalance > 0
                                ? "text-emerald-700"
                                : customer.currentBalance < 0
                                  ? "text-amber-700"
                                  : "text-slate-600"
                            }`}
                          >
                            {formatCurrency(Math.abs(customer.currentBalance))}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {customer.balanceStatus}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-center">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              customer.isActive
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {customer.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/admin/distributor/customers/${customer._id}`}
                              title="View customer"
                              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                            >
                              <Eye size={17} />
                            </Link>
                            <Link
                              href={`/admin/distributor/customers/${customer._id}?edit=true`}
                              title="Edit customer"
                              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                            >
                              <Pencil size={17} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {customers.map((customer) => (
                  <article
                    key={customer._id}
                    className="min-w-0 space-y-3 p-3 sm:p-4"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-bold text-slate-900 sm:text-base">
                          {customer.customerName}
                        </p>
                        <p className="mt-1 break-words text-xs text-slate-500 sm:text-sm">
                          {customer.businessName || "Individual customer"}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          customer.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {customer.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <div className="grid min-w-0 grid-cols-1 gap-2 text-sm min-[380px]:grid-cols-2">
                      <div className="flex min-w-0 items-start gap-2 text-slate-600">
                        <Phone
                          size={14}
                          className="mt-0.5 shrink-0 text-slate-400"
                        />
                        <span className="break-all">{customer.phone}</span>
                      </div>
                      <div className="flex min-w-0 items-start gap-2 text-slate-600">
                        <MapPin
                          size={14}
                          className="mt-0.5 shrink-0 text-slate-400"
                        />
                        <span className="break-words">
                          {[
                            customer.billingAddress?.city,
                            customer.billingAddress?.state,
                          ]
                            .filter(Boolean)
                            .join(", ") || "Location not available"}
                        </span>
                      </div>
                      {customer.email && (
                        <div className="flex min-w-0 items-start gap-2 text-slate-600 min-[380px]:col-span-2">
                          <Mail
                            size={14}
                            className="mt-0.5 shrink-0 text-slate-400"
                          />
                          <span className="break-all">{customer.email}</span>
                        </div>
                      )}
                      <div className="min-w-0 min-[380px]:col-span-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Customer Type
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-slate-700">
                          {customer.customerType === "REGISTERED"
                            ? "GST Registered"
                            : "Unregistered"}
                        </p>
                        {customer.customerType === "REGISTERED" &&
                          customer.gstin && (
                            <p className="mt-1 break-all text-xs text-slate-500">
                              GSTIN: {customer.gstin}
                            </p>
                          )}
                      </div>
                    </div>

                    <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">
                          {customer.balanceStatus}
                        </p>
                        <p className="mt-1 break-words text-sm font-bold tabular-nums text-slate-900 sm:text-base">
                          {formatCurrency(Math.abs(customer.currentBalance))}
                        </p>
                      </div>

                      <div className="flex shrink-0 gap-2">
                        <Link
                          href={`/admin/distributor/customers/${customer._id}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                          aria-label={`View ${customer.customerName}`}
                          title="View customer"
                        >
                          <Eye size={17} />
                        </Link>
                        <Link
                          href={`/admin/distributor/customers/${customer._id}?edit=true`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                          aria-label={`Edit ${customer.customerName}`}
                          title="Edit customer"
                        >
                          <Pencil size={17} />
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {/* Pagination */}
          <div className="flex min-w-0 flex-col gap-3 border-t border-slate-100 px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs text-slate-500">
              Showing {customers.length} of {totalRecords} customers
            </p>

            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 sm:text-sm"
              >
                <ChevronLeft size={17} />
                Previous
              </button>

              <span className="min-w-12 text-center text-xs font-semibold text-slate-700 sm:min-w-16 sm:text-sm">
                {page} / {Math.max(totalPages, 1)}
              </span>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 sm:text-sm"
              >
                Next
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
