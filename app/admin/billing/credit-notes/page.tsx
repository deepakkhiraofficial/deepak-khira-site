"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  FileText,
  RefreshCw,
  Eye,
  Send,
  X,
  IndianRupee,
  CalendarDays,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";

type InvoiceItem = {
  name: string;
  productId?: string | null;
  productType?: "GOODS" | "SERVICE";
  quantity: number;
  unit?: string;
  rate: number;
  discount?: number;
  gstRate: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  hsnSacCode?: string;
};

type Invoice = {
  _id: string;
  invoiceNumber: string;
  invoiceDate: string;
  status: string;
  customerId: string;
  customerSnapshot?: {
    customerName?: string;
    businessName?: string;
  };
  supplyType: "INTRA_STATE" | "INTER_STATE";
  grandTotal: number;
  items: InvoiceItem[];
};

type CreditNoteItem = {
  invoiceItemIndex: number;
  quantity: number;
  restock: boolean;
};

type CreditNote = {
  _id: string;
  creditNoteNumber: string;
  creditNoteDate: string;
  invoiceId: string;
  invoiceNumber: string;
  customerSnapshot?: {
    customerName?: string;
    businessName?: string;
  };
  reason: string;
  reasonDescription?: string;
  items: Array<{
    invoiceItemIndex: number;
    quantity: number;
    restock?: boolean;
  }>;
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  grandTotal: number;
  status: "DRAFT" | "ISSUED" | "CANCELLED";
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value?: string) => {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN", {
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

const statusStyle: Record<string, string> = {
  DRAFT: "bg-amber-50 text-amber-700 border-amber-200",
  ISSUED: "bg-green-50 text-green-700 border-green-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
};

const reasons = [
  { value: "SALES_RETURN", label: "Sales Return" },
  { value: "DISCOUNT", label: "Discount" },
  { value: "PRICE_DIFFERENCE", label: "Price Difference" },
  { value: "QUALITY_ISSUE", label: "Quality Issue" },
  { value: "OTHER", label: "Other" },
];

export default function CreditNotesPage() {
  const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [issuingId, setIssuingId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [creditNoteDate, setCreditNoteDate] = useState(today());
  const [reason, setReason] = useState("SALES_RETURN");
  const [reasonDescription, setReasonDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedItems, setSelectedItems] = useState<
    Record<number, CreditNoteItem>
  >({});

  const pageSize = 10;

  const selectedInvoice = invoices.find(
    (invoice) => invoice._id === selectedInvoiceId
  );

  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");

      const [creditResponse, invoiceResponse] = await Promise.all([
        fetch("/api/admin/billing/credit-notes?page=1&limit=100", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/billing/invoices?page=1&limit=100", {
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      const creditResult: ApiResponse<{
        creditNotes: CreditNote[];
      }> = await creditResponse.json();

      const invoiceResult: ApiResponse<{
        invoices: Invoice[];
      }> = await invoiceResponse.json();

      if (!creditResponse.ok || !creditResult.success) {
        throw new Error(
          creditResult.message || "Credit notes load nahi ho sake."
        );
      }

      if (!invoiceResponse.ok || !invoiceResult.success) {
        throw new Error(invoiceResult.message || "Invoices load nahi ho sake.");
      }

      setCreditNotes(creditResult.data?.creditNotes || []);
      setInvoices(invoiceResult.data?.invoices || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredNotes = useMemo(() => {
    return creditNotes.filter((note) => {
      const customer =
        note.customerSnapshot?.businessName ||
        note.customerSnapshot?.customerName ||
        "";

      const text =
        `${note.creditNoteNumber} ${note.invoiceNumber} ${customer}`.toLowerCase();

      const matchesSearch = text.includes(search.toLowerCase());
      const matchesStatus =
        statusFilter === "ALL" || note.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [creditNotes, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredNotes.length / pageSize));

  const currentPage = Math.min(page, totalPages);

  const paginatedNotes = filteredNotes.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const summary = useMemo(() => {
    const issued = creditNotes.filter((n) => n.status === "ISSUED");
    const drafts = creditNotes.filter((n) => n.status === "DRAFT");

    return {
      total: creditNotes.length,
      issued: issued.length,
      drafts: drafts.length,
      amount: issued.reduce(
        (sum, note) => sum + Number(note.grandTotal || 0),
        0
      ),
    };
  }, [creditNotes]);

  // DRAFT and ISSUED notes reserve invoice item quantities.
  const getRemainingQuantity = (invoiceId: string, index: number) => {
    const invoice = invoices.find((item) => item._id === invoiceId);
    const originalQuantity = Number(invoice?.items?.[index]?.quantity || 0);

    const reserved = creditNotes
      .filter(
        (note) =>
          note.invoiceId === invoiceId &&
          ["DRAFT", "ISSUED"].includes(note.status)
      )
      .reduce((sum, note) => {
        return (
          sum +
          note.items
            .filter((item) => item.invoiceItemIndex === index)
            .reduce((itemSum, item) => itemSum + Number(item.quantity || 0), 0)
        );
      }, 0);

    return Math.max(0, originalQuantity - reserved);
  };

  const resetForm = () => {
    setSelectedInvoiceId("");
    setCreditNoteDate(today());
    setReason("SALES_RETURN");
    setReasonDescription("");
    setNotes("");
    setSelectedItems({});
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    resetForm();
  };

  const toggleItem = (index: number, checked: boolean) => {
    setSelectedItems((previous) => {
      const updated = { ...previous };

      if (!checked) {
        delete updated[index];
      } else {
        const invoiceItem = selectedInvoice?.items[index];

        if (!invoiceItem) return previous;

        updated[index] = {
          invoiceItemIndex: index,
          quantity: getRemainingQuantity(selectedInvoiceId, index),
          restock: invoiceItem.productType === "GOODS",
        };
      }

      return updated;
    });
  };

  const updateItem = (
    index: number,
    field: "quantity" | "restock",
    value: number | boolean
  ) => {
    setSelectedItems((previous) => ({
      ...previous,
      [index]: {
        ...previous[index],
        [field]: value,
      },
    }));
  };

  const previewTotal = useMemo(() => {
    if (!selectedInvoice) return 0;

    return Object.values(selectedItems).reduce((sum, selected) => {
      const item = selectedInvoice.items[selected.invoiceItemIndex];

      if (!item) return sum;

      const originalQuantity = Number(item.quantity || 0);
      const ratio = selected.quantity / originalQuantity;

      const taxable = Number(item.taxableValue || 0) * ratio;
      const cgst = Number(item.cgstAmount || 0) * ratio;
      const sgst = Number(item.sgstAmount || 0) * ratio;
      const igst = Number(item.igstAmount || 0) * ratio;

      return sum + taxable + cgst + sgst + igst;
    }, 0);
  }, [selectedInvoice, selectedItems]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedInvoiceId) {
      setError("Please select an original invoice.");
      return;
    }

    if (Object.keys(selectedItems).length === 0) {
      setError("At least one item select karein.");
      return;
    }

    if (reason === "OTHER" && !reasonDescription.trim()) {
      setError("Please enter the reason description.");
      return;
    }

    const items = Object.values(selectedItems);

    for (const selected of items) {
      const remaining = getRemainingQuantity(
        selectedInvoiceId,
        selected.invoiceItemIndex
      );

      if (
        !Number.isFinite(selected.quantity) ||
        selected.quantity <= 0 ||
        selected.quantity > remaining
      ) {
        setError("Selected item ki return quantity invalid hai.");
        return;
      }
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await fetch("/api/admin/billing/credit-notes", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invoiceId: selectedInvoiceId,
          creditNoteDate,
          reason,
          reasonDescription,
          notes,
          items,
        }),
      });

      const result: ApiResponse<CreditNote> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Credit note create nahi hua.");
      }

      setSuccess(result.message || "Draft credit note created.");
      setShowForm(false);
      resetForm();
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const handleIssue = async (note: CreditNote) => {
    if (note.status !== "DRAFT") return;

    const confirmed = window.confirm(
      `Are you sure you want to issue ${note.creditNoteNumber}? This will update the customer ledger and stock where applicable.`
    );

    if (!confirmed) return;

    try {
      setIssuingId(note._id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/billing/credit-notes/${note._id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "ISSUE" }),
        }
      );

      const result: ApiResponse<CreditNote> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Credit note issue nahi hua.");
      }

      setSuccess(result.message || "Credit note issued successfully.");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIssuingId(null);
    }
  };

  const openDetails = (id: string) => {
    window.location.href = `/admin/distributor/sales-returns/${id}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
              <Link href="/admin/distributor" className="hover:text-blue-600">
                Billing
              </Link>
              <span>/</span>
              <span>Credit Notes</span>
            </div>

            <h1 className="text-2xl font-bold text-slate-900">Credit Notes</h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage sales returns, discounts and customer credit adjustments.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={fetchData}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              onClick={() => {
                setError("");
                setShowForm(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus size={17} />
              Create Credit Note
            </button>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {error}
            <button onClick={() => setError("")} className="ml-auto">
              <X size={16} />
            </button>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            {success}
            <button onClick={() => setSuccess("")} className="ml-auto">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Total Credit Notes",
              value: summary.total,
              icon: FileText,
              color: "text-blue-600",
            },
            {
              label: "Issued Notes",
              value: summary.issued,
              icon: CheckCircle2,
              color: "text-green-600",
            },
            {
              label: "Draft Notes",
              value: summary.drafts,
              icon: RotateCcw,
              color: "text-amber-600",
            },
            {
              label: "Issued Credit Amount",
              value: money(summary.amount),
              icon: IndianRupee,
              color: "text-purple-600",
            },
          ].map((card) => {
            const Icon = card.icon;

            return (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">
                    {card.label}
                  </p>
                  <Icon className={card.color} size={21} />
                </div>
                <p className="mt-3 text-2xl font-bold text-slate-900">
                  {card.value}
                </p>
              </div>
            );
          })}
        </div>

        {/* History */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Credit Note History</h2>
              <p className="mt-1 text-xs text-slate-500">
                Search and manage your credit notes
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search credit note..."
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="ALL">All Status</option>
                <option value="DRAFT">Draft</option>
                <option value="ISSUED">Issued</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 p-16 text-slate-500">
              <RefreshCw className="animate-spin" size={20} />
              Loading credit notes...
            </div>
          ) : paginatedNotes.length === 0 ? (
            <div className="p-16 text-center">
              <FileText className="mx-auto mb-3 text-slate-300" size={42} />
              <h3 className="font-semibold text-slate-700">
                No Credit Notes Found
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                Create your first credit note to get started.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Credit Note</th>
                    <th className="px-5 py-4">Original Invoice</th>
                    <th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Date</th>
                    <th className="px-5 py-4">Reason</th>
                    <th className="px-5 py-4 text-right">Amount</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-center">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedNotes.map((note) => (
                    <tr key={note._id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-bold text-slate-800">
                        {note.creditNoteNumber}
                      </td>

                      <td className="px-5 py-4 text-blue-700">
                        {note.invoiceNumber}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-800">
                          {note.customerSnapshot?.businessName ||
                            note.customerSnapshot?.customerName ||
                            "Customer"}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {formatDate(note.creditNoteDate)}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {reasons.find((r) => r.value === note.reason)?.label ||
                          note.reason}
                      </td>

                      <td className="px-5 py-4 text-right font-bold text-slate-900">
                        {money(note.grandTotal)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                            statusStyle[note.status] || ""
                          }`}
                        >
                          {note.status}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openDetails(note._id)}
                            title="View details"
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye size={16} />
                          </button>

                          {note.status === "DRAFT" && (
                            <button
                              onClick={() => handleIssue(note)}
                              disabled={issuingId !== null}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                            >
                              <Send size={14} />
                              {issuingId === note._id ? "Issuing..." : "Issue"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4">
            <p className="text-xs text-slate-500">
              Showing{" "}
              {filteredNotes.length === 0
                ? 0
                : (currentPage - 1) * pageSize + 1}
              {" - "}
              {Math.min(currentPage * pageSize, filteredNotes.length)}
              {" of "}
              {filteredNotes.length}
            </p>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="rounded-lg border border-slate-200 p-2 disabled:opacity-40"
              >
                <ChevronLeft size={17} />
              </button>

              <span className="text-xs font-semibold text-slate-600">
                {currentPage} / {totalPages}
              </span>

              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="rounded-lg border border-slate-200 p-2 disabled:opacity-40"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Create Credit Note Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 py-8 md:p-6">
          <div className="my-auto w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Create Credit Note
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Select an issued invoice and its returned items.
                </p>
              </div>

              <button
                onClick={closeForm}
                disabled={saving}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreate}>
              <div className="max-h-[70vh] space-y-6 overflow-y-auto p-5">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Original Invoice *
                    </label>
                    <select
                      required
                      value={selectedInvoiceId}
                      onChange={(e) => {
                        setSelectedInvoiceId(e.target.value);
                        setSelectedItems({});
                        setError("");
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">Select issued invoice</option>
                      {invoices
                        .filter((invoice) => invoice.status === "ISSUED")
                        .map((invoice) => (
                          <option key={invoice._id} value={invoice._id}>
                            {invoice.invoiceNumber} —{" "}
                            {invoice.customerSnapshot?.businessName ||
                              invoice.customerSnapshot?.customerName ||
                              "Customer"}{" "}
                            — {money(invoice.grandTotal)}
                          </option>
                        ))}
                    </select>
                    {invoices.filter((i) => i.status === "ISSUED").length ===
                      0 && (
                      <p className="mt-1 text-xs text-amber-600">
                        No issued invoices available.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Credit Note Date *
                    </label>
                    <input
                      type="date"
                      required
                      max={today()}
                      value={creditNoteDate}
                      onChange={(e) => setCreditNoteDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Reason *
                    </label>
                    <select
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-blue-500"
                    >
                      {reasons.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {reason === "OTHER" && (
                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Reason Description *
                      </label>
                      <input
                        required
                        value={reasonDescription}
                        onChange={(e) => setReasonDescription(e.target.value)}
                        placeholder="Enter reason"
                        className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                  )}
                </div>

                {selectedInvoice && (
                  <>
                    <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                      <div className="flex flex-wrap justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-blue-600">
                            Selected Invoice
                          </p>
                          <p className="mt-1 font-bold text-slate-900">
                            {selectedInvoice.invoiceNumber}
                          </p>
                          <p className="mt-1 text-xs text-slate-600">
                            {selectedInvoice.customerSnapshot?.businessName ||
                              selectedInvoice.customerSnapshot?.customerName ||
                              "Customer"}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-blue-600">
                            Original Invoice Total
                          </p>
                          <p className="mt-1 text-lg font-bold text-slate-900">
                            {money(selectedInvoice.grandTotal)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-3 font-bold text-slate-800">
                        Select Returned Items
                      </h3>

                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-[850px] text-left text-sm">
                          <thead className="bg-slate-50 text-xs text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Select</th>
                              <th className="px-4 py-3">Item</th>
                              <th className="px-4 py-3 text-right">Rate</th>
                              <th className="px-4 py-3 text-right">GST</th>
                              <th className="px-4 py-3 text-right">
                                Available Qty
                              </th>
                              <th className="px-4 py-3">Return Qty</th>
                              <th className="px-4 py-3">Restock</th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {selectedInvoice.items.map((item, index) => {
                              const remaining = getRemainingQuantity(
                                selectedInvoiceId,
                                index
                              );

                              const selected = selectedItems[index];

                              return (
                                <tr key={index}>
                                  <td className="px-4 py-3">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(selected)}
                                      disabled={remaining <= 0}
                                      onChange={(e) =>
                                        toggleItem(index, e.target.checked)
                                      }
                                      className="h-4 w-4 accent-blue-600"
                                    />
                                  </td>

                                  <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-800">
                                      {item.name}
                                    </p>
                                    <p className="text-xs text-slate-400">
                                      {item.productType || "GOODS"} ·{" "}
                                      {item.unit || "PCS"}
                                    </p>
                                  </td>

                                  <td className="px-4 py-3 text-right">
                                    {money(item.rate)}
                                  </td>

                                  <td className="px-4 py-3 text-right">
                                    {item.gstRate}%
                                  </td>

                                  <td className="px-4 py-3 text-right font-semibold">
                                    {remaining}
                                  </td>

                                  <td className="px-4 py-3">
                                    <input
                                      type="number"
                                      min="0"
                                      max={remaining}
                                      step="0.001"
                                      disabled={!selected}
                                      value={selected?.quantity ?? ""}
                                      onChange={(e) =>
                                        updateItem(
                                          index,
                                          "quantity",
                                          Number(e.target.value)
                                        )
                                      }
                                      className="w-24 rounded-lg border border-slate-200 p-2 text-sm disabled:bg-slate-100"
                                    />
                                  </td>

                                  <td className="px-4 py-3">
                                    {item.productType === "GOODS" ? (
                                      <input
                                        type="checkbox"
                                        checked={selected?.restock ?? false}
                                        disabled={!selected}
                                        onChange={(e) =>
                                          updateItem(
                                            index,
                                            "restock",
                                            e.target.checked
                                          )
                                        }
                                        className="h-4 w-4 accent-green-600"
                                        title="Restock returned goods"
                                      />
                                    ) : (
                                      <span className="text-xs text-slate-400">
                                        Not applicable
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <p className="mt-2 text-xs text-slate-500">
                        Available quantity excludes quantities already reserved
                        by existing Draft and Issued Credit Notes.
                      </p>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-semibold text-slate-700">
                          Additional Notes
                        </label>
                        <textarea
                          rows={3}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Optional notes..."
                          className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-sm font-semibold text-slate-600">
                          Estimated Credit Amount
                        </p>
                        <p className="mt-2 text-2xl font-bold text-slate-900">
                          {money(previewTotal)}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          Preview only. Final GST, totals and rounding are
                          calculated and validated by the server.
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {!selectedInvoice && (
                  <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
                    Select an issued invoice to view its items.
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 p-5 sm:flex-row">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>

                <button
                  type="submit"
                  disabled={saving || !selectedInvoice}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <Plus size={16} />
                  )}
                  {saving ? "Creating..." : "Create Draft"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
