"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  RefreshCw,
  Eye,
  ShoppingCart,
  FileText,
  IndianRupee,
  ChevronLeft,
  ChevronRight,
  Package,
  Trash2,
} from "lucide-react";

// ==================== TYPES ====================

interface Purchase {
  _id: string;
  purchaseNumber: string;

  supplier?: {
    supplierName?: string;
    companyName?: string;
    gstin?: string;
    phone?: string;
    email?: string;
  };

  // Backward compatibility
  supplierName?: string;

  supplierInvoiceNumber?: string;
  purchaseDate: string;
  dueDate?: string;

  grandTotal: number;
  amountPaid: number;
  balanceDue: number;

  purchaseStatus: "DRAFT" | "RECEIVED" | "CANCELLED";
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";

  items?: Array<{
    productName: string;
    quantity: number;
  }>;
}

interface PurchaseResponse {
  success: boolean;
  message?: string;

  data?: {
    purchases: Purchase[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };

  // Supports APIs returning pagination at root level
  purchases?: Purchase[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

// ==================== HELPERS ====================

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

const formatDate = (date?: string) => {
  if (!date) return "-";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "-";

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: "bg-gray-100 text-gray-700",
    RECEIVED: "bg-green-100 text-green-700",
    CANCELLED: "bg-red-100 text-red-700",
    UNPAID: "bg-red-100 text-red-700",
    PARTIAL: "bg-yellow-100 text-yellow-800",
    PAID: "bg-green-100 text-green-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        styles[status] || "bg-gray-100 text-gray-700"
      }`}
    >
      {status}
    </span>
  );
}

// ==================== MAIN PAGE ====================

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [purchaseStatus, setPurchaseStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // ==================== FETCH PURCHASES ====================

  const fetchPurchases = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
      });

      if (search.trim()) {
        params.set("search", search.trim());
      }

      if (purchaseStatus) {
        params.set("status", purchaseStatus);
      }

      if (paymentStatus) {
        params.set("paymentStatus", paymentStatus);
      }

      const response = await fetch(
        `/api/admin/billing/purchases?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result: PurchaseResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch purchases.");
      }

      const responseData = result.data || result;

      setPurchases(responseData.purchases || []);
      setTotal(responseData.total || 0);
      setTotalPages(responseData.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");

      setPurchases([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, purchaseStatus, paymentStatus]);



  // delete purchase draft

  const handleDeletePurchase = async (purchase: Purchase) => {
    if (purchase.purchaseStatus !== "DRAFT") {
      alert("Only Draft Purchase Bills can be deleted.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${purchase.purchaseNumber}?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(purchase._id);
      setError("");

      const response = await fetch(
        `/api/admin/billing/purchases/${purchase._id}/delete`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete purchase bill.");
      }

      await fetchPurchases();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Purchase deletion failed."
      );
    } finally {
      setDeletingId(null);
    }
  };

  // ==================== AUTO FETCH ====================

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPurchases();
    }, 300);

