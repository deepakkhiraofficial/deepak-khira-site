"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  RefreshCw,
  Printer,
  FileText,
  CheckCircle,
  AlertCircle,
  User,
  Package,
  IndianRupee,
} from "lucide-react";

type CreditNoteItem = {
  invoiceItemIndex: number;
  productId?: string | null;
  name?: string;
  productType?: string;
  hsnSacCode?: string;
  quantity: number;
  unit?: string;
  rate?: number;
  discount?: number;
  gstRate?: number;
  taxableValue?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalAmount?: number;
  taxType?: string;
  restock?: boolean;
};

type CreditNote = {
  _id: string;
  creditNoteNumber: string;
  creditNoteDate: string;
  invoiceId: string;
  invoiceNumber: string;
  customerSnapshot?: {
    name?: string;
    companyName?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    billingAddress?: Record<string, string>;
    address?: Record<string, string>;
  };
  sellerSnapshot?: Record<string, any>;
  reason: string;
  reasonDescription?: string;
  items: CreditNoteItem[];
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  roundOff?: number;
  grandTotal: number;
  status: string;
  notes?: string;
  placeOfSupply?: string;
  stateCode?: string;
  supplyType?: string;
};

const money = (value?: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (value?: string) => {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusStyle = (status?: string) => {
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

export default function CreditNoteDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const creditNoteId = params.id as string;

  const [creditNote, setCreditNote] = useState<CreditNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fetchCreditNote = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `/api/admin/billing/credit-notes/${creditNoteId}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Credit Note fetch failed.");
      }

      setCreditNote(result.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Credit Note."
      );
    } finally {
      setLoading(false);
    }
  }, [creditNoteId]);

  useEffect(() => {
    if (creditNoteId) {
      fetchCreditNote();
    }
  }, [creditNoteId, fetchCreditNote]);

  const handleIssue = async () => {
    if (!creditNote || creditNote.status !== "DRAFT") return;

    const confirmed = window.confirm(
      `Are you sure you want to issue Credit Note ${creditNote.creditNoteNumber}? This action will update the related billing records.`
    );

    if (!confirmed) return;

    try {
      setIssuing(true);
      setError("");
      setMessage("");

      const response = await fetch(
        `/api/admin/billing/credit-notes/${creditNoteId}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "ISSUE",
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to issue Credit Note.");
      }

      setMessage(result.message || "Credit Note issued successfully.");
      await fetchCreditNote();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to issue Credit Note."
      );
    } finally {
      setIssuing(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const customer = creditNote?.customerSnapshot;
  const customerName = customer?.companyName || customer?.name || "Customer";

  const customerAddress = customer?.billingAddress || customer?.address || {};

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-gray-600">
          <RefreshCw className="h-5 w-5 animate-spin" />
          Loading Credit Note...
        </div>
      </div>
    );
  }

  if (error && !creditNote) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <button
          onClick={() => router.back()}
          className="mb-5 flex items-center gap-2 text-sm text-gray-600 hover:text-black"
        >
          <ArrowLeft size={18} />
          Go Back
        </button>

        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle size={20} />
            Unable to load Credit Note
          </div>
          <p className="mt-2 text-sm">{error}</p>

          <button
            onClick={fetchCreditNote}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!creditNote) return null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <button
            onClick={() => router.push("/admin/distributor/sales-returns")}
            className="mb-3 flex items-center gap-2 text-sm text-gray-500 hover:text-black"
          >
            <ArrowLeft size={17} />
            Back to Credit Notes
          </button>

          <h1 className="text-2xl font-bold text-gray-900">
            Credit Note Details
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            {creditNote.creditNoteNumber}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchCreditNote}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            onClick={handlePrint}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50"
          >
            <Printer size={16} />
            Print
          </button>

          {creditNote.status === "DRAFT" && (
            <button
              onClick={handleIssue}
              disabled={issuing}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {issuing ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <CheckCircle size={16} />
              )}
              {issuing ? "Issuing..." : "Issue Credit Note"}
            </button>
          )}
        </div>
      </div>

      {/* Feedback */}
      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <FileText size={17} />
            Credit Note Number
          </div>
          <p className="mt-2 break-all font-semibold text-gray-900">
            {creditNote.creditNoteNumber || "—"}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Original Invoice</div>
          <p className="mt-2 font-semibold text-gray-900">
            {creditNote.invoiceNumber || "—"}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Credit Note Date</div>
          <p className="mt-2 font-semibold text-gray-900">
            {formatDate(creditNote.creditNoteDate)}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="text-sm text-gray-500">Status</div>
          <span
            className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(
              creditNote.status
            )}`}
          >
            {creditNote.status}
          </span>
        </div>
      </div>

      {/* Customer and Reason */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <User size={18} />
            Customer Information
          </h2>

          <div className="space-y-3 text-sm">
            <div>
              <p className="text-gray-500">Customer Name</p>
              <p className="font-medium text-gray-900">{customerName}</p>
            </div>

            <div>
              <p className="text-gray-500">Phone</p>
              <p className="font-medium text-gray-900">
                {customer?.phone || "—"}
              </p>
            </div>

            <div>
              <p className="text-gray-500">Email</p>
              <p className="font-medium text-gray-900">
                {customer?.email || "—"}
              </p>
            </div>

            <div>
              <p className="text-gray-500">GSTIN</p>
              <p className="font-medium text-gray-900">
                {customer?.gstin || "—"}
              </p>
            </div>

            <div>
              <p className="text-gray-500">Address</p>
              <p className="font-medium text-gray-900">
                {Object.values(customerAddress).filter(Boolean).join(", ") ||
                  "—"}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <FileText size={18} />
            Credit Note Information
          </h2>

          <div className="space-y-3 text-sm">
            <div>
              <p className="text-gray-500">Reason</p>
              <p className="font-medium text-gray-900">
                {creditNote.reason?.replaceAll("_", " ") || "—"}
              </p>
            </div>

            <div>
              <p className="text-gray-500">Reason Description</p>
              <p className="font-medium text-gray-900">
                {creditNote.reasonDescription || "—"}
              </p>
            </div>

            <div>
              <p className="text-gray-500">Place of Supply</p>
              <p className="font-medium text-gray-900">
                {creditNote.placeOfSupply || "—"}
              </p>
            </div>

            <div>
              <p className="text-gray-500">Supply Type</p>
              <p className="font-medium text-gray-900">
                {creditNote.supplyType || "—"}
              </p>
            </div>

            <div>
              <p className="text-gray-500">Notes</p>
              <p className="font-medium text-gray-900">
                {creditNote.notes || "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Items */}
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b p-5">
          <Package size={19} />
          <h2 className="font-semibold text-gray-900">Returned Items</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">HSN/SAC</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Rate</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">GST</th>
                <th className="px-4 py-3">Taxable Value</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Restock</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {creditNote.items?.length ? (
                creditNote.items.map((item, index) => (
                  <tr key={`${item.invoiceItemIndex}-${index}`}>
                    <td className="px-4 py-4">
                      <p className="font-medium text-gray-900">
                        {item.name ||
                          `Invoice Item ${item.invoiceItemIndex + 1}`}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {item.productType || "—"}
                      </p>
                    </td>

                    <td className="px-4 py-4">{item.hsnSacCode || "—"}</td>

                    <td className="px-4 py-4">
                      {item.quantity} {item.unit || ""}
                    </td>

                    <td className="px-4 py-4">{money(item.rate)}</td>

                    <td className="px-4 py-4">{money(item.discount)}</td>

                    <td className="px-4 py-4">{Number(item.gstRate || 0)}%</td>

                    <td className="px-4 py-4">{money(item.taxableValue)}</td>

                    <td className="px-4 py-4 font-semibold">
                      {money(item.totalAmount)}
                    </td>

                    <td className="px-4 py-4">
                      {item.restock ? (
                        <span className="text-green-700">Yes</span>
                      ) : (
                        <span className="text-gray-500">No</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    No items found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Amount Summary */}
      <div className="flex justify-end">
        <div className="w-full max-w-md rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-gray-900">
            <IndianRupee size={18} />
            GST & Amount Summary
          </h2>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Subtotal</span>
              <span className="font-medium">{money(creditNote.subtotal)}</span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Total Discount</span>
              <span className="font-medium">
                {money(creditNote.totalDiscount)}
              </span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Taxable Amount</span>
              <span className="font-medium">
                {money(creditNote.taxableAmount)}
              </span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-gray-500">CGST</span>
              <span className="font-medium">{money(creditNote.totalCgst)}</span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-gray-500">SGST</span>
              <span className="font-medium">{money(creditNote.totalSgst)}</span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-gray-500">IGST</span>
              <span className="font-medium">{money(creditNote.totalIgst)}</span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-gray-500">Round Off</span>
              <span className="font-medium">{money(creditNote.roundOff)}</span>
            </div>

            <div className="border-t pt-4">
              <div className="flex items-center justify-between gap-4">
                <span className="font-semibold text-gray-900">Grand Total</span>
                <span className="text-xl font-bold text-blue-700">
                  {money(creditNote.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          button {
            display: none !important;
          }

          .shadow-sm {
            box-shadow: none !important;
          }

          main {
            padding: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}
