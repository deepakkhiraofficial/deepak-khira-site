"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  IndianRupee,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserRound,
  Wallet,
  X,
  Ban,
  Zap,
  type LucideIcon,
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
  customerSnapshot?: { customerName?: string };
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

type SortOption = "NEWEST" | "OLDEST" | "AMOUNT_HIGH" | "AMOUNT_LOW";
type StatusFilter = "ALL" | "POSTED" | "CANCELLED";

const DEFAULT_PAGE_SIZE = 20;
const EPSILON = 0.001;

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

const dateInputValue = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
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

const inputClass =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:bg-slate-100";

const buttonSecondary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:opacity-50";

function statusStyle(status: string) {
  switch (status) {
    case "POSTED":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "CANCELLED":
      return "border border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border border-slate-200 bg-slate-100 text-slate-600";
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
  icon: LucideIcon;
  iconClass: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 sm:text-sm">
            {title}
          </p>
          <p className="mt-2 break-words text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
            {value}
          </p>
          <p className="mt-1 text-[11px] leading-4 text-slate-400 sm:text-xs">
            {note}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11 ${iconClass}`}
        >
          <Icon size={20} />
        </div>
      </div>
    </div>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="px-5 py-12 text-center sm:py-16">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Banknote size={26} />
      </div>
      <h3 className="mt-4 text-base font-bold text-slate-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-500">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`)
        .join(",")
    )
    .join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function CustomerPaymentsPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Payment history filters and pagination.
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [modeFilter, setModeFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("NEWEST");
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(
    null
  );

  // Receive payment form.
  const [showForm, setShowForm] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(today());
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [transactionReference, setTransactionReference] = useState("");
  const [notes, setNotes] = useState("");
  const [allocations, setAllocations] = useState<Record<string, string>>({});

  // Cancellation is handled in an in-page dialog instead of window.prompt().
  const [paymentToCancel, setPaymentToCancel] = useState<Payment | null>(null);
  const [cancellationReason, setCancellationReason] = useState("");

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
    void fetchData();
  }, [fetchData]);

  const customerById = useMemo(
    () => new Map(customers.map((customer) => [customer._id, customer])),
    [customers]
  );

  const selectedCustomer = customerById.get(customerId);

  const customerInvoices = useMemo(() => {
    if (!customerId) return [];
    return invoices
      .filter(
        (invoice) =>
          invoice.customerId === customerId &&
          invoice.status === "ISSUED" &&
          Number(invoice.balanceDue) > 0
      )
      .sort(
        (a, b) =>
          new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime()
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
  const remainingAmount = Math.max(0, paymentAmount - allocatedAmount);
  const advanceAmount = remainingAmount;

  const postedPayments = useMemo(
    () => payments.filter((payment) => payment.status === "POSTED"),
    [payments]
  );
  const totalReceived = postedPayments.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0
  );
  const totalAllocated = postedPayments.reduce(
    (sum, payment) => sum + Number(payment.allocatedAmount || 0),
    0
  );
  const totalAdvance = postedPayments.reduce(
    (sum, payment) => sum + Number(payment.advanceAmount || 0),
    0
  );

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = payments.filter((payment) => {
      const customer = customerById.get(payment.customerId);
      const paymentDay = dateInputValue(payment.paymentDate);
      const matchesSearch =
        !query ||
        payment.paymentNumber?.toLowerCase().includes(query) ||
        payment.paymentMode
          ?.toLowerCase()
          .replaceAll("_", " ")
          .includes(query) ||
        customer?.customerName?.toLowerCase().includes(query) ||
        customer?.businessName?.toLowerCase().includes(query) ||
        customer?.phone?.toLowerCase().includes(query) ||
        payment.transactionReference?.toLowerCase().includes(query) ||
        payment.notes?.toLowerCase().includes(query) ||
        payment.allocations?.some((allocation) =>
          allocation.invoiceNumber?.toLowerCase().includes(query)
        );
      const matchesStatus =
        statusFilter === "ALL" || payment.status === statusFilter;
      const matchesMode =
        modeFilter === "ALL" || payment.paymentMode === modeFilter;
      const matchesFrom =
        !dateFrom || (paymentDay !== "" && paymentDay >= dateFrom);
      const matchesTo = !dateTo || (paymentDay !== "" && paymentDay <= dateTo);
      return (
        matchesSearch &&
        matchesStatus &&
        matchesMode &&
        matchesFrom &&
        matchesTo
      );
    });

    return result.sort((a, b) => {
      if (sortBy === "AMOUNT_HIGH") return Number(b.amount) - Number(a.amount);
      if (sortBy === "AMOUNT_LOW") return Number(a.amount) - Number(b.amount);
      const difference =
        new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime();
      return sortBy === "OLDEST" ? difference : -difference;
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

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedPayments = filteredPayments.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );
  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== "ALL" ||
    modeFilter !== "ALL" ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter((customer) =>
      [customer.customerName, customer.businessName, customer.phone]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query))
    );
  }, [customers, customerSearch]);

  const resetForm = () => {
    setCustomerId("");
    setCustomerSearch("");
    setAmount("");
    setPaymentDate(today());
    setPaymentMode("CASH");
    setTransactionReference("");
    setNotes("");
    setAllocations({});
  };

  const openForm = () => {
    setError("");
    setSuccess("");
    resetForm();
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    resetForm();
    setError("");
  };

  const updateAllocation = (invoice: Invoice, value: string) => {
    if (value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0))
      return;
    setAllocations((previous) => {
      const next = { ...previous };
      if (value === "") delete next[invoice._id];
      else next[invoice._id] = value;
      return next;
    });
  };

  const allocateInvoiceBalance = (invoice: Invoice) => {
    const currentValue = Number(allocations[invoice._id]) || 0;
    const availableForThisInvoice = Math.max(
      0,
      paymentAmount - (allocatedAmount - currentValue)
    );
    const nextValue = Math.min(
      Number(invoice.balanceDue) || 0,
      availableForThisInvoice
    );
    updateAllocation(invoice, nextValue > 0 ? nextValue.toFixed(2) : "");
  };

  const autoAllocateOldestFirst = () => {
    let remaining = paymentAmount;
    const next: Record<string, string> = {};
    for (const invoice of customerInvoices) {
      if (remaining <= EPSILON) break;
      const balance = Math.max(0, Number(invoice.balanceDue) || 0);
      const allocation = Math.min(balance, remaining);
      if (allocation > 0) {
        next[invoice._id] = allocation.toFixed(2);
        remaining = Math.max(0, remaining - allocation);
      }
    }
    setAllocations(next);
  };

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!customerId) {
      setError("Please select a customer.");
      return;
    }
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError("Enter a valid payment amount greater than zero.");
      return;
    }
    if (!paymentDate) {
      setError("Please select payment date.");
      return;
    }
    if (allocatedAmount > paymentAmount + EPSILON) {
      setError("Total invoice allocation cannot exceed the received amount.");
      return;
    }

    const selectedAllocations = Object.entries(allocations)
      .filter(([, value]) => Number(value) > 0)
      .map(([invoiceId, value]) => ({ invoiceId, amount: Number(value) }));

    for (const allocation of selectedAllocations) {
      const invoice = customerInvoices.find(
        (item) => item._id === allocation.invoiceId
      );
      if (!invoice) {
        setError(
          "An allocated invoice is no longer available. Refresh and try again."
        );
        return;
      }
      if (
        !Number.isFinite(allocation.amount) ||
        allocation.amount <= 0 ||
        allocation.amount > Number(invoice.balanceDue) + EPSILON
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
      const result = (await response.json()) as ApiResponse<{
        payment: Payment;
      }>;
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

  const handleCancelPayment = async () => {
    if (!paymentToCancel) return;
    if (paymentToCancel.status !== "POSTED") {
      setError("Only posted payments can be cancelled.");
      setPaymentToCancel(null);
      return;
    }
    if (cancellationReason.trim().length < 5) {
      setError("Cancellation reason must be at least 5 characters.");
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
          body: JSON.stringify({
            action: "CANCEL",
            reason: cancellationReason.trim(),
          }),
        }
      );
      const result = (await response.json()) as ApiResponse<unknown>;
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to cancel payment.");
      }
      setSuccess(
        `Receipt ${paymentToCancel.paymentNumber} cancelled successfully.`
      );
      setPaymentToCancel(null);
      setCancellationReason("");
      await fetchData(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment cancellation failed."
      );
    } finally {
      setCancellingId(null);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setModeFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setSortBy("NEWEST");
    setPage(1);
  };

  const exportPayments = () => {
    const rows: Array<Array<string | number>> = [
      [
        "Receipt Number",
        "Customer",
        "Business Name",
        "Phone",
        "Payment Date",
        "Payment Mode",
        "Transaction Reference",
        "Received Amount",
        "Allocated Amount",
        "Advance Amount",
        "Status",
        "Invoice Allocations",
        "Notes",
      ],
      ...filteredPayments.map((payment) => {
        const customer = customerById.get(payment.customerId);
        const allocationText = (payment.allocations || [])
          .map(
            (allocation) =>
              `${allocation.invoiceNumber}: ${Number(allocation.amount || 0).toFixed(2)}`
          )
          .join(" | ");
        return [
          payment.paymentNumber,
          customer?.customerName || "Customer",
          customer?.businessName || "",
          customer?.phone || "",
          formatDate(payment.paymentDate),
          payment.paymentMode,
          payment.transactionReference || "",
          Number(payment.amount || 0).toFixed(2),
          Number(payment.allocatedAmount || 0).toFixed(2),
          Number(payment.advanceAmount || 0).toFixed(2),
          payment.status,
          allocationText,
          payment.notes || "",
        ];
      }),
    ];
    downloadCsv(`customer-payments-${today()}.csv`, rows);
  };

  const pageStart = filteredPayments.length
    ? (currentPage - 1) * pageSize + 1
    : 0;
  const pageEnd = Math.min(currentPage * pageSize, filteredPayments.length);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5 overflow-x-hidden pb-8 sm:space-y-6 sm:pb-10">
      {/* Page header */}
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-700 sm:text-xs">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            GST Billing <span className="text-slate-300">/</span> Customer
            Payments
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Customer Payments
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
            Record customer receipts, allocate invoice balances, track advances
            and manage cancellations.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Link
            href="/admin/distributor"
            className={`${buttonSecondary} col-span-2 sm:col-span-1`}
          >
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <button
            type="button"
            onClick={() => void fetchData(true)}
            disabled={loading || refreshing}
            className={buttonSecondary}
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? "Refreshing" : "Refresh"}
          </button>
          <button
            type="button"
            onClick={openForm}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/20 sm:px-5"
          >
            <Plus size={17} /> Receive Payment
          </button>
        </div>
      </header>

      {/* Global alerts */}
      {error && !showForm && !paymentToCancel ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 sm:p-4"
        >
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <p className="min-w-0 flex-1">{error}</p>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
            className="rounded-lg p-1 hover:bg-rose-100"
          >
            <X size={17} />
          </button>
        </div>
      ) : null}
      {success ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 sm:p-4"
        >
          <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
          <p className="min-w-0 flex-1">{success}</p>
          <button
            type="button"
            onClick={() => setSuccess("")}
            aria-label="Dismiss success"
            className="rounded-lg p-1 hover:bg-emerald-100"
          >
            <X size={17} />
          </button>
        </div>
      ) : null}

      {/* Summary */}
      <section
        aria-label="Payment summary"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4 sm:gap-4"
      >
        <SummaryCard
          title="Total Received"
          value={money(totalReceived)}
          note="Posted receipts in loaded records"
          icon={IndianRupee}
          iconClass="bg-blue-50 text-blue-700"
        />
        <SummaryCard
          title="Allocated Amount"
          value={money(totalAllocated)}
          note="Adjusted against invoices"
          icon={Receipt}
          iconClass="bg-emerald-50 text-emerald-700"
        />
        <SummaryCard
          title="Advance Received"
          value={money(totalAdvance)}
          note="Unallocated receipt balance"
          icon={Wallet}
          iconClass="bg-violet-50 text-violet-700"
        />
        <SummaryCard
          title="Posted Receipts"
          value={String(postedPayments.length)}
          note="Successfully posted payments"
          icon={CreditCard}
          iconClass="bg-amber-50 text-amber-700"
        />
      </section>

      {/* History */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="space-y-4 border-b border-slate-100 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-950 sm:text-lg">
                Payment History
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Search receipts, inspect invoice allocations and export filtered
                records.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((value) => !value)}
                className={buttonSecondary}
                aria-expanded={showAdvancedFilters}
              >
                <SlidersHorizontal size={16} /> Filters
                <ChevronDown
                  size={14}
                  className={`transition ${showAdvancedFilters ? "rotate-180" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={exportPayments}
                disabled={filteredPayments.length === 0}
                className={buttonSecondary}
              >
                <Download size={16} /> Export CSV
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
            <div className="relative">
              <Search
                size={17}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search receipt, customer, phone, UTR or invoice..."
                aria-label="Search payments"
                className={`${inputClass} pl-10 pr-10`}
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={15} />
                </button>
              ) : null}
            </div>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as StatusFilter);
                setPage(1);
              }}
              className={inputClass}
              aria-label="Filter by payment status"
            >
              <option value="ALL">All statuses</option>
              <option value="POSTED">Posted</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {showAdvancedFilters ? (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:grid-cols-2 lg:grid-cols-4 sm:p-4">
              <div>
                <label
                  htmlFor="payment-mode-filter"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Payment mode
                </label>
                <select
                  id="payment-mode-filter"
                  value={modeFilter}
                  onChange={(event) => {
                    setModeFilter(event.target.value);
                    setPage(1);
                  }}
                  className={inputClass}
                >
                  <option value="ALL">All modes</option>
                  {paymentModes.map((mode) => (
                    <option key={mode.value} value={mode.value}>
                      {mode.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="payment-date-from"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  From date
                </label>
                <input
                  id="payment-date-from"
                  type="date"
                  value={dateFrom}
                  max={dateTo || undefined}
                  onChange={(event) => {
                    setDateFrom(event.target.value);
                    setPage(1);
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="payment-date-to"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  To date
                </label>
                <input
                  id="payment-date-to"
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(event) => {
                    setDateTo(event.target.value);
                    setPage(1);
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label
                  htmlFor="payment-sort"
                  className="mb-1.5 block text-xs font-semibold text-slate-600"
                >
                  Sort records
                </label>
                <select
                  id="payment-sort"
                  value={sortBy}
                  onChange={(event) => {
                    setSortBy(event.target.value as SortOption);
                    setPage(1);
                  }}
                  className={inputClass}
                >
                  <option value="NEWEST">Newest first</option>
                  <option value="OLDEST">Oldest first</option>
                  <option value="AMOUNT_HIGH">Highest amount</option>
                  <option value="AMOUNT_LOW">Lowest amount</option>
                </select>
              </div>
              <div className="flex items-end sm:col-span-2 lg:col-span-4">
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters && sortBy === "NEWEST"}
                  className="text-sm font-semibold text-blue-700 hover:text-blue-900 disabled:cursor-not-allowed disabled:text-slate-400"
                >
                  Clear all filters
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <p>
              Showing{" "}
              <span className="font-bold text-slate-800">
                {filteredPayments.length}
              </span>{" "}
              matching receipts
              {hasActiveFilters ? (
                <span className="text-blue-700"> · Filters applied</span>
              ) : null}
            </p>
            <div className="flex items-center gap-2">
              <ArrowDownUp size={14} />
              <label htmlFor="payment-page-size">Rows</label>
              <select
                id="payment-page-size"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-semibold text-slate-700"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-4 sm:p-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-24 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : paginatedPayments.length === 0 ? (
          <EmptyState
            title={
              hasActiveFilters ? "No matching payments" : "No payments found"
            }
            description={
              hasActiveFilters
                ? "Try changing the search or filter criteria."
                : "Start by recording your first customer payment."
            }
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className={buttonSecondary}
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openForm}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <Plus size={16} /> Receive Payment
                </button>
              )
            }
          />
        ) : (
          <>
            {/* Mobile-first receipt cards */}
            <div className="divide-y divide-slate-100 lg:hidden">
              {paginatedPayments.map((payment) => {
                const customer = customerById.get(payment.customerId);
                const expanded = expandedPaymentId === payment._id;
                return (
                  <article key={payment._id} className="p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-all text-sm font-extrabold text-slate-950">
                          {payment.paymentNumber}
                        </p>
                        <p className="mt-1 truncate text-sm font-semibold text-slate-700">
                          {customer?.customerName ||
                            payment.customerId ||
                            "Customer"}
                        </p>
                        {customer?.phone ? (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {customer.phone}
                          </p>
                        ) : null}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold tracking-wide ${statusStyle(payment.status)}`}
                      >
                        {payment.status}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Received
                        </p>
                        <p className="mt-1 break-words text-base font-extrabold text-slate-950">
                          {money(payment.amount)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] font-medium text-slate-500">
                          Payment date
                        </p>
                        <p className="mt-1 text-sm font-bold text-slate-800">
                          {formatDate(payment.paymentDate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Allocated
                        </p>
                        <p className="mt-1 text-sm font-bold text-emerald-700">
                          {money(payment.allocatedAmount)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] font-medium text-slate-500">
                          Advance
                        </p>
                        <p className="mt-1 text-sm font-bold text-violet-700">
                          {money(payment.advanceAmount)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700">
                          {payment.paymentMode?.replaceAll("_", " ")}
                        </span>
                        {payment.transactionReference ? (
                          <span className="max-w-[180px] truncate">
                            Ref: {payment.transactionReference}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPaymentId(expanded ? null : payment._id)
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-blue-700 hover:bg-blue-50"
                        aria-expanded={expanded}
                      >
                        {expanded ? "Hide details" : "View details"}
                        <ChevronDown
                          size={14}
                          className={`transition ${expanded ? "rotate-180" : ""}`}
                        />
                      </button>
                    </div>

                    {expanded ? (
                      <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-3">
                        {payment.allocations?.length ? (
                          <div>
                            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                              Invoice allocations
                            </p>
                            <div className="space-y-2">
                              {payment.allocations.map((allocation) => (
                                <div
                                  key={`${payment._id}-${allocation.invoiceId}`}
                                  className="flex items-center justify-between gap-3 text-sm"
                                >
                                  <span className="min-w-0 truncate font-semibold text-slate-700">
                                    {allocation.invoiceNumber}
                                  </span>
                                  <span className="shrink-0 font-bold text-slate-900">
                                    {money(allocation.amount)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-slate-500">
                            No invoice allocation. This receipt is fully
                            unallocated / advance.
                          </p>
                        )}
                        {payment.notes ? (
                          <div className="border-t border-slate-100 pt-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                              Notes
                            </p>
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">
                              {payment.notes}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {payment.status === "POSTED" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentToCancel(payment);
                          setCancellationReason("");
                          setError("");
                        }}
                        disabled={cancellingId !== null}
                        className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                      >
                        {cancellingId === payment._id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Ban size={14} />
                        )}
                        Cancel receipt
                      </button>
                    ) : null}
                  </article>
                );
              })}
            </div>

            {/* Desktop data table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-bold">Receipt details</th>
                    <th className="px-5 py-4 font-bold">Customer</th>
                    <th className="px-5 py-4 font-bold">Date</th>
                    <th className="px-5 py-4 font-bold">Mode</th>
                    <th className="px-5 py-4 text-right font-bold">Received</th>
                    <th className="px-5 py-4 text-right font-bold">
                      Allocated
                    </th>
                    <th className="px-5 py-4 text-right font-bold">Advance</th>
                    <th className="px-5 py-4 font-bold">Status</th>
                    <th className="px-5 py-4 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedPayments.map((payment) => {
                    const customer = customerById.get(payment.customerId);
                    return (
                      <tr
                        key={payment._id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-900">
                            {payment.paymentNumber}
                          </p>
                          {payment.transactionReference ? (
                            <p className="mt-1 max-w-[180px] truncate text-xs text-slate-400">
                              Ref: {payment.transactionReference}
                            </p>
                          ) : null}
                          {payment.allocations?.length ? (
                            <p className="mt-1 text-[11px] text-blue-700">
                              {payment.allocations.length} invoice(s) allocated
                            </p>
                          ) : null}
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-slate-800">
                            {customer?.customerName || "Customer"}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {customer?.phone || customer?.businessName || "—"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          {formatDate(payment.paymentDate)}
                        </td>
                        <td className="px-5 py-4">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                            {payment.paymentMode?.replaceAll("_", " ")}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-extrabold text-slate-900">
                          {money(payment.amount)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-emerald-700">
                          {money(payment.allocatedAmount)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-violet-700">
                          {money(payment.advanceAmount)}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${statusStyle(payment.status)}`}
                          >
                            {payment.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          {payment.status === "POSTED" ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentToCancel(payment);
                                setCancellationReason("");
                                setError("");
                              }}
                              disabled={cancellingId !== null}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <Ban size={14} /> Cancel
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

            {/* Pagination */}
            <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-xs text-slate-500">
                Showing{" "}
                <span className="font-semibold text-slate-800">
                  {pageStart}–{pageEnd}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-slate-800">
                  {filteredPayments.length}
                </span>{" "}
                receipts
              </p>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={currentPage <= 1}
                  className={buttonSecondary}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={17} />{" "}
                  <span className="hidden sm:inline">Previous</span>
                </button>
                <span className="min-w-16 text-center text-sm font-bold tabular-nums text-slate-700">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPage((value) => Math.min(totalPages, value + 1))
                  }
                  disabled={currentPage >= totalPages}
                  className={buttonSecondary}
                  aria-label="Next page"
                >
                  <span className="hidden sm:inline">Next</span>{" "}
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Receive payment: bottom sheet on mobile, centered dialog on larger screens */}
      {showForm ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="receive-payment-title"
            className="flex max-h-[96dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[92dvh] sm:rounded-2xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-600" /> New
                  receipt
                </div>
                <h2
                  id="receive-payment-title"
                  className="text-lg font-extrabold text-slate-950 sm:text-xl"
                >
                  Receive Customer Payment
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Record the amount and allocate outstanding invoices.
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-50"
                aria-label="Close payment form"
              >
                <X size={19} />
              </button>
            </div>

            <form
              onSubmit={submitPayment}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:space-y-6 sm:p-6">
                {error ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
                  >
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <p className="min-w-0 flex-1">{error}</p>
                    <button
                      type="button"
                      onClick={() => setError("")}
                      aria-label="Dismiss error"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : null}

                {/* Payment details */}
                <section className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <Wallet size={19} />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Payment details
                      </h3>
                      <p className="text-xs text-slate-500">
                        Required receipt information
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="customer-search"
                        className="mb-1.5 block text-xs font-bold text-slate-700"
                      >
                        Find customer <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Search
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="customer-search"
                          value={customerSearch}
                          onChange={(event) =>
                            setCustomerSearch(event.target.value)
                          }
                          placeholder="Search name, business or phone..."
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                      <select
                        required
                        value={customerId}
                        onChange={(event) => {
                          setCustomerId(event.target.value);
                          setAllocations({});
                        }}
                        className={`${inputClass} mt-2`}
                        aria-label="Select customer"
                      >
                        <option value="">Choose customer</option>
                        {filteredCustomers.map((customer) => (
                          <option key={customer._id} value={customer._id}>
                            {customer.customerName}
                            {customer.phone ? ` — ${customer.phone}` : ""}
                          </option>
                        ))}
                      </select>
                      {customerId && selectedCustomer ? (
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
                          <span className="inline-flex items-center gap-1.5 font-bold">
                            <UserRound size={13} />{" "}
                            {selectedCustomer.customerName}
                          </span>
                          {selectedCustomer.businessName ? (
                            <span>{selectedCustomer.businessName}</span>
                          ) : null}
                          {selectedCustomer.phone ? (
                            <span>{selectedCustomer.phone}</span>
                          ) : null}
                        </div>
                      ) : null}
                      {customers.length === 0 ? (
                        <p className="mt-2 text-xs text-amber-700">
                          No customers found. Add a customer first.
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="received-amount"
                        className="mb-1.5 block text-xs font-bold text-slate-700"
                      >
                        Received amount (₹){" "}
                        <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <IndianRupee
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="received-amount"
                          required
                          type="number"
                          min="0.01"
                          step="0.01"
                          inputMode="decimal"
                          value={amount}
                          onChange={(event) => setAmount(event.target.value)}
                          placeholder="0.00"
                          className={`${inputClass} pl-9 text-base font-bold tabular-nums`}
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="payment-date"
                        className="mb-1.5 block text-xs font-bold text-slate-700"
                      >
                        Payment date <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <CalendarDays
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          id="payment-date"
                          required
                          type="date"
                          value={paymentDate}
                          onChange={(event) =>
                            setPaymentDate(event.target.value)
                          }
                          className={`${inputClass} pl-10`}
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="payment-mode"
                        className="mb-1.5 block text-xs font-bold text-slate-700"
                      >
                        Payment mode <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="payment-mode"
                        required
                        value={paymentMode}
                        onChange={(event) => setPaymentMode(event.target.value)}
                        className={inputClass}
                      >
                        {paymentModes.map((mode) => (
                          <option key={mode.value} value={mode.value}>
                            {mode.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="payment-reference"
                        className="mb-1.5 block text-xs font-bold text-slate-700"
                      >
                        Transaction / reference number
                      </label>
                      <input
                        id="payment-reference"
                        value={transactionReference}
                        onChange={(event) =>
                          setTransactionReference(event.target.value)
                        }
                        placeholder="UPI / UTR / cheque number"
                        maxLength={100}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </section>

                {/* Invoice allocation */}
                <section className="space-y-3 border-t border-slate-100 pt-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Invoice allocation
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Apply this receipt to one or more issued invoices.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={autoAllocateOldestFirst}
                        disabled={
                          !customerId ||
                          customerInvoices.length === 0 ||
                          paymentAmount <= 0
                        }
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-40"
                      >
                        <Zap size={14} /> Auto allocate oldest
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllocations({})}
                        disabled={Object.keys(allocations).length === 0}
                        className="inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Clear allocation
                      </button>
                    </div>
                  </div>

                  {!customerId ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                      <UserRound size={24} className="mx-auto text-slate-400" />
                      <p className="mt-2 text-sm font-bold text-slate-700">
                        Select a customer first
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Their outstanding invoices will appear here.
                      </p>
                    </div>
                  ) : customerInvoices.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                      <Receipt size={24} className="mx-auto text-slate-400" />
                      <p className="mt-2 text-sm font-bold text-slate-700">
                        No outstanding invoices
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        You can still record this receipt as an advance payment.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs">
                        <span className="font-semibold text-slate-600">
                          {customerInvoices.length} outstanding invoice(s)
                        </span>
                        <span className="font-bold text-rose-700">
                          Total due:{" "}
                          {money(
                            customerInvoices.reduce(
                              (sum, invoice) =>
                                sum + Number(invoice.balanceDue || 0),
                              0
                            )
                          )}
                        </span>
                      </div>
                      {/* Mobile allocation cards */}
                      <div className="space-y-2 lg:hidden">
                        {customerInvoices.map((invoice) => {
                          const current = Number(allocations[invoice._id]) || 0;
                          return (
                            <div
                              key={invoice._id}
                              className="rounded-xl border border-slate-200 p-3"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="break-all text-sm font-extrabold text-slate-900">
                                    {invoice.invoiceNumber}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {formatDate(invoice.invoiceDate)} · Total{" "}
                                    {money(invoice.grandTotal)}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                    Balance due
                                  </p>
                                  <p className="mt-1 text-sm font-extrabold text-rose-700">
                                    {money(invoice.balanceDue)}
                                  </p>
                                </div>
                              </div>
                              <div className="mt-3 flex items-end gap-2">
                                <div className="min-w-0 flex-1">
                                  <label
                                    htmlFor={`allocation-${invoice._id}`}
                                    className="mb-1 block text-[11px] font-bold text-slate-600"
                                  >
                                    Allocate amount (₹)
                                  </label>
                                  <input
                                    id={`allocation-${invoice._id}`}
                                    type="number"
                                    min="0"
                                    max={Number(invoice.balanceDue)}
                                    step="0.01"
                                    inputMode="decimal"
                                    value={allocations[invoice._id] ?? ""}
                                    onChange={(event) =>
                                      updateAllocation(
                                        invoice,
                                        event.target.value
                                      )
                                    }
                                    placeholder="0.00"
                                    className={`${inputClass} text-right font-semibold tabular-nums`}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    allocateInvoiceBalance(invoice)
                                  }
                                  disabled={
                                    paymentAmount <= 0 ||
                                    (remainingAmount <= 0 && current <= 0)
                                  }
                                  className="min-h-11 shrink-0 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-40"
                                >
                                  Fill balance
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {/* Desktop allocation table */}
                      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 lg:block">
                        <table className="w-full min-w-[720px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-4 py-3 font-bold">Invoice</th>
                              <th className="px-4 py-3 font-bold">Date</th>
                              <th className="px-4 py-3 text-right font-bold">
                                Invoice total
                              </th>
                              <th className="px-4 py-3 text-right font-bold">
                                Balance due
                              </th>
                              <th className="px-4 py-3 font-bold">
                                Allocate (₹)
                              </th>
                              <th className="px-4 py-3" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {customerInvoices.map((invoice) => (
                              <tr key={invoice._id}>
                                <td className="px-4 py-3 font-bold text-slate-800">
                                  {invoice.invoiceNumber}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                                  {formatDate(invoice.invoiceDate)}
                                </td>
                                <td className="px-4 py-3 text-right text-slate-600">
                                  {money(invoice.grandTotal)}
                                </td>
                                <td className="px-4 py-3 text-right font-bold text-rose-700">
                                  {money(invoice.balanceDue)}
                                </td>
                                <td className="px-4 py-3">
                                  <input
                                    aria-label={`Allocate amount for ${invoice.invoiceNumber}`}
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
                                    className="min-h-10 w-32 rounded-lg border border-slate-200 px-2.5 text-right text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10"
                                  />
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      allocateInvoiceBalance(invoice)
                                    }
                                    className="text-xs font-bold text-blue-700 hover:text-blue-900"
                                  >
                                    Fill balance
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>

                {/* Live payment summary */}
                <section className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50/60 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-950">
                      Live payment summary
                    </h3>
                    <span className="rounded-full border border-blue-100 bg-white/80 px-2.5 py-1 text-[10px] font-bold text-blue-700">
                      Updates automatically
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Received
                      </p>
                      <p className="mt-1 break-words text-base font-extrabold text-slate-950">
                        {money(paymentAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Allocated
                      </p>
                      <p className="mt-1 break-words text-base font-extrabold text-emerald-700">
                        {money(allocatedAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Remaining / advance
                      </p>
                      <p className="mt-1 break-words text-base font-extrabold text-violet-700">
                        {money(advanceAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Allocation progress
                      </p>
                      <p className="mt-1 text-base font-extrabold text-slate-900">
                        {paymentAmount > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (allocatedAmount / paymentAmount) * 100
                              )
                            )
                          : 0}
                        %
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-blue-100">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{
                        width: `${paymentAmount > 0 ? Math.min(100, (allocatedAmount / paymentAmount) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  {allocatedAmount > paymentAmount + EPSILON ? (
                    <p className="mt-2 text-xs font-bold text-rose-700">
                      Allocation exceeds received amount. Reduce the allocated
                      values.
                    </p>
                  ) : null}
                  {paymentAmount > 0 &&
                  allocatedAmount <= paymentAmount + EPSILON &&
                  advanceAmount > 0 ? (
                    <p className="mt-2 text-xs text-slate-600">
                      The remaining amount will be recorded as customer advance.
                    </p>
                  ) : null}
                </section>

                <div>
                  <label
                    htmlFor="payment-notes"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Notes{" "}
                    <span className="font-medium text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <textarea
                    id="payment-notes"
                    rows={3}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    maxLength={1000}
                    placeholder="Add receipt notes, payment details or remarks..."
                    className={`${inputClass} min-h-24 resize-y`}
                  />
                  <p className="mt-1 text-right text-[10px] text-slate-400">
                    {notes.length}/1000
                  </p>
                </div>
              </div>

              <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="hidden min-w-0 truncate text-xs text-slate-500 sm:block">
                    {selectedCustomer
                      ? `Customer: ${selectedCustomer.customerName}`
                      : "Select a customer to continue."}
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <button
                      type="button"
                      onClick={closeForm}
                      disabled={saving}
                      className={`${buttonSecondary} min-h-11`}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        saving ||
                        !customerId ||
                        paymentAmount <= 0 ||
                        allocatedAmount > paymentAmount + EPSILON
                      }
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saving ? (
                        <>
                          <Loader2 size={17} className="animate-spin" />{" "}
                          Recording...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={17} /> Record payment
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {/* Explicit cancellation confirmation */}
      {paymentToCancel ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-payment-title"
            className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                <Ban size={20} />
              </div>
              <div className="min-w-0">
                <h2
                  id="cancel-payment-title"
                  className="text-lg font-extrabold text-slate-950"
                >
                  Cancel payment receipt?
                </h2>
                <p className="mt-1 text-sm leading-5 text-slate-500">
                  This will reverse the receipt allocation and customer ledger
                  entry.
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-500">Receipt</p>
              <p className="mt-1 break-all text-sm font-extrabold text-slate-900">
                {paymentToCancel.paymentNumber}
              </p>
              <p className="mt-1 text-sm font-bold text-slate-800">
                {money(paymentToCancel.amount)}
              </p>
            </div>
            <div className="mt-4">
              <label
                htmlFor="cancel-reason"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Cancellation reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="cancel-reason"
                value={cancellationReason}
                onChange={(event) => setCancellationReason(event.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Enter a clear reason (minimum 5 characters)..."
                className={inputClass}
              />
              <p className="mt-1 text-right text-[10px] text-slate-400">
                {cancellationReason.trim().length}/500
              </p>
            </div>
            {error && paymentToCancel ? (
              <p
                role="alert"
                className="mt-2 text-xs font-semibold text-rose-700"
              >
                {error}
              </p>
            ) : null}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPaymentToCancel(null);
                  setCancellationReason("");
                  setError("");
                }}
                disabled={cancellingId !== null}
                className={buttonSecondary}
              >
                Keep receipt
              </button>
              <button
                type="button"
                onClick={() => void handleCancelPayment()}
                disabled={
                  cancellingId !== null || cancellationReason.trim().length < 5
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cancellingId ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Cancelling
                  </>
                ) : (
                  <>
                    <Ban size={16} /> Confirm cancel
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
