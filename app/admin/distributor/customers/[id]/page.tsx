"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  UserRound,
  Building2,
  Phone,
  Mail,
  MapPin,
  Wallet,
  RefreshCw,
  Pencil,
  X,
  Save,
  Printer,
  ReceiptText,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  FileText,
  CreditCard,
  CalendarDays,
} from "lucide-react";

type Address = {
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  district?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  country?: string;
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
  billingAddress?: Address;
  shippingAddress?: Address;
  sameAsBilling?: boolean;
  openingBalance: number;
  balanceType: "RECEIVABLE" | "PAYABLE";
  creditLimit: number;
  notes?: string;
  isActive: boolean;
  currentBalance: number;
  balanceStatus: "RECEIVABLE" | "ADVANCE" | "SETTLED";
  createdAt: string;
};

type LedgerEntry = {
  _id: string;
  transactionType: string;
  entrySide: "DEBIT" | "CREDIT";
  referenceModel?: string;
  referenceId?: string;
  referenceNumber?: string;
  debitAmount: number;
  creditAmount: number;
  balanceAfter: number;
  transactionDate: string;
  paymentMode?: string;
  notes?: string;
};

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  isActive: boolean;
  isDefault?: boolean;
};

type DetailsResponse = {
  success: boolean;
  message: string;
  data: {
    businessProfile: {
      id: string;
      legalName: string;
      tradeName?: string;
      registrationType: string;
    };
    customer: Customer;
    balanceSummary: {
      openingBalance: number;
      balanceType: string;
      totalDebit: number;
      totalCredit: number;
      currentBalance: number;
      balanceStatus: string;
      totalTransactions: number;
    };
    ledger: {
      entries: LedgerEntry[];
      pagination: {
        page: number;
        limit: number;
        totalRecords: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    };
  };
};

const currency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value || 0);

