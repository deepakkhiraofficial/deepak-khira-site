"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  IndianRupee,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  UserRound,
  Wallet,
  X,
  AlertCircle,
  Ban,
} from "lucide-react";

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  phone?: string;
  customerType?: string;
};

type Invoice = {
  _id: string;
  invoiceNumber: string;
  invoiceDate: string;
  status: string;
  paymentStatus: string;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  customerId: string;
  customerSnapshot?: {
    customerName?: string;
  };
};

type Allocation = {
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
};

type Payment = {
  _id: string;
  paymentNumber: string;
  paymentDate: string;
  paymentMode: string;
  transactionReference?: string;
  amount: number;
  allocatedAmount: number;
  advanceAmount: number;
  allocations: Allocation[];
  status: string;
  notes?: string;
  customerId: string;
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

const PAGE_SIZE = 20;

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (value?: string) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const paymentModes = [
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
];

function statusStyle(status: string) {
  switch (status) {
    case "POSTED":
      return "bg-green-50 text-green-700";
    case "CANCELLED":
      return "bg-red-50 text-red-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

function SummaryCard({
  title,
  value,
  note,
  icon: Icon,
  iconClass,
}: {
  title: string;
  value: string;
  note: string;
  icon: React.ElementType;
  iconClass: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <h2 className="mt-3 break-words text-xl font-extrabold text-slate-900 sm:text-2xl">
            {value}
          </h2>
          <p className="mt-1 text-xs text-slate-400">{note}</p>
        </div>

        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

export default function CustomerPaymentsPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [transactionReference, setTransactionReference] = useState("");
  const [notes, setNotes] = useState("");
  const [allocations, setAllocations] = useState<Record<string, string>>({});

  const fetchData = useCallback(async (refresh = false) => {
    try {
      if (refresh) setRefreshing(true);
      else setLoading(true);

      setError("");

      const [customerResponse, invoiceResponse, paymentResponse] =
        await Promise.all([
          fetch("/api/admin/billing/customers?page=1&limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/admin/billing/invoices?page=1&limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/admin/billing/customer-payments?page=1&limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
        ]);

      const [customerResult, invoiceResult, paymentResult] = await Promise.all([
        customerResponse.json(),
        invoiceResponse.json(),
        paymentResponse.json(),
      ]);

      if (!customerResponse.ok || !customerResult.success) {
        throw new Error(customerResult.message || "Unable to fetch customers.");
      }

      if (!invoiceResponse.ok || !invoiceResult.success) {
        throw new Error(invoiceResult.message || "Unable to fetch invoices.");
      }

      if (!paymentResponse.ok || !paymentResult.success) {
        throw new Error(paymentResult.message || "Unable to fetch payments.");
      }

      setCustomers(customerResult.data?.customers || []);
      setInvoices(invoiceResult.data?.invoices || []);
      setPayments(paymentResult.data?.payments || []);
    } catch (err) {
      console.error("[CUSTOMER PAYMENTS]", err);
      setError(
        err instanceof Error ? err.message : "Unable to load payment data."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const selectedCustomer = customers.find(
    (customer) => customer._id === customerId
  );

  const customerInvoices = useMemo(() => {
    if (!customerId) return [];

    return invoices.filter(
      (invoice) =>
        invoice.customerId === customerId &&
        invoice.status === "ISSUED" &&
        Number(invoice.balanceDue) > 0
    );
  }, [invoices, customerId]);

  const allocatedAmount = useMemo(
    () =>
      Object.values(allocations).reduce(
        (sum, value) => sum + (Number(value) || 0),
        0
      ),
    [allocations]
  );

  const paymentAmount = Number(amount) || 0;
  const advanceAmount = Math.max(0, paymentAmount - allocatedAmount);

  const totalReceived = payments
    .filter((payment) => payment.status === "POSTED")
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

  const totalAllocated = payments
    .filter((payment) => payment.status === "POSTED")
    .reduce((sum, payment) => sum + Number(payment.allocatedAmount || 0), 0);

  const totalAdvance = payments
    .filter((payment) => payment.status === "POSTED")
    .reduce((sum, payment) => sum + Number(payment.advanceAmount || 0), 0);

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return payments;

    return payments.filter((payment) => {
      const customer = customers.find(
        (item) => item._id === payment.customerId
      );

      return (
        payment.paymentNumber?.toLowerCase().includes(query) ||
        payment.paymentMode?.toLowerCase().includes(query) ||
        customer?.customerName?.toLowerCase().includes(query) ||
        payment.transactionReference?.toLowerCase().includes(query)
      );
    });
  }, [payments, customers, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPayments.length / PAGE_SIZE)
  );

  const paginatedPayments = filteredPayments.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const updateAllocation = (invoice: Invoice, value: string) => {
    setAllocations((previous) => {
      const next = { ...previous };

      if (value === "") {
        delete next[invoice._id];
        return next;
      }

      next[invoice._id] = value;
      return next;
    });
  };

  const resetForm = () => {
    setCustomerId("");
    setAmount("");
    setPaymentDate(today());
    setPaymentMode("CASH");
    setTransactionReference("");
    setNotes("");
    setAllocations({});
    setError("");
    setSuccess("");
  };

  const openForm = () => {
    resetForm();
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    resetForm();
  };

  const submitPayment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!customerId) {
      setError("Please select a customer.");
      return;
    }

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    if (!paymentDate) {
      setError("Please select payment date.");
      return;
    }

    if (allocatedAmount > paymentAmount + 0.001) {
      setError("Allocated amount cannot exceed payment amount.");
      return;
    }

    const selectedAllocations = Object.entries(allocations)
      .filter(([, value]) => Number(value) > 0)
      .map(([invoiceId, value]) => ({
        invoiceId,
        amount: Number(value),
      }));

    for (const allocation of selectedAllocations) {
      const invoice = customerInvoices.find(
        (item) => item._id === allocation.invoiceId
      );

      if (!invoice) {
        setError("An allocated invoice is no longer available.");
        return;
      }

      if (
        !Number.isFinite(allocation.amount) ||
        allocation.amount <= 0 ||
        allocation.amount > Number(invoice.balanceDue) + 0.001
      ) {
        setError(`Invalid allocation for invoice ${invoice.invoiceNumber}.`);
        return;
      }
    }

    try {
      setSaving(true);

      const response = await fetch("/api/admin/billing/customer-payments", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          customerId,
          amount: paymentAmount,
          paymentDate,
          paymentMode,
          transactionReference: transactionReference.trim(),
          allocations: selectedAllocations,
          notes: notes.trim(),
        }),
      });

      const result: ApiResponse<{
        payment: Payment;
      }> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to record payment.");
      }

      setSuccess(
        `Payment ${result.data?.payment?.paymentNumber || ""} recorded successfully.`
      );

      setShowForm(false);
      resetForm();

      await fetchData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment could not be recorded."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancelPayment = async (payment: Payment) => {
    if (payment.status !== "POSTED") {
      setError("Only posted payments can be cancelled.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to cancel receipt ${payment.paymentNumber} for ${money(payment.amount)}? This will reverse its invoice allocation and customer ledger entry.`
    );

    if (!confirmed) return;

    const reason = window.prompt(
      "Enter cancellation reason (minimum 5 characters):"
    );

    if (reason === null) return;

    if (reason.trim().length < 5) {
      setError("Cancellation reason must be at least 5 characters.");
      return;
    }

    try {
      setCancellingId(payment._id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/billing/customer-payments/${payment._id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            action: "CANCEL",
            reason: reason.trim(),
          }),
        }
      );

      const result: ApiResponse<unknown> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to cancel payment.");
      }

      setSuccess(`Receipt ${payment.paymentNumber} cancelled successfully.`);

      await fetchData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment cancellation failed."
      );
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1600px] space-y-4 px-3 pb-8 pt-3 sm:space-y-6 sm:px-5 sm:pb-10 sm:pt-5 lg:px-6">
      {/* HEADER */}
      <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            GST Billing / Customer Payments
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Customer Payments
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Receive payments, allocate invoices and manage advance receipts.
          </p>
        </div>

        <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex sm:w-auto sm:flex-wrap">
          <Link
            href="/admin/distributor"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={16} />
            Dashboard
          </Link>

          <button
            type="button"
            onClick={() => fetchData(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openForm}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700"
          >
            <Plus size={17} />
            Receive Payment
          </button>
        </div>
      </div>

      {/* ALERTS */}
      {error && !showForm && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError("")} aria-label="Dismiss error">
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
          <div className="flex-1">{success}</div>
          <button onClick={() => setSuccess("")} aria-label="Dismiss message">
            <X size={17} />
          </button>
        </div>
      )}

      {/* SUMMARY */}
      <section className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <SummaryCard
          title="Total Received"
          value={money(totalReceived)}
          note="Posted customer payments"
          icon={IndianRupee}
          iconClass="bg-blue-50 text-blue-600"
        />

        <SummaryCard
          title="Allocated Amount"
          value={money(totalAllocated)}
          note="Adjusted against invoices"
          icon={Receipt}
          iconClass="bg-green-50 text-green-600"
        />

        <SummaryCard
          title="Advance Received"
          value={money(totalAdvance)}
          note="Unallocated payment amount"
          icon={Wallet}
          iconClass="bg-purple-50 text-purple-600"
        />

        <SummaryCard
          title="Total Receipts"
          value={String(
            payments.filter((payment) => payment.status === "POSTED").length
          )}
          note="Successfully posted receipts"
          icon={CreditCard}
          iconClass="bg-amber-50 text-amber-600"
        />
      </section>

      {/* PAYMENT HISTORY */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-w-0 flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5">
          <div>
            <h2 className="font-bold text-slate-900">Payment History</h2>
            <p className="mt-1 text-xs text-slate-500">
              View customer receipts and invoice allocations.
            </p>
          </div>

          <div className="relative w-full min-w-0 sm:max-w-xs">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search receipt, customer..."
              className="min-h-11 w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-base outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-16 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : paginatedPayments.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Banknote size={27} />
            </div>

            <h3 className="mt-4 font-bold text-slate-800">No payments found</h3>

            <p className="mt-1 text-sm text-slate-500">
              {search
                ? "Try another search term."
                : "Start by recording your first customer payment."}
            </p>

            {!search && (
              <button
                onClick={openForm}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus size={16} />
                Receive Payment
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile payment cards */}
            <div className="grid grid-cols-1 gap-3 p-3 md:hidden">
              {paginatedPayments.map((payment) => {
                const customer = customers.find(
                  (item) => item._id === payment.customerId
                );

                return (
                  <article
                    key={payment._id}
                    className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-all text-sm font-bold text-slate-900">
                          {payment.paymentNumber}
                        </p>
                        {payment.transactionReference && (
                          <p className="mt-1 break-all text-xs text-slate-500">
                            Ref: {payment.transactionReference}
                          </p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyle(payment.status)}`}
                      >
                        {payment.status}
                      </span>
                    </div>

                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-slate-500">Customer</span>
                        <span className="min-w-0 text-right font-semibold text-slate-800">
                          {customer?.customerName || "Customer"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Mobile</span>
                        <span className="text-right text-slate-700">
                          {customer?.phone || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Date / Mode</span>
                        <span className="text-right text-slate-700">
                          {formatDate(payment.paymentDate)} ·{" "}
                          {payment.paymentMode?.replaceAll("_", " ")}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
                        <div>
                          <p className="text-[11px] text-slate-500">Amount</p>
                          <p className="break-words font-bold text-slate-900">
                            {money(payment.amount)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">
                            Allocated
                          </p>
                          <p className="break-words font-semibold text-green-700">
                            {money(payment.allocatedAmount)}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-[11px] text-slate-500">Advance</p>
                          <p className="break-words font-semibold text-purple-700">
                            {money(payment.advanceAmount)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-3">
                      {payment.status === "POSTED" ? (
                        <button
                          type="button"
                          onClick={() => handleCancelPayment(payment)}
                          disabled={cancellingId !== null}
                          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Ban size={14} />
                          {cancellingId === payment._id
                            ? "Cancelling..."
                            : "Cancel Receipt"}
                        </button>
                      ) : (
                        <p className="text-center text-xs text-slate-400">
                          No action available
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Tablet and desktop payment table */}
            <div className="hidden w-full overflow-x-auto md:block">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Receipt Details</th>
                    <th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Payment Date</th>
                    <th className="px-5 py-4">Mode</th>
                    <th className="px-5 py-4 text-right">Amount</th>
                    <th className="px-5 py-4 text-right">Allocated</th>
                    <th className="px-5 py-4 text-right">Advance</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedPayments.map((payment) => {
                    const customer = customers.find(
                      (item) => item._id === payment.customerId
                    );

                    return (
                      <tr
                        key={payment._id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-800">
                            {payment.paymentNumber}
                          </p>
                          {payment.transactionReference && (
                            <p className="mt-1 text-xs text-slate-400">
                              Ref: {payment.transactionReference}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-800">
                            {customer?.customerName || "Customer"}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {customer?.phone || "—"}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-slate-600">
                          {formatDate(payment.paymentDate)}
                        </td>

                        <td className="px-5 py-4">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                            {payment.paymentMode?.replaceAll("_", " ")}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right font-bold text-slate-900">
                          {money(payment.amount)}
                        </td>

                        <td className="px-5 py-4 text-right font-medium text-green-700">
                          {money(payment.allocatedAmount)}
                        </td>

                        <td className="px-5 py-4 text-right font-medium text-purple-700">
                          {money(payment.advanceAmount)}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusStyle(payment.status)}`}
                          >
                            {payment.status}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4 text-center">
                          {payment.status === "POSTED" ? (
                            <button
                              type="button"
                              onClick={() => handleCancelPayment(payment)}
                              disabled={cancellingId !== null}
                              className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Ban size={14} />
                              {cancellingId === payment._id
                                ? "Cancelling..."
                                : "Cancel"}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              No action
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-xs text-slate-500">
                Showing{" "}
                {Math.min((page - 1) * PAGE_SIZE + 1, filteredPayments.length)}{" "}
                to {Math.min(page * PAGE_SIZE, filteredPayments.length)} of{" "}
                {filteredPayments.length} receipts
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={page <= 1}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft size={17} />
                </button>

                <span className="px-2 text-sm font-semibold text-slate-700">
                  {page} / {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setPage((value) => Math.min(totalPages, value + 1))
                  }
                  disabled={page >= totalPages}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* RECEIVE PAYMENT MODAL */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-2 backdrop-blur-sm sm:items-center sm:p-6">
          <div className="my-2 w-full max-w-4xl min-w-0 overflow-hidden rounded-2xl bg-white shadow-2xl sm:my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Receive Customer Payment
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Record payment and allocate it to outstanding invoices.
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                aria-label="Close payment form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={submitPayment}>
              <div className="max-h-[calc(100dvh-170px)] space-y-5 overflow-y-auto p-3 sm:max-h-[72vh] sm:space-y-6 sm:p-6">
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    {error}
                  </div>
                )}

                {/* PAYMENT DETAILS */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Wallet size={18} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900">
                        Payment Details
                      </h3>
                      <p className="text-xs text-slate-500">
                        Enter customer and received amount.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Select Customer <span className="text-red-500">*</span>
                      </label>

                      <select
                        required
                        value={customerId}
                        onChange={(event) => {
                          setCustomerId(event.target.value);
                          setAllocations({});
                        }}
                        className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
                      >
                        <option value="">Choose customer</option>
                        {customers.map((customer) => (
                          <option key={customer._id} value={customer._id}>
                            {customer.customerName}
                            {customer.phone ? ` — ${customer.phone}` : ""}
                          </option>
                        ))}
                      </select>

                      {customers.length === 0 && (
                        <p className="mt-2 text-xs text-amber-600">
                          No customers found. Add a customer first.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Received Amount (₹) *
                      </label>
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                        placeholder="Enter amount"
                        className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Payment Date *
                      </label>
                      <div className="relative">
                        <CalendarDays
                          size={17}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          required
                          type="date"
                          value={paymentDate}
                          onChange={(event) =>
                            setPaymentDate(event.target.value)
                          }
                          className="min-h-11 w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3 text-base outline-none focus:border-blue-500 sm:text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Payment Mode *
                      </label>
                      <select
                        required
                        value={paymentMode}
                        onChange={(event) => setPaymentMode(event.target.value)}
                        className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 sm:text-sm"
                      >
                        {paymentModes.map((mode) => (
                          <option key={mode.value} value={mode.value}>
                            {mode.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Transaction / Reference Number
                      </label>
                      <input
                        value={transactionReference}
                        onChange={(event) =>
                          setTransactionReference(event.target.value)
                        }
                        placeholder="UPI / UTR / Cheque number"
                        maxLength={100}
                        className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </section>

                {/* INVOICE ALLOCATION */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900">
                        Invoice Allocation
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Allocate payment to one or more issued invoices.
                      </p>
                    </div>

                    <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                      Optional
                    </span>
                  </div>

                  {!customerId ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-7 text-center">
                      <UserRound size={25} className="mx-auto text-slate-400" />
                      <p className="mt-2 text-sm font-semibold text-slate-700">
                        Select a customer first
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Outstanding invoices will appear here.
                      </p>
                    </div>
                  ) : customerInvoices.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-7 text-center">
                      <Receipt size={25} className="mx-auto text-slate-400" />
                      <p className="mt-2 text-sm font-semibold text-slate-700">
                        No outstanding invoices
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        You can still record this as an advance payment.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Mobile invoice allocation cards */}
                      <div className="grid gap-3 sm:hidden">
                        {customerInvoices.map((invoice) => (
                          <article
                            key={invoice._id}
                            className="min-w-0 rounded-xl border border-slate-200 p-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="break-all text-sm font-bold text-slate-800">
                                  {invoice.invoiceNumber}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {formatDate(invoice.invoiceDate)}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-[11px] text-slate-500">
                                  Balance Due
                                </p>
                                <p className="text-sm font-bold text-red-600">
                                  {money(invoice.balanceDue)}
                                </p>
                              </div>
                            </div>
                            <div className="mt-3 flex items-end justify-between gap-3 border-t border-slate-100 pt-3">
                              <div className="min-w-0">
                                <p className="text-[11px] text-slate-500">
                                  Invoice Total
                                </p>
                                <p className="text-sm font-semibold text-slate-700">
                                  {money(invoice.grandTotal)}
                                </p>
                              </div>
                              <label className="w-32 shrink-0">
                                <span className="mb-1 block text-[11px] font-medium text-slate-500">
                                  Allocate (₹)
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  max={Number(invoice.balanceDue)}
                                  step="0.01"
                                  value={allocations[invoice._id] ?? ""}
                                  onChange={(event) =>
                                    updateAllocation(
                                      invoice,
                                      event.target.value
                                    )
                                  }
                                  placeholder="0.00"
                                  className="min-h-10 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-right text-base outline-none focus:border-blue-500"
                                />
                              </label>
                            </div>
                          </article>
                        ))}
                      </div>

                      {/* Tablet and desktop invoice allocation table */}
                      <div className="hidden max-w-full overflow-x-auto rounded-xl border border-slate-200 sm:block">
                        <table className="w-full min-w-[650px] text-left text-sm">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Invoice</th>
                              <th className="px-4 py-3">Date</th>
                              <th className="px-4 py-3 text-right">
                                Invoice Total
                              </th>
                              <th className="px-4 py-3 text-right">
                                Balance Due
                              </th>
                              <th className="px-4 py-3">Allocate (₹)</th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {customerInvoices.map((invoice) => (
                              <tr key={invoice._id}>
                                <td className="px-4 py-3 font-semibold text-slate-800">
                                  {invoice.invoiceNumber}
                                </td>

                                <td className="px-4 py-3 text-slate-500">
                                  {formatDate(invoice.invoiceDate)}
                                </td>

                                <td className="px-4 py-3 text-right text-slate-600">
                                  {money(invoice.grandTotal)}
                                </td>

                                <td className="px-4 py-3 text-right font-semibold text-red-600">
                                  {money(invoice.balanceDue)}
                                </td>

                                <td className="px-4 py-3">
                                  <input
                                    type="number"
                                    min="0"
                                    max={Number(invoice.balanceDue)}
                                    step="0.01"
                                    value={allocations[invoice._id] ?? ""}
                                    onChange={(event) =>
                                      updateAllocation(
                                        invoice,
                                        event.target.value
                                      )
                                    }
                                    placeholder="0.00"
                                    className="min-h-10 w-28 rounded-lg border border-slate-200 px-2.5 py-2 text-right text-base outline-none focus:border-blue-500 sm:text-sm"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>

                {/* SUMMARY */}
                <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5">
                  <h3 className="font-bold text-slate-900">Payment Summary</h3>

                  <div className="mt-4 space-y-3">
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="text-slate-600">Received Amount</span>
                      <span className="font-bold text-slate-900">
                        {money(paymentAmount)}
                      </span>
                    </div>

                    <div className="flex justify-between gap-3 text-sm">
                      <span className="text-slate-600">
                        Total Invoice Allocation
                      </span>
                      <span className="font-semibold text-green-700">
                        {money(allocatedAmount)}
                      </span>
                    </div>

                    <div className="border-t border-blue-100 pt-3">
                      <div className="flex justify-between gap-3">
                        <span className="font-semibold text-slate-700">
                          Advance Amount
                        </span>
                        <span className="text-lg font-extrabold text-purple-700">
                          {money(advanceAmount)}
                        </span>
                      </div>
                    </div>

                    {allocatedAmount > paymentAmount + 0.001 && (
                      <p className="text-xs font-semibold text-red-600">
                        Allocation exceeds received amount. Please correct it.
                      </p>
                    )}
                  </div>
                </section>

                {/* NOTES */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Notes
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    maxLength={1000}
                    placeholder="Add payment notes (optional)"
                    className="min-h-24 w-full resize-y rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:border-blue-500 sm:text-sm"
                  />
                </div>
              </div>

              {/* FOOTER */}
              <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                <p className="text-xs text-slate-500">
                  {selectedCustomer
                    ? `Customer: ${selectedCustomer.customerName}`
                    : "Select a customer to continue."}
                </p>

                <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-row">
                  <button
                    type="button"
                    onClick={closeForm}
                    disabled={saving}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 sm:w-auto"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={
                      saving ||
                      !customerId ||
                      paymentAmount <= 0 ||
                      allocatedAmount > paymentAmount + 0.001
                    }
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    {saving ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        Recording...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={17} />
                        Record Payment
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
