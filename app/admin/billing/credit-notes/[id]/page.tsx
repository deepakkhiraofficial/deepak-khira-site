"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  RefreshCw,
  Printer,
  CheckCircle,
  AlertCircle,
  IndianRupee,
} from "lucide-react";

type SnapshotAddress = Record<string, string | undefined>;

type CreditNoteItem = {
  invoiceItemIndex: number;
  productId?: string | null;
  name?: string;
  brand?: string;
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
    customerName?: string;
    companyName?: string;
    businessName?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    billingAddress?: SnapshotAddress;
    address?: SnapshotAddress;
  };
  sellerSnapshot?: {
    legalName?: string;
    tradeName?: string;
    gstin?: string;
    pan?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    district?: string;
    state?: string;
    stateCode?: string;
    pincode?: string;
    country?: string;
    [key: string]: unknown;
  };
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
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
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
      return "bg-amber-100 text-amber-700";
    case "CANCELLED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const addressText = (address?: SnapshotAddress) =>
  address
    ? Object.values(address)
        .filter((value) => typeof value === "string" && value.trim())
        .join(", ")
    : "";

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
    if (creditNoteId) fetchCreditNote();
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
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "ISSUE" }),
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

  const handlePrint = () => window.print();

  const customer = creditNote?.customerSnapshot;
  const seller = creditNote?.sellerSnapshot;
  const customerName =
    customer?.businessName ||
    customer?.companyName ||
    customer?.customerName ||
    customer?.name ||
    "Customer";
  const customerAddress = addressText(
    customer?.billingAddress || customer?.address
  );
  const sellerAddress = [
    seller?.address,
    seller?.city,
    seller?.district,
    seller?.state,
    seller?.pincode,
    seller?.country,
  ]
    .filter(Boolean)
    .join(", ");

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="flex items-center gap-3 text-sm text-gray-600">
          <RefreshCw className="h-5 w-5 animate-spin" />
          Loading Credit Note...
        </div>
      </div>
    );
  }

  if (error && !creditNote) {
    return (
      <div className="mx-auto max-w-4xl p-4 sm:p-6">
        <button
          onClick={() => router.back()}
          className="mb-5 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-black"
        >
          <ArrowLeft size={18} />
          Go Back
        </button>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700 sm:p-5">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle size={20} />
            Unable to load Credit Note
          </div>
          <p className="mt-2 break-words text-sm">{error}</p>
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
    <div className="credit-note-page mx-auto w-full max-w-7xl space-y-5 px-3 py-4 sm:space-y-6 sm:px-5 md:p-6">
      {/* Screen-only toolbar */}
      <div className="screen-only flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <button
            onClick={() => router.push("/admin/distributor/sales-returns")}
            className="mb-2 inline-flex items-center gap-2 text-sm text-gray-500 hover:text-black"
          >
            <ArrowLeft size={17} />
            Back to Credit Notes
          </button>
          <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">
            Credit Note Details
          </h1>
          <p className="mt-1 break-all text-sm text-gray-500">
            {creditNote.creditNoteNumber}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchCreditNote}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50 sm:flex-none sm:px-4"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm hover:bg-gray-50 sm:flex-none sm:px-4"
          >
            <Printer size={16} />
            Print Credit Note
          </button>
          {creditNote.status === "DRAFT" && (
            <button
              onClick={handleIssue}
              disabled={issuing}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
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

      {/* Screen-only feedback */}
      <div className="screen-only space-y-3">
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
      </div>

      {/* This is the only section printed */}
      <section className="credit-note-print rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6 lg:p-8">
        <header className="border-b-2 border-gray-800 pb-4">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-500">
                {seller?.tradeName || seller?.legalName || "Seller"}
              </p>
              <h2 className="mt-1 text-xl font-bold uppercase tracking-wide text-gray-900 sm:text-2xl">
                Credit Note
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Original invoice adjustment document
              </p>
            </div>
            <div className="rounded-lg border border-gray-300 px-4 py-3 text-left sm:min-w-52 sm:text-right">
              <p className="text-xs text-gray-500">Credit Note Number</p>
              <p className="mt-1 break-all text-base font-bold text-gray-900">
                {creditNote.creditNoteNumber}
              </p>
              <p className="mt-2 text-xs text-gray-500">Date</p>
              <p className="font-semibold text-gray-900">
                {formatDate(creditNote.creditNoteDate)}
              </p>
              <span
                className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ${statusStyle(
                  creditNote.status
                )}`}
              >
                {creditNote.status}
              </span>
            </div>
          </div>
        </header>

        {/* Seller and recipient blocks */}
        <div className="grid grid-cols-1 gap-4 border-b border-gray-300 py-4 sm:grid-cols-2">
          <section className="min-w-0">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
              Seller / Supplier
            </h3>
            <p className="break-words font-bold text-gray-900">
              {seller?.legalName || seller?.tradeName || "—"}
            </p>
            {seller?.tradeName &&
              seller.legalName &&
              seller.tradeName !== seller.legalName && (
                <p className="text-sm text-gray-700">{seller.tradeName}</p>
              )}
            <div className="mt-1 space-y-1 text-xs leading-5 text-gray-700">
              {seller?.gstin && <p>GSTIN: {seller.gstin}</p>}
              {seller?.pan && <p>PAN: {seller.pan}</p>}
              {seller?.phone && <p>Phone: {seller.phone}</p>}
              {seller?.email && (
                <p className="break-all">Email: {seller.email}</p>
              )}
              {sellerAddress && (
                <p className="break-words">Address: {sellerAddress}</p>
              )}
            </div>
          </section>

          <section className="min-w-0 sm:border-l sm:border-gray-200 sm:pl-4">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
              Credit Note To
            </h3>
            <p className="break-words font-bold text-gray-900">
              {customerName}
            </p>
            <div className="mt-1 space-y-1 text-xs leading-5 text-gray-700">
              {customer?.phone && <p>Phone: {customer.phone}</p>}
              {customer?.email && (
                <p className="break-all">Email: {customer.email}</p>
              )}
              {customer?.gstin && <p>GSTIN: {customer.gstin}</p>}
              {customerAddress && (
                <p className="break-words">Address: {customerAddress}</p>
              )}
            </div>
          </section>
        </div>

        {/* Document metadata */}
        <div className="grid grid-cols-2 gap-3 border-b border-gray-300 py-4 text-xs sm:grid-cols-4">
          <div>
            <p className="text-gray-500">Original Invoice</p>
            <p className="mt-1 break-all font-semibold text-gray-900">
              {creditNote.invoiceNumber || "—"}
            </p>
          </div>
          <div>
            <p className="text-gray-500">Reason</p>
            <p className="mt-1 font-semibold text-gray-900">
              {creditNote.reason?.replaceAll("_", " ") || "—"}
            </p>
          </div>
          <div>
            <p className="text-gray-500">Place of Supply</p>
            <p className="mt-1 font-semibold text-gray-900">
              {creditNote.placeOfSupply || "—"}
            </p>
          </div>
          <div>
            <p className="text-gray-500">Supply Type</p>
            <p className="mt-1 font-semibold text-gray-900">
              {creditNote.supplyType?.replaceAll("_", " ") || "—"}
            </p>
          </div>
        </div>

        {creditNote.reasonDescription && (
          <div className="border-b border-gray-300 py-3 text-xs">
            <p className="text-gray-500">Reason Description</p>
            <p className="mt-1 font-medium text-gray-900">
              {creditNote.reasonDescription}
            </p>
          </div>
        )}

        {/* Desktop/tablet item table */}
        <section className="credit-note-items-table mt-5 hidden sm:block">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-gray-800">
            Credit Note Items
          </h3>
          <div className="credit-note-table-wrap overflow-hidden">
            <table className="credit-note-table w-full table-fixed border-collapse text-left text-[10px] lg:text-xs">
              <colgroup>
                <col className="w-[20%]" />
                <col className="w-[13%]" />
                <col className="w-[10%]" />
                <col className="w-[7%]" />
                <col className="w-[9%]" />
                <col className="w-[8%]" />
                <col className="w-[7%]" />
                <col className="w-[11%]" />
                <col className="w-[9%]" />
                <col className="w-[6%]" />
              </colgroup>
              <thead>
                <tr className="border-y border-gray-400 bg-gray-50 text-[9px] font-bold uppercase text-gray-700 lg:text-[10px]">
                  <th className="break-words px-1.5 py-2">Product</th>
                  <th className="break-words px-1.5 py-2">Brand</th>
                  <th className="break-words px-1.5 py-2">HSN/SAC</th>
                  <th className="px-1.5 py-2">Qty</th>
                  <th className="px-1.5 py-2">Rate</th>
                  <th className="px-1.5 py-2">Discount</th>
                  <th className="px-1.5 py-2">GST</th>
                  <th className="break-words px-1.5 py-2">Taxable</th>
                  <th className="px-1.5 py-2">Total</th>
                  <th className="px-1.5 py-2">Restock</th>
                </tr>
              </thead>
              <tbody>
                {creditNote.items?.length ? (
                  creditNote.items.map((item, index) => (
                    <tr
                      key={`${item.invoiceItemIndex}-${index}`}
                      className="break-inside-avoid border-b border-gray-200 align-top"
                    >
                      <td className="break-words px-1.5 py-3">
                        <p className="font-semibold text-gray-900">
                          {item.name ||
                            `Invoice Item ${item.invoiceItemIndex + 1}`}
                        </p>
                        <p className="mt-0.5 text-[9px] text-gray-500">
                          {item.productType || "—"}
                        </p>
                      </td>
                      <td className="break-words px-1.5 py-3">
                        {item.brand || "—"}
                      </td>
                      <td className="break-words px-1.5 py-3">
                        {item.hsnSacCode || "—"}
                      </td>
                      <td className="px-1.5 py-3">
                        {item.quantity} {item.unit || ""}
                      </td>
                      <td className="px-1.5 py-3">{money(item.rate)}</td>
                      <td className="px-1.5 py-3">{money(item.discount)}</td>
                      <td className="px-1.5 py-3">
                        {Number(item.gstRate || 0)}%
                      </td>
                      <td className="px-1.5 py-3">
                        {money(item.taxableValue)}
                      </td>
                      <td className="px-1.5 py-3 font-semibold">
                        {money(item.totalAmount)}
                      </td>
                      <td className="px-1.5 py-3">
                        {item.restock ? "Yes" : "No"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-2 py-6 text-center text-gray-500"
                    >
                      No items found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Mobile item cards */}
        <section className="credit-note-mobile-items mt-5 space-y-3 sm:hidden">
          <h3 className="text-sm font-bold uppercase tracking-wider text-gray-800">
            Credit Note Items
          </h3>
          {creditNote.items?.length ? (
            creditNote.items.map((item, index) => (
              <article
                key={`mobile-${item.invoiceItemIndex}-${index}`}
                className="break-inside-avoid rounded-lg border border-gray-300 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold text-gray-900">
                      {item.name || `Invoice Item ${item.invoiceItemIndex + 1}`}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {item.productType || "—"}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-gray-900">
                    {money(item.totalAmount)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-gray-200 pt-3 text-xs">
                  <div>
                    <span className="text-gray-500">Brand</span>
                    <p className="break-words font-medium">
                      {item.brand || "—"}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-500">HSN/SAC</span>
                    <p className="font-medium">{item.hsnSacCode || "—"}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Quantity</span>
                    <p className="font-medium">
                      {item.quantity} {item.unit || ""}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-500">Rate</span>
                    <p className="font-medium">{money(item.rate)}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Discount</span>
                    <p className="font-medium">{money(item.discount)}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">GST</span>
                    <p className="font-medium">{Number(item.gstRate || 0)}%</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Taxable Value</span>
                    <p className="font-medium">{money(item.taxableValue)}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Restock</span>
                    <p className="font-medium">{item.restock ? "Yes" : "No"}</p>
                  </div>
                </div>
              </article>
            ))
          ) : (
            <p className="rounded-lg border border-gray-200 p-4 text-center text-sm text-gray-500">
              No items found.
            </p>
          )}
        </section>

        {/* Totals and notes */}
        <div className="credit-note-totals mt-5 flex flex-col gap-5 border-t border-gray-300 pt-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="credit-note-notes min-w-0 flex-1 space-y-3 text-xs">
            {creditNote.notes && (
              <div>
                <p className="font-bold text-gray-700">Notes</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-gray-700">
                  {creditNote.notes}
                </p>
              </div>
            )}
            <div className="hidden pt-6 sm:block">
              <p className="text-gray-700">Received / acknowledged by</p>
              <div className="mt-10 w-48 border-t border-gray-500 pt-1 text-gray-500">
                Customer Signature
              </div>
            </div>
          </div>

          <div className="credit-note-summary w-full rounded-lg border border-gray-300 p-4 sm:max-w-xs">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900">
              <IndianRupee size={16} />
              Amount Summary
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-medium">
                  {money(creditNote.subtotal)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-600">Total Discount</span>
                <span className="font-medium">
                  {money(creditNote.totalDiscount)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-600">Taxable Amount</span>
                <span className="font-medium">
                  {money(creditNote.taxableAmount)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-600">CGST</span>
                <span className="font-medium">
                  {money(creditNote.totalCgst)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-600">SGST</span>
                <span className="font-medium">
                  {money(creditNote.totalSgst)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-600">IGST</span>
                <span className="font-medium">
                  {money(creditNote.totalIgst)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-gray-600">Round Off</span>
                <span className="font-medium">
                  {money(creditNote.roundOff)}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-t border-gray-300 pt-3 text-sm">
                <span className="font-bold text-gray-900">Grand Total</span>
                <span className="font-bold text-gray-900">
                  {money(creditNote.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <footer className="mt-6 flex flex-col justify-between gap-5 border-t border-gray-300 pt-4 text-xs sm:flex-row sm:items-end">
          <p className="text-gray-500">
            This is a computer-generated credit note.
          </p>
          <div className="w-52 text-center">
            <div className="mb-2 h-10 border-b border-gray-500" />
            <p className="font-semibold text-gray-800">
              For {seller?.tradeName || seller?.legalName || "Seller"}
            </p>
            <p className="mt-1 text-gray-500">Authorized Signatory</p>
          </div>
        </footer>
      </section>

      <style jsx global>{`
        .credit-note-page {
          min-width: 0;
        }

        .credit-note-print {
          color: #111827;
          overflow-wrap: anywhere;
        }

        .credit-note-print table {
          border-collapse: collapse;
        }

        .credit-note-print th,
        .credit-note-print td {
          vertical-align: top;
        }

        @page {
          size: A4 portrait;
          margin: 10mm;
        }

        @media print {
          html,
          body {
            width: auto !important;
            min-width: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            height: auto !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          /*
           * Hide the application UI visually while preserving the
           * Credit Note subtree. Do not use display:none here: a broad
           * :has() selector can accidentally hide the print root itself.
           */
          body * {
            visibility: hidden !important;
          }

          .credit-note-print,
          .credit-note-print * {
            visibility: visible !important;
          }

          /*
           * Flatten only ancestors around the page so dashboard shell
           * wrappers do not impose their own sizing/overflow on print.
           */
          body *:has(.credit-note-print):not(.credit-note-page) {
            display: contents !important;
            position: static !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
            transform: none !important;
          }

          .credit-note-page {
            position: static !important;
            display: block !important;
            width: 100% !important;
            max-width: none !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
          }

          .credit-note-print,
          .credit-note-print * {
            visibility: visible !important;
          }

          .credit-note-print {
            position: static !important;
            display: block !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            border: 0 !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #fff !important;
            color: #000 !important;
            font-size: 8pt !important;
            line-height: 1.35 !important;
            overflow: visible !important;
          }

          .screen-only {
            display: none !important;
          }

          /* Keep the print document in normal flow to prevent phantom blank pages. */
          .credit-note-page,
          .credit-note-print {
            position: static !important;
            inset: auto !important;
            transform: none !important;
            float: none !important;
          }

          /* Keep notes/signature and totals side-by-side without a squeezed column. */
          .credit-note-totals {
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) 185pt !important;
            align-items: start !important;
            column-gap: 16pt !important;
            row-gap: 10pt !important;
            width: 100% !important;
          }

          .credit-note-notes {
            display: block !important;
            width: auto !important;
            min-width: 0 !important;
            max-width: none !important;
            flex: initial !important;
            writing-mode: horizontal-tb !important;
            overflow-wrap: anywhere !important;
          }

          .credit-note-summary {
            display: block !important;
            width: 185pt !important;
            min-width: 0 !important;
            max-width: 185pt !important;
            justify-self: end !important;
            box-sizing: border-box !important;
          }

          .credit-note-totals,
          .credit-note-notes,
          .credit-note-summary {
            writing-mode: horizontal-tb !important;
            word-break: normal !important;
          }

          /* Always print the full-width document table, even on mobile. */
          .credit-note-items-table {
            display: block !important;
            margin-top: 12pt !important;
          }

          .credit-note-table-wrap {
            display: block !important;
            overflow: visible !important;
          }

          .credit-note-table {
            display: table !important;
            width: 100% !important;
            table-layout: fixed !important;
            border-collapse: collapse !important;
            font-size: 6.5pt !important;
          }

          .credit-note-table thead {
            display: table-header-group !important;
          }

          .credit-note-table tbody {
            display: table-row-group !important;
          }

          .credit-note-table tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          .credit-note-table th,
          .credit-note-table td {
            padding: 4pt 2pt !important;
            border-bottom: 0.5pt solid #d1d5db !important;
            overflow-wrap: anywhere !important;
            word-break: normal !important;
          }

          .credit-note-table th {
            border-top: 0.75pt solid #6b7280 !important;
            border-bottom: 0.75pt solid #6b7280 !important;
            background: #f3f4f6 !important;
            font-size: 6pt !important;
          }

          /* Never print the mobile card duplicate. */
          .credit-note-mobile-items {
            display: none !important;
          }

          /* Do not force whole long sections onto a single page. */
          .credit-note-print header,
          .credit-note-print footer {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .credit-note-print {
            break-before: auto !important;
            page-break-before: auto !important;
            break-after: auto !important;
            page-break-after: auto !important;
          }

          .credit-note-print * {
            break-before: auto;
            page-break-before: auto;
          }

          .credit-note-print .bg-gray-50 {
            background: #f3f4f6 !important;
          }

          .credit-note-print .text-gray-500,
          .credit-note-print .text-gray-600 {
            color: #4b5563 !important;
          }

          .credit-note-print .text-gray-900,
          .credit-note-print .text-gray-800,
          .credit-note-print .text-gray-700 {
            color: #111827 !important;
          }

          .credit-note-print .rounded-xl,
          .credit-note-print .rounded-lg {
            border-radius: 0 !important;
          }

          .credit-note-print .shadow-sm {
            box-shadow: none !important;
          }

          .credit-note-print .border-gray-200,
          .credit-note-print .border-gray-300 {
            border-color: #d1d5db !important;
          }

          .credit-note-print .w-full {
            max-width: none !important;
          }

          .credit-note-print .hidden.pt-6.sm\\:block {
            display: block !important;
          }

          .credit-note-print .sm\\:border-l {
            border-left: 1px solid #d1d5db !important;
          }

          .credit-note-print .sm\\:pl-4 {
            padding-left: 12pt !important;
          }

          .credit-note-print .sm\\:flex-row {
            flex-direction: row !important;
          }

          .credit-note-print .sm\\:grid-cols-2 {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }

          .credit-note-print .sm\\:grid-cols-4 {
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          }

          .credit-note-print .sm\\:block {
            display: block !important;
          }

          .credit-note-print .sm\\:hidden {
            display: none !important;
          }

          .credit-note-print .break-all,
          .credit-note-print .break-words {
            overflow-wrap: anywhere !important;
          }

          .credit-note-print .mt-5 {
            margin-top: 10pt !important;
          }

          .credit-note-print .mt-6 {
            margin-top: 12pt !important;
          }

          .credit-note-print .p-4,
          .credit-note-print .sm\\:p-6,
          .credit-note-print .lg\\:p-8 {
            padding: 0 !important;
          }

          .credit-note-print .w-52 {
            width: 145pt !important;
          }

          .credit-note-print .sm\\:max-w-xs {
            max-width: 190pt !important;
          }

          .credit-note-print .text-xs {
            font-size: 7pt !important;
          }

          .credit-note-print .text-sm {
            font-size: 8pt !important;
          }

          .credit-note-print .text-xl,
          .credit-note-print .sm\\:text-2xl {
            font-size: 17pt !important;
          }

          .credit-note-print .credit-note-totals {
            break-inside: auto !important;
            page-break-inside: auto !important;
          }

          .credit-note-print .credit-note-summary {
            margin-left: auto !important;
          }
        }

        @media screen and (max-width: 639px) {
          .credit-note-page {
            padding-left: 12px;
            padding-right: 12px;
          }

          .credit-note-print {
            padding: 14px !important;
          }

          .credit-note-page button {
            min-height: 42px;
          }

          .credit-note-mobile-items article {
            min-width: 0;
          }
        }

        @media screen and (max-width: 360px) {
          .credit-note-print {
            padding: 10px !important;
          }

          .credit-note-mobile-items .grid {
            column-gap: 8px;
          }
        }
      `}</style>
    </div>
  );
}