const dateFormat = (value: string) => {
  if (!value) return "-";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const labelClass = "mb-1.5 block text-xs font-semibold text-slate-600";

const initialEditForm = {
  customerName: "",
  businessName: "",
  customerType: "UNREGISTERED" as "REGISTERED" | "UNREGISTERED",
  gstin: "",
  phone: "",
  alternatePhone: "",
  email: "",
  notes: "",
  isActive: true,
};

export default function DistributorCustomerDetailsPage() {
  const params = useParams();
  const customerId = String(params.id || "");

  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [profileId, setProfileId] = useState("");

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [balanceSummary, setBalanceSummary] = useState<
    DetailsResponse["data"]["balanceSummary"] | null
  >(null);

  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalRecords, setTotalRecords] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(initialEditForm);


  // Print state 

  const [printEntries, setPrintEntries] = useState<LedgerEntry[]>([]);
  const [printReady, setPrintReady] = useState(false);

  // Load business profiles
  useEffect(() => {
    const controller = new AbortController();

    const loadProfiles = async () => {
      try {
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

        const list: BusinessProfile[] = Array.isArray(result.data)
          ? result.data.filter((p: BusinessProfile) => p.isActive)
          : [];

        setProfiles(list);

        const defaultProfile = list.find((p) => p.isDefault) || list[0];

        if (defaultProfile) {
          setProfileId(defaultProfile._id);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load business profiles."
        );
      }
    };

    loadProfiles();

    return () => controller.abort();
  }, []);

  // Fetch customer and ledger
  const fetchDetails = useCallback(
    async (signal?: AbortSignal) => {
      if (!profileId || !customerId) return;

      try {
        setLoading(true);
        setError("");

        const query = new URLSearchParams({
          businessProfileId: profileId,
          page: String(page),
          limit: "20",
        });

        const response = await fetch(
          `/api/admin/distributor/customers/${customerId}?${query}`,
          {
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );

        const result: DetailsResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load customer details.");
        }

        setCustomer(result.data.customer);
        setBusinessName(
          result.data.businessProfile.tradeName ||
            result.data.businessProfile.legalName
        );
        setBalanceSummary(result.data.balanceSummary);
        setLedger(result.data.ledger.entries || []);
        setTotalPages(result.data.ledger.pagination.totalPages);
        setTotalRecords(result.data.ledger.pagination.totalRecords);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load customer details."
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [customerId, profileId, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchDetails(controller.signal);

    return () => controller.abort();
  }, [fetchDetails]);

  const openEdit = () => {
    if (!customer) return;

    setEditForm({
      customerName: customer.customerName || "",
      businessName: customer.businessName || "",
      customerType: customer.customerType,
      gstin: customer.gstin || "",
      phone: customer.phone || "",
      alternatePhone: customer.alternatePhone || "",
      email: customer.email || "",
      notes: customer.notes || "",
      isActive: customer.isActive,
    });

    setEditOpen(true);
    setError("");
    setSuccess("");
  };

  const updateEditField = <K extends keyof typeof editForm>(
    field: K,
    value: (typeof editForm)[K]
  ) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const saveCustomer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!profileId || !customer) return;

    setError("");
    setSuccess("");

    if (!editForm.customerName.trim()) {
      setError("Customer name is required.");
      return;
    }

    if (editForm.customerType === "REGISTERED" && !editForm.gstin.trim()) {
      setError("GSTIN is required for a registered customer.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        `/api/admin/distributor/customers/${customerId}?businessProfileId=${profileId}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            customerName: editForm.customerName,
            businessName: editForm.businessName,
            customerType: editForm.customerType,
            gstin: editForm.gstin,
            phone: editForm.phone,
            alternatePhone: editForm.alternatePhone,
            email: editForm.email,
            notes: editForm.notes,
            isActive: editForm.isActive,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Customer update failed.");
      }

      setSuccess("Customer details updated successfully.");
      setEditOpen(false);
      await fetchDetails();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update customer."
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = async () => {
    if (!customer || !profileId) return;

    try {
      setError("");

      const firstParams = new URLSearchParams({
        businessProfileId: profileId,
        page: "1",
        limit: "100",
      });

      const firstResponse = await fetch(
        `/api/admin/distributor/customers/${customerId}?${firstParams}`,
        {
          credentials: "include",
          cache: "no-store",
        }
      );

      const firstResult: DetailsResponse = await firstResponse.json();

      if (!firstResponse.ok || !firstResult.success) {
        throw new Error(firstResult.message || "Unable to prepare statement.");
      }

      const totalPages = firstResult.data.ledger.pagination.totalPages;

      const allEntries = [...firstResult.data.ledger.entries];

      if (totalPages > 1) {
        const remainingRequests = Array.from(
          { length: totalPages - 1 },
          (_, index) => index + 2
        );

        const results = await Promise.all(
          remainingRequests.map(async (currentPage) => {
            const params = new URLSearchParams({
              businessProfileId: profileId,
              page: String(currentPage),
              limit: "100",
            });

            const response = await fetch(
              `/api/admin/distributor/customers/${customerId}?${params}`,
              {
                credentials: "include",
                cache: "no-store",
              }
            );

            const result: DetailsResponse = await response.json();

            if (!response.ok || !result.success) {
              throw new Error(
                result.message || `Unable to load ledger page ${currentPage}.`
              );
            }

            return result.data.ledger.entries;
          })
        );

        results.forEach((entries) => allEntries.push(...entries));
      }

      allEntries.sort(
        (a, b) =>
          new Date(a.transactionDate).getTime() -
          new Date(b.transactionDate).getTime()
      );

      setPrintEntries(allEntries);
      setPrintReady(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to prepare customer statement."
      );
    }
  };


  useEffect(() => {
    if (!printReady) return;

    const handleAfterPrint = () => {
      setPrintReady(false);
    };

    window.addEventListener("afterprint", handleAfterPrint);

    const timer = window.setTimeout(() => {
      window.print();
    }, 500);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [printReady]);

  const address = customer?.billingAddress;

  const statusClass =
    customer?.balanceStatus === "RECEIVABLE"
      ? "text-emerald-700 bg-emerald-50"
      : customer?.balanceStatus === "ADVANCE"
        ? "text-amber-700 bg-amber-50"
        : "text-slate-600 bg-slate-100";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
          <div>
            <Link
              href="/admin/distributor/customers"
              className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600"
            >
              <ArrowLeft size={17} />
              Back to Customers
            </Link>

            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Customer Account
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Customer profile, financial position and ledger statement.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handlePrint}
              type="button"
              disabled={!customer}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Printer size={17} />
              Print Statement
            </button>

            <button
              onClick={openEdit}
              type="button"
              disabled={!customer}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Pencil size={17} />
              Edit Customer
            </button>
          </div>
        </div>

        {/* Business Profile */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center print:hidden">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Building2 size={21} />
            </div>
            <div>
              <p className="text-xs text-slate-400">Business Profile</p>
              <p className="font-semibold text-slate-900">
                {businessName || "Select business profile"}
              </p>
            </div>
          </div>

          <select
            value={profileId}
            onChange={(e) => {
              setProfileId(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm sm:max-w-xs"
          >
            {profiles.map((profile) => (
              <option key={profile._id} value={profile._id}>
                {profile.tradeName || profile.legalName}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 print:hidden">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 print:hidden">
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-72 items-center justify-center gap-3 text-sm text-slate-500">
            <RefreshCw size={20} className="animate-spin text-blue-600" />
            Loading customer account...
          </div>
        ) : customer ? (
          <>
            {/* Customer Profile */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row">
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <UserRound size={27} />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold text-slate-900">
                        {customer.customerName}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          customer.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {customer.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <p className="mt-1 text-sm text-slate-500">
                      {customer.businessName || "Individual Customer"}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                        {customer.customerType === "REGISTERED"
                          ? "GST Registered"
                          : "Unregistered"}
                      </span>

                      {customer.gstin && (
                        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                          GSTIN: {customer.gstin}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 text-sm text-slate-600">
                  <p className="flex items-center gap-2">
                    <Phone size={15} className="text-slate-400" />
                    {customer.phone}
                  </p>

                  {customer.email && (
                    <p className="flex items-center gap-2">
                      <Mail size={15} className="text-slate-400" />
                      {customer.email}
                    </p>
                  )}

                  <p className="flex items-center gap-2">
                    <CalendarDays size={15} className="text-slate-400" />
                    Customer since {dateFormat(customer.createdAt)}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                <div>
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <MapPin size={14} />
                    Billing Address
                  </div>
                  <p className="text-sm leading-6 text-slate-700">
                    {[
                      address?.addressLine1,
                      address?.addressLine2,
                      address?.city,
                      address?.district,
                      address?.state,
                      address?.pincode,
                      address?.country,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Address not available"}
                  </p>
                </div>

                <div>
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <MapPin size={14} />
                    Shipping Address
                  </div>
                  <p className="text-sm leading-6 text-slate-700">
                    {[
                      customer.shippingAddress?.addressLine1,
                      customer.shippingAddress?.addressLine2,
                      customer.shippingAddress?.city,
                      customer.shippingAddress?.district,
                      customer.shippingAddress?.state,
                      customer.shippingAddress?.pincode,
                      customer.shippingAddress?.country,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Address not available"}
                  </p>
                </div>
              </div>

              {customer.notes && (
                <div className="mt-4 rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-500">Notes</p>
                  <p className="mt-1 text-sm text-slate-700">
                    {customer.notes}
                  </p>
                </div>
              )}
            </section>

            {/* Financial Summary */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">Current Balance</p>
                  <Wallet size={19} className="text-blue-600" />
                </div>
                <p className="mt-3 text-2xl font-bold text-slate-900">
                  {currency(Math.abs(customer.currentBalance))}
                </p>
                <span
                  className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass}`}
                >
                  {customer.balanceStatus}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">Total Debit</p>
                <p className="mt-3 text-2xl font-bold text-rose-700">
                  {currency(balanceSummary?.totalDebit || 0)}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  Sales and debit entries
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">Total Credit</p>
                <p className="mt-3 text-2xl font-bold text-emerald-700">
                  {currency(balanceSummary?.totalCredit || 0)}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  Payments and credit entries
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm text-slate-500">Credit Limit</p>
                <p className="mt-3 text-2xl font-bold text-slate-900">
                  {currency(customer.creditLimit)}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  Opening: {currency(customer.openingBalance)}
                </p>
              </div>
            </section>

            {/* Ledger */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                    <ReceiptText size={21} />
                  </div>
                  <div>
                    <h2 className="font-semibold text-slate-900">
                      Customer Ledger
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {totalRecords} total transactions
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => fetchDetails()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 print:hidden"
                >
                  <RefreshCw size={16} />
                  Refresh Ledger
                </button>
              </div>

              {ledger.length === 0 ? (
                <div className="flex min-h-48 flex-col items-center justify-center text-center">
                  <FileText size={30} className="text-slate-300" />
                  <p className="mt-3 font-semibold text-slate-700">
                    No ledger transactions
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    Transactions will appear here when recorded.
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop ledger */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[850px] text-left">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-5 py-4">Date</th>
                          <th className="px-5 py-4">Transaction</th>
                          <th className="px-5 py-4">Reference</th>
                          <th className="px-5 py-4 text-right">Debit</th>
                          <th className="px-5 py-4 text-right">Credit</th>
                          <th className="px-5 py-4 text-right">Balance</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {ledger.map((entry) => (
                          <tr key={entry._id} className="hover:bg-slate-50">
                            <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                              {dateFormat(entry.transactionDate)}
                            </td>

                            <td className="px-5 py-4">
                              <p className="text-sm font-semibold text-slate-800">
                                {entry.transactionType.replaceAll("_", " ")}
                              </p>
                              <p className="mt-1 text-xs text-slate-400">
                                {entry.notes || entry.paymentMode || "-"}
                              </p>
                            </td>

                            <td className="px-5 py-4 text-sm text-slate-600">
                              {entry.referenceNumber || "-"}
                            </td>

                            <td className="px-5 py-4 text-right text-sm font-medium tabular-nums text-rose-700">
                              {entry.debitAmount
                                ? currency(entry.debitAmount)
                                : "-"}
                            </td>

                            <td className="px-5 py-4 text-right text-sm font-medium tabular-nums text-emerald-700">
                              {entry.creditAmount
                                ? currency(entry.creditAmount)
                                : "-"}
                            </td>

                            <td className="px-5 py-4 text-right text-sm font-semibold tabular-nums text-slate-900">
                              {currency(Math.abs(entry.balanceAfter))}
                              <p className="mt-1 text-xs font-normal text-slate-400">
                                {entry.balanceAfter > 0
                                  ? "Receivable"
                                  : entry.balanceAfter < 0
                                    ? "Advance"
                                    : "Settled"}
                              </p>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile ledger */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {ledger.map((entry) => (
                      <div key={entry._id} className="space-y-3 p-4">
                        <div className="flex justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-800">
                              {entry.transactionType.replaceAll("_", " ")}
                            </p>
                            <p className="mt-1 text-xs text-slate-400">
                              {entry.referenceNumber || "No reference"}
                            </p>
                          </div>
                          <p className="shrink-0 text-xs text-slate-500">
                            {dateFormat(entry.transactionDate)}
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3">
                          <div>
                            <p className="text-[11px] text-slate-400">Debit</p>
                            <p className="mt-1 text-sm font-semibold text-rose-700">
                              {currency(entry.debitAmount)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">Credit</p>
                            <p className="mt-1 text-sm font-semibold text-emerald-700">
                              {currency(entry.creditAmount)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-400">
                              Balance
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-900">
                              {currency(Math.abs(entry.balanceAfter))}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Pagination */}
              <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
                <p className="text-xs text-slate-500">
                  Showing {ledger.length} of {totalRecords} transactions
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40"
                  >
                    <ChevronLeft size={18} />
                  </button>

                  <span className="min-w-16 text-center text-sm font-medium text-slate-700">
                    {page} / {Math.max(totalPages, 1)}
                  </span>

                  <button
                    type="button"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40"
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>
            </section>

            {/* Print footer */}
            <div className="hidden print:block">
              <div className="mt-8 border-t border-slate-300 pt-3 text-xs text-slate-500">
                Customer account statement generated on{" "}
                {new Date().toLocaleDateString("en-IN")}. This statement
                reflects the transactions displayed on this page.
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <UserRound size={32} className="mx-auto text-slate-300" />
            <h2 className="mt-3 font-semibold text-slate-800">
              Customer not found
            </h2>
            <Link
              href="/admin/distributor/customers"
              className="mt-4 inline-flex text-sm font-semibold text-blue-600 hover:underline"
            >
              Return to Customer List
            </Link>
          </div>
        )}
      </div>

      {/* Professional A4 Customer Statement */}
      {printReady && customer && (
        <div className="statement-print">
          <div className="statement-header">
            <h1>{businessName}</h1>
            <p>Customer Account Statement</p>
            <div className="statement-line" />
          </div>

          <div className="statement-meta">
            <div>
              <strong>Statement Date:</strong>{" "}
              {new Date().toLocaleDateString("en-IN")}
            </div>
            <div>
              <strong>Customer Since:</strong> {dateFormat(customer.createdAt)}
            </div>
          </div>

          <div className="statement-section">
            <h3>Customer Information</h3>

            <div className="statement-info-grid">
              <div>
                <strong>Customer Name</strong>
                <span>{customer.customerName}</span>
              </div>

              <div>
                <strong>Business Name</strong>
                <span>{customer.businessName || "-"}</span>
              </div>

              <div>
                <strong>Phone</strong>
                <span>{customer.phone}</span>
              </div>

              <div>
                <strong>Email</strong>
                <span>{customer.email || "-"}</span>
              </div>

              <div>
                <strong>Customer Type</strong>
                <span>
                  {customer.customerType === "REGISTERED"
                    ? "GST Registered"
                    : "Unregistered"}
                </span>
              </div>

              {customer.gstin && (
                <div>
                  <strong>GSTIN</strong>
                  <span>{customer.gstin}</span>
                </div>
              )}

              <div className="statement-full">
                <strong>Billing Address</strong>
                <span>
                  {[
                    customer.billingAddress?.addressLine1,
                    customer.billingAddress?.addressLine2,
                    customer.billingAddress?.city,
                    customer.billingAddress?.district,
                    customer.billingAddress?.state,
                    customer.billingAddress?.pincode,
                    customer.billingAddress?.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </div>
            </div>
          </div>

          <div className="statement-section">
            <h3>Account Summary</h3>

            <table className="statement-summary">
              <tbody>
                <tr>
                  <td>Opening Balance</td>
                  <td>{currency(customer.openingBalance)}</td>
                </tr>
                <tr>
                  <td>Total Debit</td>
                  <td>
                    {currency(
                      printEntries.reduce(
                        (sum, entry) => sum + Number(entry.debitAmount || 0),
                        0
                      )
                    )}
                  </td>
                </tr>
                <tr>
                  <td>Total Credit</td>
                  <td>
                    {currency(
                      printEntries.reduce(
                        (sum, entry) => sum + Number(entry.creditAmount || 0),
                        0
                      )
                    )}
                  </td>
                </tr>
                <tr className="statement-closing">
                  <td>Closing Balance</td>
                  <td>
                    {currency(Math.abs(customer.currentBalance))} (
                    {customer.balanceStatus})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="statement-section">
            <h3>Transaction Statement</h3>

            <table className="statement-ledger">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Particulars</th>
                  <th>Reference No.</th>
                  <th className="number">Debit (₹)</th>
                  <th className="number">Credit (₹)</th>
                  <th className="number">Balance (₹)</th>
                </tr>
              </thead>

              <tbody>
                {printEntries.map((entry) => (
                  <tr key={entry._id}>
                    <td>{dateFormat(entry.transactionDate)}</td>
                    <td>
                      <strong>
                        {entry.transactionType.replaceAll("_", " ")}
                      </strong>
                      {entry.notes && <small>{entry.notes}</small>}
                    </td>
                    <td>{entry.referenceNumber || "-"}</td>
                    <td className="number">
                      {entry.debitAmount ? currency(entry.debitAmount) : "-"}
                    </td>
                    <td className="number">
                      {entry.creditAmount ? currency(entry.creditAmount) : "-"}
                    </td>
                    <td className="number">
                      {currency(Math.abs(entry.balanceAfter))}
                      <small>
                        {entry.balanceAfter > 0
                          ? "Receivable"
                          : entry.balanceAfter < 0
                            ? "Advance"
                            : "Settled"}
                      </small>
                    </td>
                  </tr>
                ))}

                {printEntries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="statement-empty">
                      No ledger transactions available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="statement-footer">
            <p>
              This is a computer-generated customer account statement. Please
              contact us if you find any discrepancy.
            </p>

            <div className="statement-signature">
              <span>Authorized Signatory</span>
              <strong>{businessName}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editOpen && customer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 sm:p-6 print:hidden">
          <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-bold text-slate-900">Edit Customer</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Update customer profile information.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close edit form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveCustomer}>
              <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Customer Name *</label>
                    <input
                      className={inputClass}
                      required
                      value={editForm.customerName}
                      onChange={(e) =>
                        updateEditField("customerName", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Business Name</label>
                    <input
                      className={inputClass}
                      value={editForm.businessName}
                      onChange={(e) =>
                        updateEditField("businessName", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Customer Type</label>
                    <select
                      className={inputClass}
                      value={editForm.customerType}
                      onChange={(e) =>
                        updateEditField(
                          "customerType",
                          e.target.value as "REGISTERED" | "UNREGISTERED"
                        )
                      }
                    >
                      <option value="REGISTERED">GST Registered</option>
                      <option value="UNREGISTERED">Unregistered</option>
                    </select>
                  </div>

                  {editForm.customerType === "REGISTERED" && (
                    <div>
                      <label className={labelClass}>GSTIN *</label>
                      <input
                        className={inputClass}
                        required
                        maxLength={15}
                        value={editForm.gstin}
                        onChange={(e) =>
                          updateEditField("gstin", e.target.value.toUpperCase())
                        }
                      />
                    </div>
                  )}

                  <div>
                    <label className={labelClass}>Phone *</label>
                    <input
                      className={inputClass}
                      required
                      value={editForm.phone}
                      onChange={(e) => updateEditField("phone", e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Alternate Phone</label>
                    <input
                      className={inputClass}
                      value={editForm.alternatePhone}
                      onChange={(e) =>
                        updateEditField("alternatePhone", e.target.value)
                      }
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Email</label>
                    <input
                      className={inputClass}
                      type="email"
                      value={editForm.email}
                      onChange={(e) => updateEditField("email", e.target.value)}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Notes</label>
                    <textarea
                      className={inputClass}
                      rows={3}
                      value={editForm.notes}
                      onChange={(e) => updateEditField("notes", e.target.value)}
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                  <input
                    type="checkbox"
                    checked={editForm.isActive}
                    onChange={(e) =>
                      updateEditField("isActive", e.target.checked)
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                  <span className="text-sm font-medium text-slate-700">
                    Customer account is active
                  </span>
                </label>

                <div className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                  Opening balance and credit limit are not editable here.
                  Financial changes must be recorded through a separate
                  accounting transaction.
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 p-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw size={17} className="animate-spin" />
                  ) : (
                    <Save size={17} />
                  )}
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
