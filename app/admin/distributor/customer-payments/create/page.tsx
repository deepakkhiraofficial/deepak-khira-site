"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  CreditCard,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  isDefault?: boolean;
  isActive?: boolean;
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  phone?: string;
  currentBalance: number;
  balanceStatus: "RECEIVABLE" | "ADVANCE" | "SETTLED";
};

type Invoice = {
  _id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: string;
};

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

type OutstandingResponse = {
  customer: Customer;
  invoices: Invoice[];
  summary: {
    invoiceCount: number;
    totalOutstanding: number;
  };
};

const PAYMENT_MODES = [
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
];

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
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

function getToday() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function CreateCustomerPaymentPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [profileId, setProfileId] = useState("");

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [totalOutstanding, setTotalOutstanding] = useState(0);

  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(getToday());
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [transactionReference, setTransactionReference] = useState("");
  const [notes, setNotes] = useState("");

  const [profilesLoading, setProfilesLoading] = useState(true);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [outstandingLoading, setOutstandingLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Read business profile passed from the payment list.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setProfileId(params.get("businessProfileId") || "");
  }, []);

  // Load active business profiles.
  useEffect(() => {
    const controller = new AbortController();

    async function loadProfiles() {
      try {
        setProfilesLoading(true);

        const response = await fetch("/api/admin/billing/business-profile", {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });

        const result: ApiResponse<BusinessProfile[]> = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load business profiles."
          );
        }

        const activeProfiles = (result.data || []).filter(
          (profile) => profile.isActive !== false
        );

        setProfiles(activeProfiles);

        setProfileId((current) => {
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
        if (err instanceof Error && err.name === "AbortError") return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load business profiles."
        );
      } finally {
        if (!controller.signal.aborted) {
          setProfilesLoading(false);
        }
      }
    }

    void loadProfiles();

    return () => controller.abort();
  }, []);

  // Load active customers for the selected business profile.
  useEffect(() => {
    if (!profileId) {
      setCustomers([]);
      return;
    }

    const controller = new AbortController();

    async function loadCustomers() {
      try {
        setCustomersLoading(true);
        setError("");

        const params = new URLSearchParams({
          businessProfileId: profileId,
          page: "1",
          limit: "100",
          status: "active",
        });

        const response = await fetch(
          `/api/admin/distributor/customers?${params.toString()}`,
          {
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load customers.");
        }

        setCustomers(result.data?.customers || []);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(
          err instanceof Error ? err.message : "Unable to load customers."
        );
      } finally {
        if (!controller.signal.aborted) {
          setCustomersLoading(false);
        }
      }
    }

    void loadCustomers();

    return () => controller.abort();
  }, [profileId]);

  // Load invoices for selected customer.
  const loadOutstanding = useCallback(
    async (selectedCustomerId: string, signal?: AbortSignal) => {
      if (!profileId || !selectedCustomerId) {
        setCustomer(null);
        setInvoices([]);
        setTotalOutstanding(0);
        return;
      }

      try {
        setOutstandingLoading(true);
        setError("");

        const params = new URLSearchParams({
          businessProfileId: profileId,
          customerId: selectedCustomerId,
        });

        const response = await fetch(
          `/api/admin/distributor/customer-payments/outstanding?${params.toString()}`,
          {
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );

        const result: ApiResponse<OutstandingResponse> = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load outstanding invoices."
          );
        }

        setCustomer(result.data.customer);
        setInvoices(result.data.invoices || []);
        setTotalOutstanding(Number(result.data.summary?.totalOutstanding || 0));
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setCustomer(null);
        setInvoices([]);
        setTotalOutstanding(0);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load outstanding invoices."
        );
      } finally {
        if (!signal?.aborted) {
          setOutstandingLoading(false);
        }
      }
    },
    [profileId]
  );

  useEffect(() => {
    if (!customerId) {
      setCustomer(null);
      setInvoices([]);
      setTotalOutstanding(0);
      return;
    }

    const controller = new AbortController();

    void loadOutstanding(customerId, controller.signal);

    return () => controller.abort();
  }, [customerId, loadOutstanding]);

  const filteredCustomers = useMemo(() => {
    const search = customerSearch.trim().toLowerCase();

    if (!search) return customers;

    return customers.filter((item) => {
      return (
        item.customerName.toLowerCase().includes(search) ||
        (item.businessName || "").toLowerCase().includes(search) ||
        (item.phone || "").toLowerCase().includes(search)
      );
    });
  }, [customers, customerSearch]);

  const paymentAmount = Number(amount || 0);

  const estimatedAllocated = Math.min(
    Math.max(0, paymentAmount),
    totalOutstanding
  );

  const estimatedAdvance = Math.max(0, paymentAmount - totalOutstanding);

  const isValidAmount =
    Number.isFinite(paymentAmount) &&
    paymentAmount > 0 &&
    Number.isSafeInteger(Math.round(paymentAmount * 100));

  const canSubmit =
    Boolean(profileId) &&
    Boolean(customerId) &&
    Boolean(customer) &&
    isValidAmount &&
    Boolean(paymentDate) &&
    !submitting &&
    !outstandingLoading;

  function resetForm() {
    setCustomerId("");
    setCustomerSearch("");
    setCustomer(null);
    setInvoices([]);
    setTotalOutstanding(0);
    setAmount("");
    setPaymentDate(getToday());
    setPaymentMode("CASH");
    setTransactionReference("");
    setNotes("");
    setError("");
    setSuccess("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!profileId || !customerId) {
      setError("Please select a business profile and customer.");
      return;
    }

    if (!isValidAmount) {
      setError("Enter a valid payment amount greater than zero.");
      return;
    }

    if (!paymentDate) {
      setError("Payment date is required.");
      return;
    }

    if (transactionReference.trim().length > 150) {
      setError("Transaction reference cannot exceed 150 characters.");
      return;
    }

    if (notes.trim().length > 2000) {
      setError("Notes cannot exceed 2000 characters.");
      return;
    }

    try {
      setSubmitting(true);

      const response = await fetch("/api/admin/distributor/customer-payments", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          businessProfileId: profileId,
          customerId,
          amount: paymentAmount,
          paymentDate,
          paymentMode,
          transactionReference: transactionReference.trim(),
          notes: notes.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to record customer payment.");
      }

      const paymentId = result.data?.payment?._id;

      if (!paymentId) {
        throw new Error(
          "Payment was recorded, but the receipt ID was not returned. Please check payment history before retrying."
        );
      }

      setSuccess("Payment recorded successfully.");

      window.location.assign(
        `/admin/distributor/customer-payments/${paymentId}?businessProfileId=${encodeURIComponent(profileId)}`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to record customer payment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const selectedProfile = profiles.find((profile) => profile._id === profileId);

  return (
    <main className="min-h-screen w-full min-w-0 bg-slate-50 px-3 py-4 sm:px-6 sm:py-8">
      <div className="mx-auto w-full min-w-0 max-w-6xl space-y-5 sm:space-y-6">
        {/* Header */}
        <section className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Link
              href={`/admin/distributor/customer-payments?businessProfileId=${encodeURIComponent(profileId)}`}
              className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-blue-600"
            >
              <ArrowLeft size={17} />
              Back to Payments
            </Link>

            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 sm:h-12 sm:w-12">
                <Wallet size={24} />
              </div>

              <div className="min-w-0">
                <h1 className="break-words text-xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Receive Customer Payment
                </h1>
                <p className="mt-1 text-sm leading-5 text-slate-500">
                  Record collections, clear outstanding bills and manage
                  advances.
                </p>
              </div>
            </div>
          </div>

          <div className="flex w-fit max-w-full items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-3 text-xs font-semibold leading-5 text-blue-700 sm:px-4">
            <CheckCircle2 size={16} />
            Secure business-scoped payment
          </div>
        </section>

        {/* Business profile */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-400">
            Business Profile
          </label>

          <select
            value={profileId}
            onChange={(event) => {
              setProfileId(event.target.value);
              setCustomerId("");
              setCustomer(null);
              setInvoices([]);
              setTotalOutstanding(0);
              setCustomers([]);
            }}
            disabled={profilesLoading || profiles.length === 0}
            className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:opacity-50 sm:max-w-md sm:text-sm"
          >
            {profiles.length === 0 && (
              <option value="">No business profile available</option>
            )}

            {profiles.map((profile) => (
              <option key={profile._id} value={profile._id}>
                {profile.tradeName || profile.legalName}
              </option>
            ))}
          </select>

          {selectedProfile && (
            <p className="mt-2 text-xs text-slate-500">
              Active profile:{" "}
              <span className="font-semibold text-slate-700">
                {selectedProfile.tradeName || selectedProfile.legalName}
              </span>
            </p>
          )}
        </section>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <CircleAlert size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer selection */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Search size={18} />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900">Select Customer</h2>
                  <p className="text-xs text-slate-500">
                    Choose the customer who is making the payment.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid min-w-0 gap-4 p-4 sm:p-5 lg:grid-cols-2">
              <div className="min-w-0">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Search Customer
                </label>

                <input
                  type="search"
                  value={customerSearch}
                  onChange={(event) => setCustomerSearch(event.target.value)}
                  placeholder="Customer name, shop or phone..."
                  disabled={!profileId || customersLoading}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 sm:text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Customer <span className="text-rose-500">*</span>
                </label>

                <select
                  required
                  value={customerId}
                  onChange={(event) => {
                    setCustomerId(event.target.value);
                    setAmount("");
                    setError("");
                  }}
                  disabled={!profileId || customersLoading}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:opacity-50 sm:text-sm"
                >
                  <option value="">
                    {customersLoading
                      ? "Loading customers..."
                      : "Select a customer"}
                  </option>

                  {filteredCustomers.map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.customerName}
                      {item.businessName ? ` — ${item.businessName}` : ""}
                      {item.phone ? ` (${item.phone})` : ""}
                    </option>
                  ))}
                </select>

                {customersLoading && (
                  <p className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 size={13} className="animate-spin" />
                    Loading customer records...
                  </p>
                )}
              </div>
            </div>

            {customer && (
              <div className="mx-3 mb-4 min-w-0 rounded-xl border border-blue-100 bg-blue-50/60 p-3 sm:mx-5 sm:mb-5 sm:p-4">
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="break-words font-bold text-slate-900">
                      {customer.customerName}
                    </p>
                    {customer.businessName && (
                      <p className="mt-1 text-sm text-slate-600">
                        {customer.businessName}
                      </p>
                    )}
                    {customer.phone && (
                      <p className="mt-1 text-xs text-slate-500">
                        {customer.phone}
                      </p>
                    )}
                  </div>

                  <div className="w-full min-w-0 rounded-xl border border-white bg-white px-4 py-3 sm:w-auto sm:min-w-[220px]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Customer Ledger Balance
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {formatCurrency(customer.currentBalance)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {customer.balanceStatus === "RECEIVABLE"
                        ? "Receivable"
                        : customer.balanceStatus === "ADVANCE"
                          ? "Advance / Payable"
                          : "Settled"}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Outstanding invoices */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex min-w-0 flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <FileText size={18} />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900">
                    Outstanding Invoices
                  </h2>
                  <p className="text-xs text-slate-500">
                    Oldest invoice is settled first automatically.
                  </p>
                </div>
              </div>

              {customerId && (
                <button
                  type="button"
                  onClick={() => void loadOutstanding(customerId)}
                  disabled={outstandingLoading}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 sm:w-auto"
                >
                  <RefreshCw
                    size={14}
                    className={outstandingLoading ? "animate-spin" : ""}
                  />
                  Refresh invoices
                </button>
              )}
            </div>

            {!customerId ? (
              <div className="px-4 py-12 text-center text-sm text-slate-400">
                Select a customer to view outstanding invoices.
              </div>
            ) : outstandingLoading ? (
              <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500">
                <Loader2 size={18} className="animate-spin text-blue-600" />
                Loading outstanding invoices...
              </div>
            ) : invoices.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <CheckCircle2 size={30} className="mx-auto text-emerald-500" />
                <p className="mt-3 font-semibold text-slate-800">
                  No outstanding invoices
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  This payment will be recorded as customer advance.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile invoice cards */}
                <div className="grid min-w-0 gap-3 p-3 sm:p-4 md:hidden">
                  {invoices.map((invoice, index) => (
                    <article
                      key={invoice._id}
                      className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-all text-sm font-bold text-blue-700">
                            {invoice.invoiceNumber}
                          </p>
                          {index === 0 && (
                            <span className="mt-1 inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                              FIFO FIRST
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-right text-xs text-slate-500">
                          {formatDate(invoice.invoiceDate)}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400">
                            Invoice Total
                          </p>
                          <p className="mt-1 break-words text-sm font-semibold text-slate-700">
                            {formatCurrency(invoice.grandTotal)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium text-slate-400">
                            Paid
                          </p>
                          <p className="mt-1 break-words text-sm font-semibold text-emerald-700">
                            {formatCurrency(invoice.amountPaid)}
                          </p>
                        </div>
                        <div className="col-span-2 min-w-0 rounded-lg bg-rose-50 px-3 py-2">
                          <p className="text-[11px] font-semibold text-rose-600">
                            Balance Due
                          </p>
                          <p className="mt-1 break-words text-base font-bold text-slate-900">
                            {formatCurrency(invoice.balanceDue)}
                          </p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Tablet and desktop invoice table */}
                <div className="hidden w-full overflow-x-auto md:block">
                  <table className="w-full min-w-[680px] text-left">
                    <thead className="bg-slate-50">
                      <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-5 py-3">Invoice</th>
                        <th className="px-5 py-3">Invoice Date</th>
                        <th className="px-5 py-3 text-right">Total</th>
                        <th className="px-5 py-3 text-right">Paid</th>
                        <th className="px-5 py-3 text-right">Balance Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invoices.map((invoice, index) => (
                        <tr key={invoice._id}>
                          <td className="px-5 py-4">
                            <p className="font-semibold text-blue-700">
                              {invoice.invoiceNumber}
                            </p>
                            {index === 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                FIFO FIRST
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 text-sm text-slate-600">
                            {formatDate(invoice.invoiceDate)}
                          </td>
                          <td className="px-5 py-4 text-right text-sm text-slate-700">
                            {formatCurrency(invoice.grandTotal)}
                          </td>
                          <td className="px-5 py-4 text-right text-sm text-emerald-700">
                            {formatCurrency(invoice.amountPaid)}
                          </td>
                          <td className="px-5 py-4 text-right font-bold text-slate-900">
                            {formatCurrency(invoice.balanceDue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex min-w-0 flex-col gap-2 border-t border-slate-100 bg-slate-50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <span className="text-sm text-slate-500">
                    {invoices.length} outstanding invoice(s)
                  </span>
                  <div className="text-left sm:text-right">
                    <p className="text-xs font-semibold text-slate-500">
                      Total Outstanding
                    </p>
                    <p className="break-words text-xl font-bold text-slate-900">
                      {formatCurrency(totalOutstanding)}
                    </p>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Payment details */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CreditCard size={18} />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900">Payment Details</h2>
                  <p className="text-xs text-slate-500">
                    Enter the amount and payment method received.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Payment Amount (₹) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="Enter received amount"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-lg font-bold text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                />
                <p className="mt-1 text-xs text-slate-400">
                  Payment can exceed outstanding balance; excess becomes
                  advance.
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Payment Date <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <CalendarDays
                    size={17}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(event) => setPaymentDate(event.target.value)}
                    className="h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-base outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Payment Mode <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={paymentMode}
                  onChange={(event) => setPaymentMode(event.target.value)}
                  className="h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 text-base outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:text-sm"
                >
                  {PAYMENT_MODES.map((mode) => (
                    <option key={mode.value} value={mode.value}>
                      {mode.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Transaction Reference / UTR
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={transactionReference}
                  onChange={(event) =>
                    setTransactionReference(event.target.value)
                  }
                  placeholder="UPI ID, UTR or cheque number"
                  className="h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 text-base outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional payment remarks..."
                  className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-base outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 sm:text-sm"
                />
                <p className="mt-1 text-right text-[11px] text-slate-400">
                  {notes.length}/2000
                </p>
              </div>
            </div>
          </section>

          {/* Allocation preview */}
          <section className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 sm:p-5">
            <h2 className="font-bold text-slate-900">
              Payment Allocation Preview
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              This is an estimate. Final allocation is calculated and verified
              by the server.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Payment Received
                </p>
                <p className="mt-2 text-xl font-bold text-slate-900">
                  {formatCurrency(paymentAmount)}
                </p>
              </div>

              <div className="rounded-xl border border-white bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Estimated Bill Allocation
                </p>
                <p className="mt-2 text-xl font-bold text-emerald-700">
                  {formatCurrency(estimatedAllocated)}
                </p>
              </div>

              <div className="rounded-xl border border-white bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">
                  Estimated Customer Advance
                </p>
                <p className="mt-2 text-xl font-bold text-amber-700">
                  {formatCurrency(estimatedAdvance)}
                </p>
              </div>
            </div>

            {paymentAmount > 0 && totalOutstanding > 0 && (
              <p className="mt-3 text-xs leading-5 text-blue-800">
                {paymentAmount < totalOutstanding
                  ? "The oldest outstanding invoice will receive the payment first. The next invoice will not receive an allocation until the oldest invoice is fully cleared."
                  : paymentAmount === totalOutstanding
                    ? "The entered amount is equal to the total outstanding balance."
                    : "All outstanding invoices will be cleared in FIFO order. The remaining amount will be recorded as customer advance."}
              </p>
            )}
          </section>

          {/* Actions */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={resetForm}
              disabled={submitting}
              className="h-12 w-full rounded-xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:w-auto"
            >
              Reset Form
            </button>

            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Recording Payment...
                </>
              ) : (
                <>
                  <Wallet size={17} />
                  Record Payment
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </div>

          {success && (
            <p className="text-sm font-semibold text-emerald-700">{success}</p>
          )}
        </form>

        <div className="flex min-w-0 items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-800 sm:p-4">
          <CircleAlert size={16} className="mt-0.5 shrink-0" />
          Payment submit करने पर receipt number generate होगा और customer ledger
          तथा invoice balances update होंगे। एक ही payment को दोबारा submit न
          करें।
        </div>
      </div>
    </main>
  );
}
