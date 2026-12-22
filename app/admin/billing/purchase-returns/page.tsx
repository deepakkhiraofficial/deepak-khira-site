"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Eye,
  FileText,
  IndianRupee,
  Package,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  CalendarDays,
} from "lucide-react";

interface PurchaseReturn {
  _id: string;
  returnNumber: string;
  supplierCreditNoteNumber?: string;
  returnDate: string;
  supplier?: {
    supplierName?: string;
    companyName?: string;
    gstin?: string;
  };
  purchaseId?:
    | {
        _id?: string;
        purchaseNumber?: string;
        supplierInvoiceNumber?: string;
      }
    | string;
  items?: Array<{
    productName: string;
    quantity: number;
    unit?: string;
  }>;
  taxableValue: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalTax: number;
  grandTotal: number;
  returnStatus: "COMPLETED" | "CANCELLED";
  createdAt: string;
}

interface ApiResponse {
  success: boolean;
  message?: string;
  data?: {
    returns: PurchaseReturn[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

const currency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (value?: string) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function StatusBadge({ status }: { status: string }) {
  const isCompleted = status === "COMPLETED";

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        isCompleted ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
      }`}
    >
      {status}
    </span>
  );
}

export default function PurchaseReturnsPage() {
  const [returns, setReturns] = useState<PurchaseReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const fetchReturns = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
      });

      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const response = await fetch(
        `/api/admin/billing/purchase-returns?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch purchase returns.");
      }

      setReturns(result.data?.returns || []);
      setTotal(result.data?.total || 0);
      setTotalPages(result.data?.totalPages || 1);
    } catch (err) {
      setReturns([]);
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [page, search, status, from, to]);

  useEffect(() => {
    const timer = setTimeout(fetchReturns, 300);
    return () => clearTimeout(timer);
  }, [fetchReturns]);

  const resetFilters = () => {
    setSearch("");
    setStatus("");
    setFrom("");
    setTo("");
    setPage(1);
  };

  const currentPageAmount = returns.reduce(
    (sum, item) => sum + Number(item.grandTotal || 0),
    0
  );

  const currentPageQuantity = returns.reduce(
    (sum, item) =>
      sum +
      (item.items || []).reduce(
        (itemSum, product) => itemSum + Number(product.quantity || 0),
        0
      ),
    0
  );

  const getSupplierName = (item: PurchaseReturn) =>
    item.supplier?.supplierName ||
    item.supplier?.companyName ||
    "Unknown Supplier";

  const getPurchaseNumber = (item: PurchaseReturn) =>
    typeof item.purchaseId === "object"
      ? item.purchaseId?.purchaseNumber || "-"
      : "-";

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Link href="/admin/distributor" className="hover:text-blue-600">
              Billing
            </Link>
            <span>/</span>
            <Link
              href="/admin/distributor/purchases"
              className="hover:text-blue-600"
            >
              Purchases
            </Link>
            <span>/</span>
            <span>Purchase Returns</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold text-gray-900">
            Purchase Returns
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Manage supplier purchase returns, GST adjustments and return notes.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchReturns}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Return Records</p>
              <h2 className="mt-2 text-2xl font-bold text-gray-900">{total}</h2>
            </div>
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <FileText size={24} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">
                Current Page Return Amount
              </p>
              <h2 className="mt-2 text-xl font-bold text-green-700">
                {currency(currentPageAmount)}
              </h2>
            </div>
            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <IndianRupee size={24} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Current Page Returned Qty</p>
              <h2 className="mt-2 text-2xl font-bold text-gray-900">
                {currentPageQuantity}
              </h2>
            </div>
            <div className="rounded-xl bg-purple-50 p-3 text-purple-600">
              <Package size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* FILTERS */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search return, purchase or supplier..."
              className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="">All Return Status</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            aria-label="From date"
            className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          />

          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            aria-label="To date"
            className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-blue-600"
          >
            <RotateCcw size={15} />
            Reset Filters
          </button>
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* TABLE */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-gray-900">
              All Purchase Returns
            </h2>
            <p className="mt-1 text-xs text-gray-500">{total} records found</p>
          </div>
          <RotateCcw size={21} className="text-gray-400" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4">Return Details</th>
                <th className="px-5 py-4">Purchase Bill</th>
                <th className="px-5 py-4">Supplier</th>
                <th className="px-5 py-4">Return Date</th>
                <th className="px-5 py-4">Items</th>
                <th className="px-5 py-4 text-right">Return Amount</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center">
                    <RefreshCw
                      size={25}
                      className="mx-auto animate-spin text-blue-600"
                    />
                    <p className="mt-3 text-gray-500">
                      Loading purchase returns...
                    </p>
                  </td>
                </tr>
              ) : returns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center">
                    <CalendarDays size={36} className="mx-auto text-gray-300" />
                    <p className="mt-3 font-medium text-gray-700">
                      No purchase returns found
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      Purchase returns will appear here after they are created.
                    </p>
                    <Link
                      href="/admin/distributor/purchases"
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      <Package size={16} />
                      View Purchases
                    </Link>
                  </td>
                </tr>
              ) : (
                returns.map((item) => (
                  <tr key={item._id} className="transition hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">
                        {item.returnNumber}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Credit Note: {item.supplierCreditNoteNumber || "-"}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-800">
                        {getPurchaseNumber(item)}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-800">
                        {getSupplierName(item)}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        GSTIN: {item.supplier?.gstin || "N/A"}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-gray-600">
                      {formatDate(item.returnDate)}
                    </td>

                    <td className="px-5 py-4 text-gray-700">
                      {item.items?.length || 0} lines
                      <p className="mt-1 text-xs text-gray-500">
                        {(item.items || []).reduce(
                          (sum, product) => sum + Number(product.quantity || 0),
                          0
                        )}{" "}
                        units
                      </p>
                    </td>

                    <td className="px-5 py-4 text-right font-semibold text-gray-900">
                      {currency(item.grandTotal)}
                    </td>

                    <td className="px-5 py-4">
                      <StatusBadge status={item.returnStatus} />
                    </td>

                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/admin/distributor/purchase-returns/${item._id}`}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:border-blue-500 hover:text-blue-600"
                      >
                        <Eye size={15} />
                        View
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-gray-500">
            Page {page} of {totalPages}
          </p>

          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage((prev) => prev - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Previous
            </button>

            <button
              disabled={page >= totalPages || loading}
              onClick={() => setPage((prev) => prev + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
