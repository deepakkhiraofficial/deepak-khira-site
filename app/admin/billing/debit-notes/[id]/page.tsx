"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  RefreshCw,
  Printer,
  FileText,
  CheckCircle2,
  AlertCircle,
  Building2,
  User,
  CalendarDays,
  IndianRupee,
  Package,
  MapPin,
} from "lucide-react";

type DebitNoteItem = {
  name: string;
  productType?: string;
  hsnSacCode?: string;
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
  taxType?: string;
};

type DebitNote = {
  _id: string;
  debitNoteNumber: string;
  debitNoteDate: string;
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  customerSnapshot?: {
    customerName?: string;
    businessName?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    billingAddress?: any;
    address?: any;
  };
  sellerSnapshot?: {
    businessName?: string;
    legalName?: string;
    gstin?: string;
    phone?: string;
    email?: string;
    address?: any;
  };
  placeOfSupply?: string;
  stateCode?: string;
  supplyType?: string;
  reason: string;
  reasonDescription?: string;
  items: DebitNoteItem[];
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  roundOff: number;
  grandTotal: number;
  status: "DRAFT" | "ISSUED" | "CANCELLED";
  notes?: string;
  cancellationReason?: string;
  createdAt?: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const dateFormat = (date?: string) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const reasonLabels: Record<string, string> = {
  UNDER_BILLING: "Under Billing",
  PRICE_DIFFERENCE: "Price Difference",
  ADDITIONAL_CHARGES: "Additional Charges",
  FREIGHT_CHARGES: "Freight Charges",
  TAX_ADJUSTMENT: "Tax Adjustment",
  OTHER: "Other",
};

function addressText(address: any): string {
  if (!address) return "";

  if (typeof address === "string") return address;

  return [
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.district,
    address.state,
    address.pincode,
    address.country,
  ]
    .filter(Boolean)
    .join(", ");
}

export default function DebitNoteDetailsPage() {
  const params = useParams();
  const router = useRouter();

  const debitNoteId = params.id as string;

  const [debitNote, setDebitNote] = useState<DebitNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [issuing, setIssuing] = useState(false);

  const fetchDebitNote = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `/api/admin/billing/debit-notes/${debitNoteId}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Debit Note load nahi ho saka.");
      }

      setDebitNote(result.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Debit Note."
      );
    } finally {
      setLoading(false);
    }
  }, [debitNoteId]);

  useEffect(() => {
    if (debitNoteId) {
      fetchDebitNote();
    }
  }, [debitNoteId, fetchDebitNote]);

  const handleIssue = async () => {
    if (!debitNote || issuing) return;

    const confirmed = window.confirm(
      `Are you sure you want to ISSUE Debit Note ${debitNote.debitNoteNumber}?\n\nIssuing will update the customer ledger and original invoice balance.`
    );

    if (!confirmed) return;

    try {
      setIssuing(true);
      setActionError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/billing/debit-notes/${debitNoteId}`,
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
        throw new Error(result.message || "Debit Note issue nahi hua.");
      }

      setSuccess(result.message || "Debit Note issued successfully.");

      await fetchDebitNote();
      router.refresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to issue Debit Note."
      );
    } finally {
      setIssuing(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-3 text-slate-500">
        <RefreshCw size={20} className="animate-spin" />
        Loading Debit Note...
      </div>
    );
  }

  if (error || !debitNote) {
    return (
      <div className="mx-auto max-w-3xl py-16">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <AlertCircle size={35} className="mx-auto mb-3 text-red-500" />

          <h2 className="text-lg font-bold text-red-800">
            Debit Note Not Found
          </h2>

          <p className="mt-2 text-sm text-red-700">
            {error || "Debit Note details available nahi hain."}
          </p>

          <div className="mt-5 flex justify-center gap-3">
            <button
              onClick={fetchDebitNote}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white"
            >
              Retry
            </button>

            <Link
              href="/admin/distributor/debit-notes"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700"
            >
              Back to List
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const customerName =
    debitNote.customerSnapshot?.businessName ||
    debitNote.customerSnapshot?.customerName ||
    "Customer";

  const sellerName =
    debitNote.sellerSnapshot?.businessName ||
    debitNote.sellerSnapshot?.legalName ||
    "Business";

  const customerAddress = addressText(
    debitNote.customerSnapshot?.billingAddress ||
      debitNote.customerSnapshot?.address
  );

  const sellerAddress = addressText(debitNote.sellerSnapshot?.address);

  const statusClasses: Record<string, string> = {
    DRAFT: "border-amber-200 bg-amber-50 text-amber-700",
    ISSUED: "border-green-200 bg-green-50 text-green-700",
    CANCELLED: "border-red-200 bg-red-50 text-red-700",
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <Link
            href="/admin/distributor/debit-notes"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Debit Notes
          </Link>

          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            GST Billing / Debit Notes
          </p>

          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            {debitNote.debitNoteNumber}
          </h1>

          <p className="mt-1 text-sm text-slate-500">Debit Note Details</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchDebitNote}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer size={16} />
            Print
          </button>

          {debitNote.status === "DRAFT" && (
            <button
              onClick={handleIssue}
              disabled={issuing}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
            >
              {issuing ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <CheckCircle2 size={16} />
              )}
              {issuing ? "Issuing..." : "Issue Debit Note"}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 print:hidden">
          <AlertCircle size={18} className="shrink-0" />
          {actionError}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-700 print:hidden">
          {success}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-6 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                <FileText size={25} />
              </div>

              <div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  DEBIT NOTE
                </h2>
                <p className="text-sm text-slate-500">
                  {debitNote.debitNoteNumber}
                </p>
              </div>
            </div>
          </div>

          <span
            className={`inline-flex w-fit rounded-full border px-4 py-2 text-xs font-bold ${
              statusClasses[debitNote.status] ||
              "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            {debitNote.status}
          </span>
        </div>

        <div className="grid gap-6 border-b border-slate-200 p-6 md:grid-cols-2">
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Building2 size={17} className="text-blue-600" />
              From
            </div>

            <h3 className="font-bold text-slate-900">{sellerName}</h3>

            {sellerAddress && (
              <p className="mt-2 text-sm text-slate-500">{sellerAddress}</p>
            )}

            {debitNote.sellerSnapshot?.gstin && (
              <p className="mt-2 text-sm text-slate-600">
                GSTIN: {debitNote.sellerSnapshot.gstin}
              </p>
            )}

            {debitNote.sellerSnapshot?.phone && (
              <p className="mt-1 text-sm text-slate-600">
                Phone: {debitNote.sellerSnapshot.phone}
              </p>
            )}

            {debitNote.sellerSnapshot?.email && (
              <p className="mt-1 text-sm text-slate-600">
                Email: {debitNote.sellerSnapshot.email}
              </p>
            )}
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-800">
              <User size={17} className="text-blue-600" />
              Bill To
            </div>

            <h3 className="font-bold text-slate-900">{customerName}</h3>

            {customerAddress && (
              <p className="mt-2 text-sm text-slate-500">{customerAddress}</p>
            )}

            {debitNote.customerSnapshot?.gstin && (
              <p className="mt-2 text-sm text-slate-600">
                GSTIN: {debitNote.customerSnapshot.gstin}
              </p>
            )}

            {debitNote.customerSnapshot?.phone && (
              <p className="mt-1 text-sm text-slate-600">
                Phone: {debitNote.customerSnapshot.phone}
              </p>
            )}

            {debitNote.customerSnapshot?.email && (
              <p className="mt-1 text-sm text-slate-600">
                Email: {debitNote.customerSnapshot.email}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 border-b border-slate-200 bg-slate-50 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <CalendarDays size={14} />
              Debit Note Date
            </p>
            <p className="mt-1 font-bold text-slate-900">
              {dateFormat(debitNote.debitNoteDate)}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Original Invoice</p>
            <Link
              href={`/admin/distributor/invoices/${debitNote.invoiceId}`}
              className="mt-1 inline-block font-bold text-blue-600 hover:underline"
            >
              {debitNote.invoiceNumber}
            </Link>
          </div>

          <div>
            <p className="text-xs text-slate-500">Reason</p>
            <p className="mt-1 font-bold text-slate-900">
              {reasonLabels[debitNote.reason] || debitNote.reason}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Supply Type</p>
            <p className="mt-1 font-bold text-slate-900">
              {debitNote.supplyType === "INTRA_STATE"
                ? "Intra-State"
                : "Inter-State"}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Place of Supply</p>
            <p className="mt-1 font-semibold text-slate-800">
              {debitNote.placeOfSupply || "—"}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">State Code</p>
            <p className="mt-1 font-semibold text-slate-800">
              {debitNote.stateCode || "—"}
            </p>
          </div>

          {debitNote.reasonDescription && (
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Reason Description</p>
              <p className="mt-1 font-semibold text-slate-800">
                {debitNote.reasonDescription}
              </p>
            </div>
          )}
        </div>

        <div className="p-6">
          <h3 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
            <Package size={18} className="text-blue-600" />
            Debit Note Items
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <th className="px-3 py-3">#</th>
                  <th className="px-3 py-3">Item Description</th>
                  <th className="px-3 py-3">HSN/SAC</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-right">Rate</th>
                  <th className="px-3 py-3 text-right">Discount</th>
                  <th className="px-3 py-3 text-right">GST</th>
                  <th className="px-3 py-3 text-right">Taxable</th>
                  <th className="px-3 py-3 text-right">Total</th>
                </tr>
              </thead>

              <tbody>
                {debitNote.items?.map((item, index) => (
                  <tr key={index} className="border-b border-slate-100">
                    <td className="px-3 py-4 text-slate-500">{index + 1}</td>

                    <td className="px-3 py-4">
                      <p className="font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.productType || "—"} ·{" "}
                        {item.taxType || "EXCLUSIVE"}
                      </p>
                    </td>

                    <td className="px-3 py-4 text-slate-600">
                      {item.hsnSacCode || "—"}
                    </td>

                    <td className="px-3 py-4 text-right text-slate-700">
                      {item.quantity} {item.unit || ""}
                    </td>

                    <td className="px-3 py-4 text-right text-slate-700">
                      {money(item.rate)}
                    </td>

                    <td className="px-3 py-4 text-right text-slate-700">
                      {money(item.discount || 0)}
                    </td>

                    <td className="px-3 py-4 text-right text-slate-700">
                      {item.gstRate}%
                    </td>

                    <td className="px-3 py-4 text-right text-slate-700">
                      {money(item.taxableValue)}
                    </td>

                    <td className="px-3 py-4 text-right font-bold text-slate-900">
                      {money(item.totalAmount)}
                    </td>
                  </tr>
                ))}

                {(!debitNote.items || debitNote.items.length === 0) && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      No items found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid gap-8 border-t border-slate-200 p-6 md:grid-cols-2">
          <div>
            <h3 className="mb-3 font-bold text-slate-900">Notes</h3>

            <p className="whitespace-pre-wrap text-sm text-slate-600">
              {debitNote.notes || "No additional notes."}
            </p>

            <div className="mt-6 rounded-xl bg-slate-50 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <MapPin size={14} />
                Transaction Details
              </p>

              <p className="mt-2 text-sm text-slate-700">
                {debitNote.supplyType === "INTRA_STATE"
                  ? "CGST + SGST applicable"
                  : "IGST applicable"}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between gap-4 text-sm">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-semibold text-slate-900">
                {money(debitNote.subtotal)}
              </span>
            </div>

            <div className="flex justify-between gap-4 text-sm">
              <span className="text-slate-500">Total Discount</span>
              <span className="font-semibold text-slate-900">
                {money(debitNote.totalDiscount)}
              </span>
            </div>

            <div className="flex justify-between gap-4 text-sm">
              <span className="text-slate-500">Taxable Amount</span>
              <span className="font-semibold text-slate-900">
                {money(debitNote.taxableAmount)}
              </span>
            </div>

            <div className="flex justify-between gap-4 text-sm">
              <span className="text-slate-500">CGST</span>
              <span className="font-semibold text-slate-900">
                {money(debitNote.totalCgst)}
              </span>
            </div>

            <div className="flex justify-between gap-4 text-sm">
              <span className="text-slate-500">SGST</span>
              <span className="font-semibold text-slate-900">
                {money(debitNote.totalSgst)}
              </span>
            </div>

            <div className="flex justify-between gap-4 text-sm">
              <span className="text-slate-500">IGST</span>
              <span className="font-semibold text-slate-900">
                {money(debitNote.totalIgst)}
              </span>
            </div>

            <div className="flex justify-between gap-4 text-sm">
              <span className="text-slate-500">Round Off</span>
              <span className="font-semibold text-slate-900">
                {money(debitNote.roundOff)}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-blue-600 p-4 text-white">
              <span className="font-bold">Grand Total</span>
              <span className="text-xl font-extrabold">
                {money(debitNote.grandTotal)}
              </span>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 p-6 text-center">
          <p className="text-xs text-slate-500">
            This is a computer-generated Debit Note.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {debitNote.debitNoteNumber}
          </p>
        </div>
      </div>

      <style jsx global>{`
        @media print {
          body {
            background: #ffffff !important;
          }

          aside,
          nav,
          header,
          [data-sidebar],
          .print\\:hidden {
            display: none !important;
          }

          main {
            margin: 0 !important;
            padding: 0 !important;
          }

          .max-w-7xl {
            max-width: 100% !important;
          }

          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }

        @page {
          size: A4 portrait;
          margin: 10mm;
        }
      `}</style>
    </div>
  );
}
