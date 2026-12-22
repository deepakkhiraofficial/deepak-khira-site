"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  RefreshCw,
  Eye,
  FileText,
  IndianRupee,
  CalendarDays,
  AlertCircle,
} from "lucide-react";

type DebitNote = {
  _id: string;
  debitNoteNumber: string;
  debitNoteDate: string;
  invoiceId: string;
  invoiceNumber: string;
  customerSnapshot?: {
    customerName?: string;
    name?: string;
    companyName?: string;
  };
  reason?: string;
  grandTotal: number;
  status: "DRAFT" | "ISSUED" | "CANCELLED";
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (value: string) => {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusStyle = (status: string) => {
  switch (status) {
    case "ISSUED":
      return "bg-green-100 text-green-700";
    case "DRAFT":
      return "bg-yellow-100 text-yellow-700";
    case "CANCELLED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

export default function DebitNotesPage() {
  const router = useRouter();

  const [debitNotes, setDebitNotes] = useState<DebitNote[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDebitNotes = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(pagination.page),
        limit: String(pagination.limit),
      });

      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);

      const response = await fetch(
        `/api/admin/billing/debit-notes?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch Debit Notes.");
      }

      setDebitNotes(result.data?.debitNotes || []);
      setPagination((previous) => ({
        ...previous,
        ...(result.data?.pagination || {}),
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Debit Notes."
      );
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, search, status]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDebitNotes();
    }, 300);

    return () => clearTimeout(timer);
  }, [fetchDebitNotes]);

  const handleSearch = (value: string) => {
    setSearch(value);
    setPagination((previous) => ({ ...previous, page: 1 }));
  };

  const handleStatus = (value: string) => {
    setStatus(value);
    setPagination((previous) => ({ ...previous, page: 1 }));
  };

  const totalAmount = debitNotes.reduce(
    (sum, note) => sum + Number(note.grandTotal || 0),
    0
  );

  const getCustomerName = (note: DebitNote) =>
    note.customerSnapshot?.companyName ||
    note.customerSnapshot?.customerName ||
    note.customerSnapshot?.name ||
    "Customer";

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Debit Notes</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage debit notes and customer billing adjustments.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={fetchDebitNotes}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            onClick={() => router.push("/admin/distributor/debit-notes/new")}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={17} />
            Create Debit Note
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <FileText size={18} />
            Total Debit Notes
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {pagination.total}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <IndianRupee size={18} />
            Current Page Amount
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {money(totalAmount)}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <CalendarDays size={18} />
            Current Page
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {pagination.page} / {pagination.totalPages || 1}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border bg-white p-4 shadow-sm sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            value={search}
            onChange={(event) => handleSearch(event.target.value)}
            placeholder="Search debit note, invoice..."
            className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={status}
          onChange={(event) => handleStatus(event.target.value)}
          className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500"
        >
          <option value="">All Status</option>
          <option value="DRAFT">Draft</option>
          <option value="ISSUED">Issued</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Unable to load Debit Notes</p>
            <p className="mt-1 text-sm">{error}</p>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="font-semibold text-gray-900">Debit Note Records</h2>
          <span className="text-xs text-gray-500">
            {pagination.total} records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4">Debit Note</th>
                <th className="px-5 py-4">Invoice</th>
                <th className="px-5 py-4">Customer</th>
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4">Amount</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <div className="flex items-center justify-center gap-2 text-gray-500">
                      <RefreshCw size={17} className="animate-spin" />
                      Loading Debit Notes...
                    </div>
                  </td>
                </tr>
              ) : debitNotes.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-gray-500"
                  >
                    No Debit Notes found.
                  </td>
                </tr>
              ) : (
                debitNotes.map((note) => (
                  <tr key={note._id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">
                        {note.debitNoteNumber || "—"}
                      </p>
                    </td>

                    <td className="px-5 py-4">{note.invoiceNumber || "—"}</td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-800">
                        {getCustomerName(note)}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      {formatDate(note.debitNoteDate)}
                    </td>

                    <td className="px-5 py-4 font-semibold text-gray-900">
                      {money(note.grandTotal)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(
                          note.status
                        )}`}
                      >
                        {note.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() =>
                          router.push(`/admin/distributor/debit-notes/${note._id}`)
                        }
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100"
                      >
                        <Eye size={15} />
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col justify-between gap-3 border-t px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-xs text-gray-500">
            Showing {debitNotes.length} of {pagination.total} records
          </p>

          <div className="flex items-center gap-2">
            <button
              disabled={pagination.page <= 1 || loading}
              onClick={() =>
                setPagination((previous) => ({
                  ...previous,
                  page: previous.page - 1,
                }))
              }
              className="rounded-lg border px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <span className="text-xs text-gray-600">
              Page {pagination.page} of {pagination.totalPages || 1}
            </span>

            <button
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() =>
                setPagination((previous) => ({
                  ...previous,
                  page: previous.page + 1,
                }))
              }
              className="rounded-lg border px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
