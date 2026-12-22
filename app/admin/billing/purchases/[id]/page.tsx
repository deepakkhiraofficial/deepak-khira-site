"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  Printer,
  Truck,
  FileText,
  CreditCard,
  Plus,
  XCircle,
} from "lucide-react";

// =====================================================
// TYPES
// =====================================================

interface PurchaseItem {
  _id: string;
  productId: string;
  productName: string;
  sku?: string;
  hsnSacCode?: string;
  unit?: string;
  quantity: number;
  rate: number;
  discount: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  lineTotal: number;
  taxType: "INCLUSIVE" | "EXCLUSIVE";
}

interface Supplier {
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
  supplierType?: string;
}

interface Purchase {
  _id: string;
  purchaseNumber: string;
  supplierInvoiceNumber?: string;
  purchaseDate: string;
  dueDate?: string;
  supplierId: string;
  supplier?: Supplier;
  placeOfSupply?: {
    state?: string;
    stateCode?: string;
  };
  supplyType: "INTRA_STATE" | "INTER_STATE";
  items: PurchaseItem[];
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
  amountPaid: number;
  balanceDue: number;
  purchaseStatus: "DRAFT" | "RECEIVED" | "CANCELLED";
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  notes?: string;
  cancellationReason?: string;
  receivedAt?: string;
}

interface Payment {
  _id: string;
  paymentNumber: string;
  amount: number;
  paymentDate: string;
  paymentMode: string;
  transactionReference?: string;
  notes?: string;
  isCancelled?: boolean;
  cancellationReason?: string;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

// =====================================================
// HELPERS
// =====================================================

const currency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const dateFormat = (value?: string) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const dateInputValue = () => {
  const date = new Date();
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);

  return localDate.toISOString().slice(0, 10);
};

const amountInWords = (amount: number) => {
  const value = Math.round((Number(amount) || 0) * 100) / 100;
  const rupees = Math.floor(value);
  const paise = Math.round((value - rupees) * 100);

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  const underThousand = (n: number): string => {
    if (n < 20) return ones[n];
    if (n < 100) return `${tens[Math.floor(n / 10)]} ${ones[n % 10]}`.trim();
    return `${ones[Math.floor(n / 100)]} Hundred ${underThousand(n % 100)}`.trim();
  };

  const toIndianWords = (n: number): string => {
    if (n === 0) return "Zero";
    const parts: string[] = [];
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const remainder = n % 1000;

    if (crore) parts.push(`${underThousand(crore)} Crore`);
    if (lakh) parts.push(`${underThousand(lakh)} Lakh`);
    if (thousand) parts.push(`${underThousand(thousand)} Thousand`);
    if (remainder) parts.push(underThousand(remainder));
    return parts.join(" ");
  };

  const words = `${toIndianWords(rupees)} Rupees`;
  return paise
    ? `${words} and ${underThousand(paise)} Paise Only`
    : `${words} Only`;
};

// =====================================================
// REUSABLE COMPONENTS
// =====================================================

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    DRAFT: "bg-gray-100 text-gray-700",
    RECEIVED: "bg-green-100 text-green-700",
    CANCELLED: "bg-red-100 text-red-700",
    UNPAID: "bg-red-100 text-red-700",
    PARTIAL: "bg-amber-100 text-amber-800",
    PAID: "bg-green-100 text-green-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[status] || "bg-gray-100 text-gray-700"}`}
    >
      {status}
    </span>
  );
}

