"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Printer,
  RefreshCw,
  FileText,
  Package,
  Building2,
  CalendarDays,
  Receipt,
  CheckCircle2,
  Ban,
  AlertTriangle,
  XCircle,
} from "lucide-react";

type PurchaseReturn = {
  _id: string;
  returnNumber: string;
  supplierCreditNoteNumber?: string;
  returnDate: string;
  returnStatus: "COMPLETED" | "CANCELLED";
  supplier?: {
    supplierName?: string;
    companyName?: string;
    gstin?: string;
    phone?: string;
    email?: string;
    billingAddress?: string;
    city?: string;
    state?: string;
    stateCode?: string;
    pincode?: string;
  };
  supplierId?: any;
  purchaseId?: any;
  placeOfSupply?: {
    state?: string;
    stateCode?: string;
  };
  supplyType?: string;
  items: any[];
  subtotal: number;
  totalDiscount: number;
  taxableValue: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalTax: number;
  otherCharges: number;
  roundOff: number;
  grandTotal: number;
  notes?: string;
  cancellationReason?: string;
  createdAt?: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value?: string) => {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

export default function PurchaseReturnDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [data, setData] = useState<PurchaseReturn | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [cancelSuccess, setCancelSuccess] = useState("");

  const fetchDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `/api/admin/billing/purchase-returns/${id}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch details.");
      }

      setData(result.data);
    } catch (err: any) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) fetchDetails();
  }, [id, fetchDetails]);

  const handlePrint = () => {
    window.print();
  };

  const handleCancelReturn = async () => {
    if (cancellationReason.trim().length < 5) {
      setCancelError("Cancellation reason must be at least 5 characters.");
      return;
    }

    try {
      setCancelling(true);
      setCancelError("");

      const response = await fetch(
        `/api/admin/billing/purchase-returns/${id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            cancellationReason: cancellationReason.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Cancellation failed.");
      }

      setShowCancelModal(false);
      setCancellationReason("");
      setCancelSuccess("Purchase Return cancelled successfully.");

      await fetchDetails();
    } catch (error: any) {
      setCancelError(error.message || "Something went wrong.");
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-gray-50">
        <div className="flex items-center gap-3 text-blue-600">
          <RefreshCw className="animate-spin" size={22} />
          <span className="font-medium">Loading purchase return...</span>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="mx-auto max-w-3xl rounded-xl border border-red-200 bg-white p-8">
          <XCircle className="mb-3 text-red-500" size={32} />
          <h2 className="text-xl font-bold text-gray-900">
            Unable to Load Purchase Return
          </h2>
          <p className="mt-2 text-sm text-red-600">
            {error || "Purchase Return not found."}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={fetchDetails}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Try Again
            </button>
            <Link
              href="/admin/distributor/purchase-returns"
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700"
            >
              Back to Returns
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const purchase =
    data.purchaseId && typeof data.purchaseId === "object"
      ? data.purchaseId
      : null;

  const supplier =
    data.supplier ||
    (data.supplierId && typeof data.supplierId === "object"
      ? data.supplierId
      : {});

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <style jsx global>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }

          body {
            background: white !important;
          }

          body * {
            visibility: hidden;
          }

          #purchase-return-print,
          #purchase-return-print * {
            visibility: visible;
          }

          #purchase-return-print {
            position: absolute;
            inset: 0;
            width: 100%;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
          }

          .no-print {
            display: none !important;
          }

          .print-break {
            break-inside: avoid;
          }
        }
      `}</style>

      <div className="mx-auto max-w-6xl">
        {/* Header Actions */}
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/distributor/purchase-returns"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100"
          >
            <ArrowLeft size={17} />
            Back to Purchase Returns
          </Link>

          <div className="flex gap-2">
            <button
              onClick={fetchDetails}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            {data.returnStatus === "COMPLETED" && (
              <button
                onClick={() => {
                  setCancelError("");
                  setCancellationReason("");
                  setShowCancelModal(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <Ban size={17} />
                Cancel Return
              </button>
            )}

            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Printer size={17} />
              Print Return
            </button>
          </div>
        </div>

        <div
          id="purchase-return-print"
          className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm md:p-8"
        >
          {/* Document Header */}
          <div className="print-break flex flex-wrap items-start justify-between gap-5 border-b border-gray-200 pb-6">
            <div>
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <FileText size={26} />
              </div>

              <h1 className="text-2xl font-bold text-gray-900">
                Purchase Return Note
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Supplier Return Voucher
              </p>
            </div>

            <div className="min-w-[220px] text-left sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Return Number
              </p>
              <h2 className="mt-1 text-xl font-bold text-blue-700">
                {data.returnNumber}
              </h2>

              <div className="mt-3 flex items-center gap-2 sm:justify-end">
                {data.returnStatus === "COMPLETED" ? (
                  <>
                    <CheckCircle2 size={16} className="text-green-600" />
                    <span className="text-sm font-semibold text-green-700">
                      Completed
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle size={16} className="text-red-600" />
                    <span className="text-sm font-semibold text-red-700">
                      Cancelled
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Return Information */}
          <div className="print-break mt-6 grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-gray-200 p-4">
              <div className="mb-2 flex items-center gap-2 text-gray-500">
                <CalendarDays size={17} />
                <span className="text-xs font-semibold uppercase">
                  Return Date
                </span>
              </div>
              <p className="font-semibold text-gray-900">
                {formatDate(data.returnDate)}
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 p-4">
              <div className="mb-2 flex items-center gap-2 text-gray-500">
                <Receipt size={17} />
                <span className="text-xs font-semibold uppercase">
                  Supplier Credit Note
                </span>
              </div>
              <p className="font-semibold text-gray-900">
                {data.supplierCreditNoteNumber || "Not Provided"}
              </p>
            </div>

            <div className="rounded-lg border border-gray-200 p-4">
              <div className="mb-2 flex items-center gap-2 text-gray-500">
                <Package size={17} />
                <span className="text-xs font-semibold uppercase">
                  Original Purchase
                </span>
              </div>
              {purchase?._id ? (
                <Link
                  href={`/admin/distributor/purchases/${purchase._id}`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  {purchase.purchaseNumber || "View Purchase"}
                </Link>
              ) : (
                <p className="font-semibold text-gray-900">
                  {purchase?.purchaseNumber || "—"}
                </p>
              )}
              {purchase?.supplierInvoiceNumber && (
                <p className="mt-1 text-xs text-gray-500">
                  Supplier Invoice: {purchase.supplierInvoiceNumber}
                </p>
              )}
            </div>
          </div>

          {/* Supplier Details */}
          <div className="print-break mt-7">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-gray-900">
              <Building2 size={19} className="text-blue-600" />
              Supplier Details
            </h3>

            <div className="rounded-lg border border-gray-200 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-gray-500">Supplier Name</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {supplier?.supplierName || "—"}
                  </p>
                  {supplier?.companyName && (
                    <p className="text-sm text-gray-600">
                      {supplier.companyName}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-xs text-gray-500">GSTIN</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {supplier?.gstin || "Unregistered / Not Provided"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Phone / Email</p>
                  <p className="mt-1 text-sm text-gray-800">
                    {supplier?.phone || "—"}
                  </p>
                  <p className="text-sm text-gray-600">
                    {supplier?.email || ""}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Address</p>
                  <p className="mt-1 text-sm text-gray-800">
                    {[
                      supplier?.billingAddress,
                      supplier?.city,
                      supplier?.state,
                      supplier?.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Returned Items */}
          <div className="print-break mt-7">
            <h3 className="mb-3 text-base font-bold text-gray-900">
              Returned Products
            </h3>

            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-3 py-3">#</th>
                    <th className="px-3 py-3">Product</th>
                    <th className="px-3 py-3">HSN / SKU</th>
                    <th className="px-3 py-3 text-right">Qty</th>
                    <th className="px-3 py-3 text-right">Rate</th>
                    <th className="px-3 py-3 text-right">Taxable</th>
                    <th className="px-3 py-3 text-right">GST</th>
                    <th className="px-3 py-3 text-right">Line Total</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {data.items?.map((item, index) => (
                    <tr key={item._id || index}>
                      <td className="px-3 py-3 text-gray-500">{index + 1}</td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-gray-900">
                          {item.productName || item.productId?.name || "—"}
                        </p>
                        <p className="text-xs text-gray-500">
                          Unit: {item.unit || "PCS"}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-gray-600">
                        <p>{item.hsnSacCode || "—"}</p>
                        <p className="text-xs">
                          {item.sku || item.productId?.sku || "—"}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right">
                        {Number(item.quantity || 0)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {money(item.rate)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {money(item.taxableValue)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {Number(item.gstRate || 0)}%
                        <p className="text-xs text-gray-500">
                          {money(item.totalTax)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-gray-900">
                        {money(item.lineTotal)}
                      </td>
                    </tr>
                  ))}

                  {!data.items?.length && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-8 text-center text-gray-500"
                      >
                        No return items found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* GST and Amount Summary */}
          <div className="print-break mt-7 flex flex-col gap-6 md:flex-row md:justify-between">
            <div className="w-full md:max-w-sm">
              <h3 className="mb-3 text-base font-bold text-gray-900">
                Supply Information
              </h3>
              <div className="rounded-lg border border-gray-200 p-4 text-sm">
                <div className="flex justify-between gap-3 py-1">
                  <span className="text-gray-500">Place of Supply</span>
                  <span className="font-medium text-gray-900">
                    {data.placeOfSupply?.state || "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-1">
                  <span className="text-gray-500">State Code</span>
                  <span className="font-medium text-gray-900">
                    {data.placeOfSupply?.stateCode || "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-1">
                  <span className="text-gray-500">Supply Type</span>
                  <span className="font-medium text-gray-900">
                    {data.supplyType?.replace("_", " ") || "—"}
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full md:max-w-sm">
              <h3 className="mb-3 text-base font-bold text-gray-900">
                Return Amount Summary
              </h3>

              <div className="rounded-lg border border-gray-200 p-4 text-sm">
                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-medium">{money(data.subtotal)}</span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">Discount</span>
                  <span className="font-medium">
                    - {money(data.totalDiscount)}
                  </span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">Taxable Value</span>
                  <span className="font-medium">
                    {money(data.taxableValue)}
                  </span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">CGST</span>
                  <span className="font-medium">{money(data.totalCgst)}</span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">SGST</span>
                  <span className="font-medium">{money(data.totalSgst)}</span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">IGST</span>
                  <span className="font-medium">{money(data.totalIgst)}</span>
                </div>

                <div className="flex justify-between border-t border-gray-200 py-2">
                  <span className="font-medium text-gray-700">Total GST</span>
                  <span className="font-semibold">{money(data.totalTax)}</span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">Other Charges</span>
                  <span className="font-medium">
                    {money(data.otherCharges)}
                  </span>
                </div>

                <div className="flex justify-between py-1.5">
                  <span className="text-gray-600">Round Off</span>
                  <span className="font-medium">{money(data.roundOff)}</span>
                </div>

                <div className="mt-2 flex justify-between border-t-2 border-gray-300 pt-3">
                  <span className="text-base font-bold text-gray-900">
                    Grand Total
                  </span>
                  <span className="text-lg font-bold text-blue-700">
                    {money(data.grandTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Notes */}
          {data.notes && (
            <div className="print-break mt-7 rounded-lg border border-gray-200 p-4">
              <h3 className="mb-2 font-bold text-gray-900">Notes</h3>
              <p className="whitespace-pre-wrap text-sm text-gray-600">
                {data.notes}
              </p>
            </div>
          )}

          {data.returnStatus === "CANCELLED" && (
            <div className="print-break mt-5 rounded-lg border border-red-200 bg-red-50 p-4">
              <h3 className="font-bold text-red-700">Cancellation Reason</h3>
              <p className="mt-1 text-sm text-red-600">
                {data.cancellationReason || "No reason provided."}
              </p>
            </div>
          )}

          <div className="mt-10 border-t border-gray-200 pt-4 text-center text-xs text-gray-500">
            This document is a Purchase Return Note / Supplier Return Voucher.
          </div>
        </div>
      </div>

      {cancelSuccess && (
        <div className="no-print fixed right-5 top-5 z-50 flex items-center gap-2 rounded-lg bg-green-600 px-5 py-3 text-sm font-semibold text-white shadow-lg">
          <CheckCircle2 size={18} />
          {cancelSuccess}
          <button onClick={() => setCancelSuccess("")} className="ml-2">
            ×
          </button>
        </div>
      )}

      {showCancelModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertTriangle size={25} />
            </div>

            <h2 className="text-xl font-bold text-gray-900">
              Cancel Purchase Return?
            </h2>

            <p className="mt-2 text-sm text-gray-500">
              Are you sure you want to cancel return{" "}
              <strong>{data.returnNumber}</strong>? Product stock and supplier
              ledger will be reversed.
            </p>

            <label className="mt-5 block text-sm font-semibold text-gray-700">
              Cancellation Reason *
            </label>

            <textarea
              value={cancellationReason}
              onChange={(e) => {
                setCancellationReason(e.target.value);
                setCancelError("");
              }}
              rows={3}
              placeholder="Enter reason for cancellation..."
              className="mt-2 w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            {cancelError && (
              <p className="mt-2 text-sm text-red-600">{cancelError}</p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                disabled={cancelling}
                onClick={() => setShowCancelModal(false)}
                className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Close
              </button>

              <button
                disabled={cancelling || cancellationReason.trim().length < 5}
                onClick={handleCancelReturn}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cancelling && <RefreshCw size={16} className="animate-spin" />}
                {cancelling ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