    return () => clearTimeout(timer);
  }, [fetchPurchases]);

  // ==================== FILTER HANDLER ====================

  const handleFilterChange = (
    setter: (value: string) => void,
    value: string
  ) => {
    setter(value);
    setPage(1);
  };

  // ==================== SUMMARY ====================

  const totalPurchaseAmount = purchases.reduce(
    (sum, purchase) => sum + Number(purchase.grandTotal || 0),
    0
  );

  const totalOutstanding = purchases.reduce(
    (sum, purchase) => sum + Number(purchase.balanceDue || 0),
    0
  );

  // ==================== SUPPLIER NAME ====================

  const getSupplierName = (purchase: Purchase) => {
    return (
      purchase.supplier?.supplierName ||
      purchase.supplier?.companyName ||
      purchase.supplierName ||
      "Unknown Supplier"
    );
  };

  // ==================== UI ====================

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
            <span>Purchases</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold text-gray-900">
            Purchase Bills
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Manage supplier purchases, bills, payments and stock.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchPurchases}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <Link
            href="/admin/distributor/purchases/new"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus size={18} />
            New Purchase
          </Link>
        </div>
      </div>

      {/* SUMMARY CARDS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* TOTAL BILLS */}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Purchase Bills</p>

              <h2 className="mt-2 text-2xl font-bold text-gray-900">{total}</h2>
            </div>

            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <ShoppingCart size={24} />
            </div>
          </div>
        </div>

        {/* PURCHASE VALUE */}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">
                Current Page Purchase Value
              </p>

              <h2 className="mt-2 text-xl font-bold text-gray-900">
                {formatCurrency(totalPurchaseAmount)}
              </h2>
            </div>

            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <IndianRupee size={24} />
            </div>
          </div>
        </div>

        {/* OUTSTANDING */}

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Current Page Outstanding</p>

              <h2 className="mt-2 text-xl font-bold text-red-600">
                {formatCurrency(totalOutstanding)}
              </h2>
            </div>

            <div className="rounded-xl bg-red-50 p-3 text-red-600">
              <FileText size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH AND FILTERS */}

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {/* SEARCH */}

          <div className="relative lg:col-span-2">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={search}
              onChange={(e) => handleFilterChange(setSearch, e.target.value)}
              placeholder="Search purchase number or supplier..."
              className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* PURCHASE STATUS */}

          <select
            value={purchaseStatus}
            onChange={(e) =>
              handleFilterChange(setPurchaseStatus, e.target.value)
            }
            className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="">All Purchase Status</option>
            <option value="DRAFT">Draft</option>
            <option value="RECEIVED">Received</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          {/* PAYMENT STATUS */}

          <select
            value={paymentStatus}
            onChange={(e) =>
              handleFilterChange(setPaymentStatus, e.target.value)
            }
            className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="">All Payment Status</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIAL">Partial</option>
            <option value="PAID">Paid</option>
          </select>
        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* PURCHASE TABLE */}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {/* TABLE HEADER */}

        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-gray-900">All Purchase Bills</h2>

            <p className="mt-1 text-xs text-gray-500">{total} records found</p>
          </div>

          <Package size={21} className="text-gray-400" />
        </div>

        {/* TABLE */}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4">Purchase Details</th>

                <th className="px-5 py-4">Supplier</th>

                <th className="px-5 py-4">Purchase Date</th>

                <th className="px-5 py-4">Total Amount</th>

                <th className="px-5 py-4">Paid</th>

                <th className="px-5 py-4">Balance</th>

                <th className="px-5 py-4">Purchase Status</th>

                <th className="px-5 py-4">Payment</th>

                <th className="px-5 py-4 text-right">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {/* LOADING */}

              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-16 text-center">
                    <RefreshCw
                      size={25}
                      className="mx-auto animate-spin text-blue-600"
                    />

                    <p className="mt-3 text-gray-500">
                      Loading purchase bills...
                    </p>
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                /* EMPTY STATE */

                <tr>
                  <td colSpan={9} className="px-5 py-16 text-center">
                    <ShoppingCart size={35} className="mx-auto text-gray-300" />

                    <p className="mt-3 font-medium text-gray-700">
                      No purchase bills found
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      Create your first purchase bill to get started.
                    </p>

                    <Link
                      href="/admin/distributor/purchases/new"
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
                    >
                      <Plus size={16} />
                      Create Purchase
                    </Link>
                  </td>
                </tr>
              ) : (
                /* PURCHASE RECORDS */

                purchases.map((purchase) => (
                  <tr
                    key={purchase._id}
                    className="transition hover:bg-gray-50"
                  >
                    {/* PURCHASE DETAILS */}

                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">
                        {purchase.purchaseNumber}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {purchase.supplierInvoiceNumber ||
                          "No supplier invoice"}
                      </p>
                    </td>

                    {/* SUPPLIER DETAILS */}

                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-800">
                        {getSupplierName(purchase)}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        GSTIN: {purchase.supplier?.gstin || "N/A"}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {purchase.items?.length || 0} items
                      </p>
                    </td>

                    {/* DATE */}

                    <td className="px-5 py-4 text-gray-600">
                      {formatDate(purchase.purchaseDate)}
                    </td>

                    {/* GRAND TOTAL */}

                    <td className="px-5 py-4 font-semibold text-gray-900">
                      {formatCurrency(purchase.grandTotal)}
                    </td>

                    {/* PAID */}

                    <td className="px-5 py-4 text-green-700">
                      {formatCurrency(purchase.amountPaid)}
                    </td>

                    {/* BALANCE */}

                    <td className="px-5 py-4 font-semibold text-red-600">
                      {formatCurrency(purchase.balanceDue)}
                    </td>

                    {/* PURCHASE STATUS */}

                    <td className="px-5 py-4">
                      <StatusBadge status={purchase.purchaseStatus} />
                    </td>

                    {/* PAYMENT STATUS */}

                    <td className="px-5 py-4">
                      <StatusBadge status={purchase.paymentStatus} />
                    </td>

                    {/* ACTION */}

                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          href={`/admin/distributor/purchases/${purchase._id}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-700 hover:border-blue-500 hover:text-blue-600"
                        >
                          <Eye size={15} />
                          View
                        </Link>

                        {purchase.purchaseStatus === "DRAFT" && (
                          <button
                            type="button"
                            onClick={() => handleDeletePurchase(purchase)}
                            disabled={deletingId === purchase._id}
                            title="Delete Draft Purchase"
                            className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === purchase._id ? (
                              <RefreshCw size={14} className="animate-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                            {deletingId === purchase._id
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        )}
                      </div>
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