function Section({
  title,
  icon,
  children,
  className = "",
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-gray-200 bg-white shadow-sm print:rounded-none print:border-gray-300 print:shadow-none ${className}`}
    >
      <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4 print:px-3 print:py-3">
        {icon}
        <h2 className="font-semibold text-gray-900 print:text-sm">{title}</h2>
      </div>
      <div className="p-5 print:p-3">{children}</div>
    </section>
  );
}

// =====================================================
// MAIN PAGE
// =====================================================

export default function PurchaseDetailsPage() {
  const params = useParams<{ id: string }>();
  const purchaseId = params.id;

  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Payment form
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(dateInputValue());
  const [paymentMode, setPaymentMode] = useState("CASH");
  const [transactionReference, setTransactionReference] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");

  // =====================================================
  // FETCH PURCHASE + PAYMENTS
  // =====================================================

  const fetchData = useCallback(async () => {
    if (!purchaseId) return;

    try {
      setLoading(true);
      setError("");

      const [purchaseResponse, paymentResponse] = await Promise.all([
        fetch(`/api/admin/billing/purchases/${purchaseId}`, {
          credentials: "include",
          cache: "no-store",
        }),
        fetch(`/api/admin/billing/purchases/${purchaseId}/payments`, {
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      const purchaseResult: ApiResponse<{ purchase: Purchase }> =
        await purchaseResponse.json();

      const paymentResult: ApiResponse<{ payments: Payment[] }> =
        await paymentResponse.json();

      if (!purchaseResponse.ok || !purchaseResult.success) {
        throw new Error(
          purchaseResult.message || "Unable to fetch purchase details."
        );
      }

      if (!paymentResponse.ok || !paymentResult.success) {
        throw new Error(
          paymentResult.message || "Unable to fetch payment history."
        );
      }

      setPurchase(purchaseResult.data?.purchase || null);
      setPayments(paymentResult.data?.payments || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [purchaseId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // =====================================================
  // RECEIVE PURCHASE
  // =====================================================

  const handleReceive = async () => {
    if (!purchase) return;

    const confirmed = window.confirm(
      "Receive this purchase? Product stock will be updated."
    );

    if (!confirmed) return;

    try {
      setActionLoading(true);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/billing/purchases/${purchaseId}/receive`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to receive purchase.");
      }

      setSuccess(result.message || "Purchase received successfully.");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Receive purchase failed.");
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================================
  // ADD PAYMENT
  // =====================================================

  const handleAddPayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!purchase) return;

    const paymentAmount = Number(amount);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError("Please enter a valid payment amount.");
      return;
    }

    if (paymentAmount > purchase.balanceDue) {
      setError("Payment cannot exceed the remaining balance.");
      return;
    }

    try {
      setActionLoading(true);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/billing/purchases/${purchaseId}/payments`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            amount: paymentAmount,
            paymentDate,
            paymentMode,
            transactionReference,
            notes: paymentNotes,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to record payment.");
      }

      setSuccess(result.message || "Payment recorded successfully.");

      setAmount("");
      setTransactionReference("");
      setPaymentNotes("");
      setPaymentDate(dateInputValue());
      setPaymentMode("CASH");
      setShowPaymentForm(false);

      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================================
  // CANCEL PAYMENT
  // =====================================================

  const handleCancelPayment = async (paymentId: string) => {
    const reason = window.prompt(
      "Enter cancellation reason (minimum 5 characters):"
    );

    if (reason === null) return;

    if (reason.trim().length < 5) {
      setError("Cancellation reason must contain at least 5 characters.");
      return;
    }

    try {
      setActionLoading(true);
      setError("");
      setSuccess("");

      const response = await fetch(
        `/api/admin/billing/purchases/${purchaseId}/payments/${paymentId}/cancel`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            cancellationReason: reason.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to cancel payment.");
      }

      setSuccess(result.message || "Payment cancelled successfully.");
      await fetchData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment cancellation failed."
      );
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================================
  // PRINT
  // =====================================================

  const handlePrint = () => {
    window.print();
  };

  // =====================================================
  // GST PURCHASE INVOICE + SCREEN CONTROLS
  // =====================================================

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto animate-spin text-blue-600" size={32} />
          <p className="mt-3 text-sm text-gray-500">
            Loading purchase details...
          </p>
        </div>
      </div>
    );
  }

  if (!purchase) {
    return (
      <div className="p-8 text-center">
        <FileText className="mx-auto text-gray-300" size={40} />
        <h2 className="mt-4 text-xl font-bold text-gray-800">
          Purchase not found
        </h2>
        <p className="mt-2 text-sm text-gray-500">
          {error || "This purchase could not be found."}
        </p>
        <Link
          href="/admin/distributor/purchases"
          className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-2 text-white"
        >
          Back to Purchases
        </Link>
      </div>
    );
  }

  const supplierName =
    purchase.supplier?.supplierName ||
    purchase.supplier?.companyName ||
    "Unknown Supplier";

  const supplierAddress = [
    purchase.supplier?.billingAddress,
    purchase.supplier?.city,
    purchase.supplier?.state,
    purchase.supplier?.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  const taxType = purchase.items?.every((item) => item.taxType === "INCLUSIVE")
    ? "Inclusive"
    : purchase.items?.every((item) => item.taxType === "EXCLUSIVE")
      ? "Exclusive"
      : "Mixed";

  const groupedTaxes = (purchase.items || []).reduce<
    Record<
      string,
      { taxable: number; cgst: number; sgst: number; igst: number }
    >
  >((groups, item) => {
    const key = `${Number(item.gstRate || 0)}%`;
    if (!groups[key]) groups[key] = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    groups[key].taxable += Number(item.taxableValue || 0);
    groups[key].cgst += Number(item.cgstAmount || 0);
    groups[key].sgst += Number(item.sgstAmount || 0);
    groups[key].igst += Number(item.igstAmount || 0);
    return groups;
  }, {});

  return (
    <div className="min-h-screen bg-slate-100 p-3 sm:p-5">
      {/* Screen actions */}
      <div className="no-print mx-auto mb-4 flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/distributor/purchases"
            className="mb-2 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Purchases
          </Link>
          <h1 className="text-xl font-bold text-slate-900">Purchase Invoice</h1>
          <p className="text-sm text-slate-500">{purchase.purchaseNumber}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={fetchData}
            disabled={actionLoading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            <Printer size={17} />
            Print Purchase
          </button>
        </div>
      </div>

      {/* Alerts */}
      <div className="no-print mx-auto mb-3 max-w-5xl">
        {error && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {success}
          </div>
        )}
      </div>

      {/* Printable A4 purchase invoice */}
      <main
        id="purchase-print-area"
        className="purchase-paper mx-auto max-w-5xl bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="invoice-topline">
          <span>GST PURCHASE RECORD</span>
          <strong>OFFICE COPY</strong>
        </div>

        <header className="invoice-header">
          <div className="supplier-heading">
            <h2>{supplierName}</h2>
            {purchase.supplier?.companyName &&
              purchase.supplier.companyName !== supplierName && (
                <p>{purchase.supplier.companyName}</p>
              )}
            <p>{supplierAddress || "Supplier address not available"}</p>
            <p>GSTIN: {purchase.supplier?.gstin || "—"}</p>
            <p>
              Phone: {purchase.supplier?.phone || "—"}
              {purchase.supplier?.email
                ? `  |  Email: ${purchase.supplier.email}`
                : ""}
            </p>
          </div>
          <div className="invoice-title-block">
            <h1>PURCHASE TAX INVOICE</h1>
            <p className="copy-label">PURCHASE ENTRY / BOOKS COPY</p>
            <p>
              <b>Purchase No.:</b> {purchase.purchaseNumber}
            </p>
            <p>
              <b>Supplier Invoice:</b> {purchase.supplierInvoiceNumber || "—"}
            </p>
            <p>
              <b>Purchase Date:</b> {dateFormat(purchase.purchaseDate)}
            </p>
            <p>
              <b>Due Date:</b> {dateFormat(purchase.dueDate)}
            </p>
          </div>
        </header>

        <section className="invoice-info-grid">
          <div className="invoice-panel">
            <h3>DETAILS OF SUPPLIER</h3>
            <p className="party-name">{supplierName}</p>
            <p>{supplierAddress || "—"}</p>
            <p>
              <b>GSTIN/UIN:</b> {purchase.supplier?.gstin || "—"}
            </p>
            <p>
              <b>State:</b>{" "}
              {purchase.supplier?.state || purchase.placeOfSupply?.state || "—"}
            </p>
            <p>
              <b>State Code:</b> {purchase.supplier?.stateCode || "—"}
            </p>
            <p>
              <b>Phone:</b> {purchase.supplier?.phone || "—"}
            </p>
          </div>
          <div className="invoice-panel">
            <h3>BUYER / RECEIVER DETAILS</h3>
            <p className="party-name">DEEPAK KHIRA ENTERPRISES</p>
            <p>Buyer details as registered in KhiraMart Business Profile</p>
            <p>
              <b>Place of Supply:</b> {purchase.placeOfSupply?.state || "—"}
            </p>
            <p>
              <b>State Code:</b> {purchase.placeOfSupply?.stateCode || "—"}
            </p>
            <p>
              <b>Supply Type:</b>{" "}
              {purchase.supplyType?.replace("_", " ") || "—"}
            </p>
            <p>
              <b>Purchase Status:</b> {purchase.purchaseStatus}
            </p>
            <p>
              <b>Payment Status:</b> {purchase.paymentStatus}
            </p>
          </div>
        </section>

        <section className="items-section">
          <table className="invoice-items">
            <thead>
              <tr>
                <th className="center">S.No.</th>
                <th>Description of Goods / Services</th>
                <th>HSN/SAC</th>
                <th className="right">Qty</th>
                <th>Unit</th>
                <th className="right">Rate (₹)</th>
                <th className="right">Discount (₹)</th>
                <th className="right">Taxable (₹)</th>
                <th className="right">GST %</th>
                <th className="right">Total (₹)</th>
              </tr>
            </thead>
            <tbody>
              {purchase.items?.map((item, index) => (
                <tr key={item._id}>
                  <td className="center">{index + 1}</td>
                  <td>
                    <b>{item.productName}</b>
                    {item.sku && <small>SKU: {item.sku}</small>}
                    <small>Tax: {item.taxType}</small>
                  </td>
                  <td>{item.hsnSacCode || "—"}</td>
                  <td className="right">{item.quantity}</td>
                  <td>{item.unit || "PCS"}</td>
                  <td className="right">{Number(item.rate || 0).toFixed(2)}</td>
                  <td className="right">
                    {Number(item.discount || 0).toFixed(2)}
                  </td>
                  <td className="right">
                    {Number(item.taxableValue || 0).toFixed(2)}
                  </td>
                  <td className="right">
                    {Number(item.gstRate || 0).toFixed(2)}%
                  </td>
                  <td className="right">
                    <b>{Number(item.lineTotal || 0).toFixed(2)}</b>
                  </td>
                </tr>
              ))}
              {(!purchase.items || purchase.items.length === 0) && (
                <tr>
                  <td colSpan={10} className="center">
                    No purchase items found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="invoice-bottom-grid">
          <div className="left-bottom">
            <div className="tax-summary">
              <h3>TAX SUMMARY</h3>
              <table>
                <thead>
                  <tr>
                    <th>GST Rate</th>
                    <th className="right">Taxable Value</th>
                    {purchase.supplyType === "INTRA_STATE" ? (
                      <>
                        <th className="right">CGST</th>
                        <th className="right">SGST</th>
                      </>
                    ) : (
                      <th className="right">IGST</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(groupedTaxes).map(([rate, values]) => (
                    <tr key={rate}>
                      <td>{rate}</td>
                      <td className="right">{values.taxable.toFixed(2)}</td>
                      {purchase.supplyType === "INTRA_STATE" ? (
                        <>
                          <td className="right">{values.cgst.toFixed(2)}</td>
                          <td className="right">{values.sgst.toFixed(2)}</td>
                        </>
                      ) : (
                        <td className="right">{values.igst.toFixed(2)}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="amount-words">
              <b>Amount in Words:</b>
              <p>{amountInWords(purchase.grandTotal)}</p>
            </div>
            {purchase.notes && (
              <div className="invoice-notes">
                <b>Notes:</b>
                <p>{purchase.notes}</p>
              </div>
            )}
          </div>

          <div className="totals-table">
            <div>
              <span>Subtotal</span>
              <b>{currency(purchase.subtotal)}</b>
            </div>
            <div>
              <span>Discount</span>
              <b>{currency(purchase.totalDiscount)}</b>
            </div>
            <div>
              <span>Taxable Amount</span>
              <b>{currency(purchase.taxableValue)}</b>
            </div>
            {purchase.supplyType === "INTRA_STATE" ? (
              <>
                <div>
                  <span>CGST</span>
                  <b>{currency(purchase.totalCgst)}</b>
                </div>
                <div>
                  <span>SGST</span>
                  <b>{currency(purchase.totalSgst)}</b>
                </div>
              </>
            ) : (
              <div>
                <span>IGST</span>
                <b>{currency(purchase.totalIgst)}</b>
              </div>
            )}
            <div>
              <span>Other Charges</span>
              <b>{currency(purchase.otherCharges)}</b>
            </div>
            <div>
              <span>Round Off</span>
              <b>{currency(purchase.roundOff)}</b>
            </div>
            <div className="grand-total">
              <span>GRAND TOTAL</span>
              <b>{currency(purchase.grandTotal)}</b>
            </div>
            <div>
              <span>Amount Paid</span>
              <b>{currency(purchase.amountPaid)}</b>
            </div>
            <div>
              <span>Balance Due</span>
              <b>{currency(purchase.balanceDue)}</b>
            </div>
          </div>
        </section>

        <section className="invoice-footer-grid">
          <div>
            <h3>PAYMENT / PURCHASE DETAILS</h3>
            <p>
              <b>Purchase Status:</b> {purchase.purchaseStatus}
            </p>
            <p>
              <b>Payment Status:</b> {purchase.paymentStatus}
            </p>
            <p>
              <b>Tax Calculation:</b> {taxType}
            </p>
            <p>
              <b>Received Date:</b> {dateFormat(purchase.receivedAt)}
            </p>
          </div>
          <div>
            <h3>DECLARATION</h3>
            <p>
              This purchase record is generated from the purchase details
              entered in KhiraMart. Please verify supplier invoice details and
              GST values against the original supplier tax invoice.
            </p>
            <p className="computer-generated">
              This is a computer-generated purchase record.
            </p>
          </div>
        </section>

        <div className="signature-row">
          <div>
            <b>For DEEPAK KHIRA ENTERPRISES</b>
            <div className="signature-line" />
            <span>Authorized Signatory</span>
          </div>
        </div>
      </main>

      {/* Existing purchase workflow remains screen-only */}
      <section className="no-print mx-auto mt-5 max-w-5xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Purchase Status
            </p>
            <div className="flex gap-2">
              <StatusBadge status={purchase.purchaseStatus} />
              <StatusBadge status={purchase.paymentStatus} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {purchase.purchaseStatus === "DRAFT" && (
              <button
                onClick={handleReceive}
                disabled={actionLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <Truck size={17} />
                {actionLoading ? "Processing..." : "Receive Purchase"}
              </button>
            )}
            {purchase.purchaseStatus === "RECEIVED" &&
              purchase.balanceDue > 0 && (
                <button
                  onClick={() => setShowPaymentForm((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <Plus size={17} />
                  Add Payment
                </button>
              )}
          </div>
        </div>

        {showPaymentForm && purchase.purchaseStatus === "RECEIVED" && (
          <div className="rounded-xl border border-blue-200 bg-white p-5">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">
                  Add Supplier Payment
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Remaining balance: {currency(purchase.balanceDue)}
                </p>
              </div>
              <button
                onClick={() => setShowPaymentForm(false)}
                className="rounded-lg p-2 text-slate-500"
              >
                <XCircle size={20} />
              </button>
            </div>
            <form onSubmit={handleAddPayment}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                <label className="text-sm font-medium text-slate-700">
                  Payment Amount *
                  <input
                    type="number"
                    min="0.01"
                    max={purchase.balanceDue}
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Payment Date *
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Payment Mode *
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">
                  Transaction Reference
                  <input
                    type="text"
                    value={transactionReference}
                    onChange={(e) => setTransactionReference(e.target.value)}
                    placeholder="UPI ID / Cheque number"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
                  />
                </label>
                <label className="text-sm font-medium text-slate-700 md:col-span-2">
                  Notes
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="Payment remarks"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5"
                  />
                </label>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentForm(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <Plus size={17} />
                  {actionLoading ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        )}

        <Section
          title="Payment History"
          icon={<CreditCard size={18} className="text-blue-600" />}
        >
          <p className="mb-3 text-xs text-slate-500">
            {payments.length} payment records
          </p>
          {payments.length === 0 ? (
            <p className="py-5 text-center text-sm text-slate-500">
              No payments recorded.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead>
                  <tr className="border-y bg-slate-50 text-xs uppercase text-slate-500">
                    <th className="px-3 py-3">Payment Number</th>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Mode</th>
                    <th className="px-3 py-3">Reference</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment._id} className="border-b">
                      <td className="px-3 py-3 font-medium">
                        {payment.paymentNumber}
                      </td>
                      <td className="px-3 py-3">
                        {dateFormat(payment.paymentDate)}
                      </td>
                      <td className="px-3 py-3">{payment.paymentMode}</td>
                      <td className="px-3 py-3">
                        {payment.transactionReference || "—"}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold">
                        {currency(payment.amount)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          onClick={() => handleCancelPayment(payment._id)}
                          disabled={actionLoading || payment.isCancelled}
                          className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </section>

      <style jsx global>{`
        @page {
          size: A4 portrait;
          margin: 7mm;
        }

        .purchase-paper {
          color: #111;
          font-family: Arial, Helvetica, sans-serif;
          font-size: 10px;
          line-height: 1.35;
        }

        .invoice-topline {
          display: flex;
          justify-content: space-between;
          border-bottom: 1px solid #111;
          padding-bottom: 4px;
          margin-bottom: 8px;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.3px;
        }

        .invoice-header {
          display: grid;
          grid-template-columns: 1.2fr 1fr;
          border: 1px solid #111;
        }

        .supplier-heading,
        .invoice-title-block {
          padding: 10px;
        }

        .supplier-heading {
          border-right: 1px solid #111;
        }

        .supplier-heading h2 {
          margin: 0 0 5px;
          font-size: 16px;
          font-weight: 800;
          text-transform: uppercase;
        }

        .supplier-heading p,
        .invoice-title-block p {
          margin: 2px 0;
          overflow-wrap: anywhere;
        }

        .invoice-title-block {
          text-align: right;
        }

        .invoice-title-block h1 {
          margin: 0 0 5px;
          font-size: 15px;
          font-weight: 800;
        }

        .copy-label {
          margin-bottom: 7px !important;
          font-size: 9px;
          font-weight: 700;
        }

        .invoice-info-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          margin-top: 8px;
          border: 1px solid #111;
        }

        .invoice-panel {
          padding: 8px;
          min-width: 0;
        }

        .invoice-panel + .invoice-panel {
          border-left: 1px solid #111;
        }

        .invoice-panel h3,
        .tax-summary h3,
        .invoice-footer-grid h3 {
          margin: 0 0 5px;
          padding-bottom: 4px;
          border-bottom: 1px solid #777;
          font-size: 10px;
          font-weight: 800;
        }

        .invoice-panel p {
          margin: 2px 0;
          overflow-wrap: anywhere;
        }

        .party-name {
          font-weight: 800;
          text-transform: uppercase;
        }

        .items-section {
          margin-top: 8px;
          border: 1px solid #111;
        }

        .invoice-items,
        .tax-summary table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }

        .invoice-items th,
        .invoice-items td,
        .tax-summary th,
        .tax-summary td {
          border: 1px solid #111;
          padding: 5px 4px;
          vertical-align: middle;
          overflow-wrap: anywhere;
        }

        .invoice-items th,
        .tax-summary th {
          background: #f2f2f2;
          font-size: 8px;
          font-weight: 800;
          text-align: left;
        }

        .invoice-items td {
          font-size: 8.5px;
        }

        .invoice-items small {
          display: block;
          margin-top: 2px;
          font-size: 7px;
        }

        .center {
          text-align: center !important;
        }
        .right {
          text-align: right !important;
        }

        .invoice-bottom-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          margin-top: 8px;
          align-items: start;
        }

        .left-bottom {
          display: flex;
          flex-direction: column;
          gap: 8px;
          min-width: 0;
        }

        .tax-summary,
        .amount-words,
        .invoice-notes,
        .totals-table {
          border: 1px solid #111;
        }

        .tax-summary h3 {
          padding: 5px 6px;
          margin: 0;
          border-bottom: 1px solid #111;
        }

        .tax-summary table {
          font-size: 8px;
        }

        .tax-summary th,
        .tax-summary td {
          padding: 4px;
        }

        .amount-words,
        .invoice-notes {
          padding: 7px;
        }

        .amount-words p,
        .invoice-notes p {
          margin: 4px 0 0;
        }

        .totals-table > div {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          padding: 5px 7px;
          border-bottom: 1px solid #777;
        }

        .totals-table > div:last-child {
          border-bottom: 0;
        }

        .totals-table b {
          text-align: right;
          white-space: nowrap;
        }

        .totals-table .grand-total {
          background: #f1f1f1;
          border-top: 1px solid #111;
          border-bottom: 1px solid #111;
          font-weight: 800;
        }

        .invoice-footer-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          margin-top: 8px;
          border: 1px solid #111;
        }

        .invoice-footer-grid > div {
          padding: 8px;
          min-width: 0;
        }

        .invoice-footer-grid > div + div {
          border-left: 1px solid #111;
        }

        .invoice-footer-grid p {
          margin: 3px 0;
        }

        .computer-generated {
          margin-top: 8px !important;
          font-size: 8px;
          font-style: italic;
        }

        .signature-row {
          display: flex;
          justify-content: flex-end;
          margin-top: 8px;
        }

        .signature-row > div {
          width: 220px;
          text-align: center;
        }

        .signature-line {
          height: 32px;
          margin-top: 5px;
          border-bottom: 1px solid #111;
        }

        .signature-row span {
          display: block;
          margin-top: 3px;
        }

        @media (max-width: 640px) {
          .invoice-header,
          .invoice-info-grid,
          .invoice-bottom-grid,
          .invoice-footer-grid {
            grid-template-columns: 1fr;
          }

          .supplier-heading,
          .invoice-panel + .invoice-panel,
          .invoice-footer-grid > div + div {
            border-right: 0;
            border-left: 0;
            border-top: 1px solid #111;
          }

          .invoice-title-block {
            text-align: left;
            border-top: 1px solid #111;
          }

          .invoice-items {
            min-width: 760px;
          }

          .items-section {
            overflow-x: auto;
          }
        }

        @media print {
          html,
          body {
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body * {
            visibility: hidden !important;
          }

          #purchase-print-area,
          #purchase-print-area * {
            visibility: visible !important;
          }

          #purchase-print-area {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
          }

          .no-print {
            display: none !important;
          }

          .purchase-paper {
            font-size: 8px !important;
            line-height: 1.2 !important;
          }

          .invoice-header,
          .invoice-info-grid,
          .invoice-bottom-grid,
          .invoice-footer-grid,
          .items-section,
          .tax-summary,
          .amount-words,
          .invoice-notes,
          .totals-table {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          .invoice-items th,
          .invoice-items td,
          .tax-summary th,
          .tax-summary td {
            padding: 3px 2px !important;
          }

          .invoice-items th,
          .tax-summary th {
            font-size: 7px !important;
          }

          .invoice-items td,
          .tax-summary td {
            font-size: 7px !important;
          }

          .supplier-heading h2,
          .invoice-title-block h1 {
            font-size: 12px !important;
          }

          .invoice-panel h3,
          .tax-summary h3,
          .invoice-footer-grid h3 {
            font-size: 8px !important;
          }

          .totals-table > div {
            padding: 3px 5px !important;
          }
        }
      `}</style>
    </div>
  );
}
