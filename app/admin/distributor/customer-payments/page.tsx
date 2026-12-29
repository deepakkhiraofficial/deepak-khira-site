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
  Download,
  Filter,
  RotateCcw,
  SlidersHorizontal,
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
  allocations?: Allocation[];
  status: string;
  notes?: string;
  customerId: string;
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

const money = (value: number | string | null | undefined) => {
  const numericValue = Number(value);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(numericValue) ? numericValue : 0);
};

const inputClassName =
  "min-h-11 w-full rounded-xl border border-slate-300 !bg-white px-3 py-2.5 text-base font-medium !text-slate-900 caret-slate-900 shadow-sm outline-none transition placeholder:!text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:!bg-slate-100 disabled:!text-slate-500 [color-scheme:light] [&_option]:bg-white [&_option]:text-slate-900 sm:text-sm";

const compactInputClassName =
  "min-h-10 w-full rounded-lg border border-slate-300 !bg-white px-2.5 py-2 text-base font-medium !text-slate-900 caret-slate-900 outline-none transition placeholder:!text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 [color-scheme:light] sm:text-sm";

const csvCell = (value: unknown) => {
  let text = String(value ?? "");
  // Prevent spreadsheet formula execution when a CSV is opened in Excel/Sheets.
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

const dateInputKey = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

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
  switch (String(status || "").toUpperCase()) {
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
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [modeFilter, setModeFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("NEWEST");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [customerSearch, setCustomerSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [paymentToCancel, setPaymentToCancel] = useState<Payment | null>(null);
  const [cancellationReason, setCancellationReason] = useState("");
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
        customerResponse.json() as Promise<
          ApiResponse<{ customers?: Customer[] }>
        >,
        invoiceResponse.json() as Promise<
          ApiResponse<{ invoices?: Invoice[] }>
        >,
        paymentResponse.json() as Promise<
          ApiResponse<{ payments?: Payment[] }>
        >,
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
    .filter((payment) => String(payment.status).toUpperCase() === "POSTED")
    .reduce((sum, payment) => {
      const value = Number(payment.amount);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);

  const totalAllocated = payments
    .filter((payment) => String(payment.status).toUpperCase() === "POSTED")
    .reduce((sum, payment) => {
      const value = Number(payment.allocatedAmount);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);

  const totalAdvance = payments
    .filter((payment) => String(payment.status).toUpperCase() === "POSTED")
    .reduce((sum, payment) => {
      const value = Number(payment.advanceAmount);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);

  const customerById = useMemo(
    () =>
      new Map<string, Customer>(
        customers.map((customer) => [customer._id, customer])
      ),
    [customers]
  );

  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return customers;

    return customers.filter(
      (customer) =>
        customer._id === customerId ||
        [customer.customerName, customer.businessName, customer.phone]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [customers, customerSearch, customerId]);

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = payments.filter((payment) => {
      const customer = customerById.get(payment.customerId);
      const matchesSearch =
        !query ||
        [
          payment.paymentNumber,
          payment.paymentMode,
          payment.transactionReference,
          payment.status,
          payment.notes,
          customer?.customerName,
          customer?.businessName,
          customer?.phone,
          ...(payment.allocations || []).map(
            (allocation) => allocation.invoiceNumber
          ),
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));

      const status = String(payment.status || "").toUpperCase();
      const mode = String(payment.paymentMode || "").toUpperCase();
      const paymentDay = dateInputKey(payment.paymentDate);

      return (
        matchesSearch &&
        (statusFilter === "ALL" || status === statusFilter) &&
        (modeFilter === "ALL" || mode === modeFilter) &&
        (!dateFrom || (paymentDay && paymentDay >= dateFrom)) &&
        (!dateTo || (paymentDay && paymentDay <= dateTo))
      );
    });

    return result.sort((a, b) => {
      const dateA = new Date(a.paymentDate).getTime();
      const dateB = new Date(b.paymentDate).getTime();
      const safeDateA = Number.isFinite(dateA) ? dateA : 0;
      const safeDateB = Number.isFinite(dateB) ? dateB : 0;
      if (sortBy === "OLDEST") return safeDateA - safeDateB;
      if (sortBy === "AMOUNT_HIGH")
        return Number(b.amount || 0) - Number(a.amount || 0);
      if (sortBy === "AMOUNT_LOW")
        return Number(a.amount || 0) - Number(b.amount || 0);
      return safeDateB - safeDateA;
    });
  }, [
    payments,
    customerById,
    search,
    statusFilter,
    modeFilter,
    dateFrom,
    dateTo,
    sortBy,
  ]);

  const activeFilterCount =
    Number(statusFilter !== "ALL") +
    Number(modeFilter !== "ALL") +
    Number(Boolean(dateFrom)) +
    Number(Boolean(dateTo)) +
    Number(sortBy !== "NEWEST");

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize));

  const paginatedPayments = filteredPayments.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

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
    setCustomerSearch("");
    setError("");
  };

  const openForm = () => {
    resetForm();
    setSuccess("");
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

    if (!Number.isFinite(allocatedAmount) || allocatedAmount < 0) {
      setError("Enter valid invoice allocation amounts.");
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

      const receiptNumber = result.data?.payment?.paymentNumber;
      setShowForm(false);
      resetForm();
      setSuccess(
        `Payment ${receiptNumber ? `${receiptNumber} ` : ""}recorded successfully.`
      );

      await fetchData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment could not be recorded."
      );
    } finally {
      setSaving(false);
    }
  };

  const openCancelDialog = (payment: Payment) => {
    if (payment.status !== "POSTED") {
      setError("Only posted payments can be cancelled.");
      return;
    }
    setError("");
    setSuccess("");
    setCancellationReason("");
    setPaymentToCancel(payment);
  };

  const closeCancelDialog = () => {
    if (cancellingId) return;
    setPaymentToCancel(null);
    setCancellationReason("");
  };

  const handleCancelPayment = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!paymentToCancel) return;

    const reason = cancellationReason.trim();
    if (reason.length < 5) {
      setError("Cancellation reason must contain at least 5 characters.");
      return;
    }

    try {
      setCancellingId(paymentToCancel._id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/billing/customer-payments/${paymentToCancel._id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ action: "CANCEL", reason }),
        }
      );

      const result: ApiResponse<unknown> = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to cancel payment.");
      }

      const receiptNumber = paymentToCancel.paymentNumber;
      setPaymentToCancel(null);
      setCancellationReason("");
      setSuccess(`Receipt ${receiptNumber} cancelled successfully.`);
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
      {error && !showForm && !paymentToCancel && (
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
            payments.filter(
              (payment) => String(payment.status).toUpperCase() === "POSTED"
            ).length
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
              className={`${inputClassName} pl-10`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-5">
          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Status
            </span>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className={inputClassName}
            >
              <option value="ALL">All statuses</option>
              <option value="POSTED">Posted</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Payment Mode
            </span>
            <select
              value={modeFilter}
              onChange={(event) => {
                setModeFilter(event.target.value);
                setPage(1);
              }}
              className={inputClassName}
            >
              <option value="ALL">All modes</option>
              {paymentModes.map((mode) => (
                <option key={mode.value} value={mode.value}>
                  {mode.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              From Date
            </span>
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(event) => {
                setDateFrom(event.target.value);
                setPage(1);
              }}
              className={inputClassName}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              To Date
            </span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(event) => {
                setDateTo(event.target.value);
                setPage(1);
              }}
              className={inputClassName}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Sort By
            </span>
            <select
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value);
                setPage(1);
              }}
              className={inputClassName}
            >
              <option value="NEWEST">Newest first</option>
              <option value="OLDEST">Oldest first</option>
              <option value="AMOUNT_HIGH">Amount: high to low</option>
              <option value="AMOUNT_LOW">Amount: low to high</option>
            </select>
          </label>
          <div className="flex flex-col justify-end gap-2 sm:col-span-2 xl:col-span-5 xl:flex-row xl:items-center xl:justify-between">
            <p className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <Filter size={14} />
              {filteredPayments.length} matching receipts · {activeFilterCount}{" "}
              active filters
            </p>
            <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 xl:flex">
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                  setModeFilter("ALL");
                  setDateFrom("");
                  setDateTo("");
                  setSortBy("NEWEST");
                  setPage(1);
                }}
                disabled={!search && activeFilterCount === 0}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw size={15} /> Reset filters
              </button>
              <button
                type="button"
                onClick={() => {
                  const headers = [
                    "Receipt Number",
                    "Customer",
                    "Phone",
                    "Date",
                    "Mode",
                    "Reference",
                    "Amount",
                    "Allocated",
                    "Advance",
                    "Status",
                    "Notes",
                    "Invoices",
                  ];
                  const rows = filteredPayments.map((payment) => {
                    const customer = customerById.get(payment.customerId);
                    return [
                      payment.paymentNumber,
                      customer?.customerName,
                      customer?.phone,
                      formatDate(payment.paymentDate),
                      payment.paymentMode,
                      payment.transactionReference,
                      payment.amount,
                      payment.allocatedAmount,
                      payment.advanceAmount,
                      payment.status,
                      payment.notes,
                      (payment.allocations || [])
                        .map((item) => item.invoiceNumber)
                        .join(" | "),
                    ];
                  });
                  const csv = [headers, ...rows]
                    .map((row) => row.map(csvCell).join(","))
                    .join("\r\n");
                  const blob = new Blob(["\uFEFF", csv], {
                    type: "text/csv;charset=utf-8;",
                  });
                  const url = URL.createObjectURL(blob);
                  const anchor = document.createElement("a");
                  anchor.href = url;
                  anchor.download = `customer-payments-${today()}.csv`;
                  document.body.appendChild(anchor);
                  anchor.click();
                  anchor.remove();
                  URL.revokeObjectURL(url);
                }}
                disabled={filteredPayments.length === 0}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={15} /> Export CSV
              </button>
            </div>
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
              {search || activeFilterCount > 0
                ? "Try changing your search or filters."
                : "Start by recording your first customer payment."}
            </p>

            {!search && activeFilterCount === 0 && (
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

                    {(Boolean(payment.notes) ||
                      Boolean(payment.allocations?.length)) && (
                      <details className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <summary className="cursor-pointer text-xs font-semibold text-blue-700">
                          Receipt details & allocations
                        </summary>
                        {payment.notes && (
                          <p className="mt-2 whitespace-pre-wrap break-words text-xs text-slate-700">
                            {payment.notes}
                          </p>
                        )}
                        {payment.allocations &&
                          payment.allocations.length > 0 && (
                            <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                              {payment.allocations.map((allocation, index) => (
                                <div
                                  key={`${allocation.invoiceId}-${index}`}
                                  className="flex justify-between gap-3 text-xs"
                                >
                                  <span className="break-all text-slate-600">
                                    {allocation.invoiceNumber}
                                  </span>
                                  <span className="shrink-0 font-semibold text-slate-900">
                                    {money(allocation.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                      </details>
                    )}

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
                      {String(payment.status).toUpperCase() === "POSTED" ? (
                        <button
                          type="button"
                          onClick={() => openCancelDialog(payment)}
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
                    const customer = customerById.get(payment.customerId);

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
                            <p className="mt-1 break-all text-xs text-slate-500">
                              Ref: {payment.transactionReference}
                            </p>
                          )}
                          {(Boolean(payment.notes) ||
                            Boolean(payment.allocations?.length)) && (
                            <details className="mt-2 max-w-xs rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                              <summary className="cursor-pointer text-xs font-semibold text-blue-700">
                                View details
                              </summary>
                              {payment.notes && (
                                <p className="mt-2 whitespace-pre-wrap break-words text-xs text-slate-700">
                                  {payment.notes}
                                </p>
                              )}
                              {payment.allocations &&
                                payment.allocations.length > 0 && (
                                  <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                                    {payment.allocations.map(
                                      (allocation, index) => (
                                        <div
                                          key={`${allocation.invoiceId}-${index}`}
                                          className="flex justify-between gap-3 text-xs"
                                        >
                                          <span className="break-all text-slate-600">
                                            {allocation.invoiceNumber}
                                          </span>
                                          <span className="shrink-0 font-semibold text-slate-900">
                                            {money(allocation.amount)}
                                          </span>
                                        </div>
                                      )
                                    )}
                                  </div>
                                )}
                            </details>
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
                          {String(payment.status).toUpperCase() === "POSTED" ? (
                            <button
                              type="button"
                              onClick={() => openCancelDialog(payment)}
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
                {Math.min((page - 1) * pageSize + 1, filteredPayments.length)}{" "}
                to {Math.min(page * pageSize, filteredPayments.length)} of{" "}
                {filteredPayments.length} receipts
              </p>

              <div className="flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  Rows
                  <select
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(1);
                    }}
                    className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm font-semibold text-slate-900"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </label>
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

                      <div className="relative mb-2">
                        <Search
                          size={16}
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="search"
                          value={customerSearch}
                          onChange={(event) =>
                            setCustomerSearch(event.target.value)
                          }
                          placeholder="Search customer by name, shop or phone"
                          className={`${inputClassName} pl-9`}
                          aria-label="Search customers"
                        />
                      </div>
                      <select
                        required
                        value={customerId}
                        onChange={(event) => {
                          setCustomerId(event.target.value);
                          setAllocations({});
                        }}
                        className={inputClassName}
                      >
                        <option value="">Choose customer</option>
                        {filteredCustomers.map((customer) => (
                          <option key={customer._id} value={customer._id}>
                            {customer.customerName}
                            {customer.businessName
                              ? ` · ${customer.businessName}`
                              : ""}
                            {customer.phone ? ` — ${customer.phone}` : ""}
                          </option>
                        ))}
                      </select>

                      {customers.length === 0 ? (
                        <p className="mt-2 text-xs font-medium text-amber-700">
                          No customers found. Add a customer first.
                        </p>
                      ) : filteredCustomers.length === 0 ? (
                        <p className="mt-2 text-xs font-medium text-slate-600">
                          No matching customers. Try another name or phone
                          number.
                        </p>
                      ) : null}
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
                        className={inputClassName}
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
                          className={`${inputClassName} pl-10`}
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
                        className={inputClassName}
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
                        className={inputClassName}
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
                      <p className="mt-1 text-xs font-semibold text-slate-700">
                        Allocated {money(allocatedAmount)} of{" "}
                        {money(paymentAmount)}
                        {paymentAmount > 0
                          ? ` · ${Math.max(0, Math.min(100, (allocatedAmount / paymentAmount) * 100)).toFixed(0)}%`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={
                          customerInvoices.length === 0 ||
                          paymentAmount <= allocatedAmount
                        }
                        onClick={() => {
                          let remaining = Math.max(
                            0,
                            paymentAmount - allocatedAmount
                          );
                          const next = { ...allocations };
                          const oldestFirst = [...customerInvoices].sort(
                            (a, b) =>
                              new Date(a.invoiceDate).getTime() -
                              new Date(b.invoiceDate).getTime()
                          );
                          for (const invoice of oldestFirst) {
                            if (remaining <= 0.001) break;
                            const current = Math.max(
                              0,
                              Number(next[invoice._id]) || 0
                            );
                            const capacity = Math.max(
                              0,
                              Number(invoice.balanceDue) - current
                            );
                            const add = Math.min(remaining, capacity);
                            if (add > 0) {
                              next[invoice._id] = (current + add).toFixed(2);
                              remaining -= add;
                            }
                          }
                          setAllocations(next);
                        }}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <SlidersHorizontal size={14} /> Auto allocate oldest
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllocations({})}
                        disabled={allocatedAmount <= 0}
                        className="inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Clear
                      </button>
                    </div>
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
                                  className={`${compactInputClassName} text-right`}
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
                                    className={`${compactInputClassName} w-28 text-right`}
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
                    className={`${inputClassName} min-h-24 resize-y`}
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

      {paymentToCancel && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCancelDialog();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-payment-title"
            className="w-full max-w-lg rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <Ban size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="cancel-payment-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Cancel receipt?
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Receipt{" "}
                  <span className="font-semibold text-slate-900">
                    {paymentToCancel.paymentNumber}
                  </span>{" "}
                  for{" "}
                  <span className="font-semibold text-slate-900">
                    {money(paymentToCancel.amount)}
                  </span>{" "}
                  will be reversed. Its invoice allocations and customer ledger
                  entry will also be reversed by the existing API.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCancelDialog}
                disabled={Boolean(cancellingId)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                aria-label="Close cancellation dialog"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCancelPayment} className="mt-5 space-y-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-slate-800">
                  Cancellation reason <span className="text-red-600">*</span>
                </span>
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={3}
                  value={cancellationReason}
                  onChange={(event) =>
                    setCancellationReason(event.target.value)
                  }
                  placeholder="Enter a clear reason (minimum 5 characters)"
                  className={`${inputClassName} min-h-24 resize-y`}
                />
                <span className="mt-1 block text-right text-xs text-slate-500">
                  {cancellationReason.trim().length}/500 characters
                </span>
              </label>
              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {error}
                </p>
              )}
              <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={closeCancelDialog}
                  disabled={Boolean(cancellingId)}
                  className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Keep receipt
                </button>
                <button
                  type="submit"
                  disabled={
                    Boolean(cancellingId) ||
                    cancellationReason.trim().length < 5
                  }
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cancellingId ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />{" "}
                      Cancelling...
                    </>
                  ) : (
                    <>
                      <Ban size={16} /> Confirm cancellation
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
