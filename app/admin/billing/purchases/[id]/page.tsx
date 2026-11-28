"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  Printer,
  Package,
  Truck,
  IndianRupee,
  FileText,
  User,
  CreditCard,
  Plus,
  XCircle,
  CheckCircle,
  Hash,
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

function InfoRow({ label, value }: { label: string; value?: string | number }) {
  return (
    <div className="flex justify-between gap-4 border-b border-gray-100 py-2 last:border-0 print:py-1.5 print:border-gray-200">
      <span className="text-sm text-gray-500 print:text-xs">{label}</span>
      <span className="text-right text-sm font-medium text-gray-800 print:text-xs">
        {value ?? "-"}
      </span>
    </div>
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
  // LOADING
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
          href="/admin/billing/purchases"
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

  // =====================================================
  // PAGE UI
  // =====================================================

  return (
    <>
      {/* PRINTABLE PURCHASE DOCUMENT */}
      <div
        id="purchase-print-area"
        className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8 print:max-w-none print:space-y-4 print:p-0"
      >
        {/* PAGE HEADER */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:mb-5">
          <div>
            <Link
              href="/admin/billing/purchases"
              className="mb-3 inline-flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600 print:hidden"
            >
              <ArrowLeft size={16} />
              Back to Purchases
            </Link>

            <div className="flex items-center gap-3">
              <div className="hidden rounded-xl bg-blue-50 p-3 text-blue-700 print:hidden sm:block">
                <FileText size={25} />
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 print:text-gray-500">
                  Purchase Management
                </p>
                <h1 className="text-2xl font-bold text-gray-900 print:text-xl">
                  Purchase Details
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  {purchase.purchaseNumber}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              onClick={fetchData}
              disabled={actionLoading}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-700"
            >
              <Printer size={17} />
              Print Purchase
            </button>
          </div>
        </div>

        {/* ALERTS - NEVER PRINT */}

        <div className="print:hidden">
          {error && (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <XCircle size={18} className="shrink-0" />
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
              <CheckCircle size={18} className="shrink-0" />
              {success}
            </div>
          )}
        </div>

        {/* STATUS */}

        <div className="flex flex-col justify-between gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center print:rounded-none print:shadow-none print:p-3">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Purchase Status
            </p>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status={purchase.purchaseStatus} />
              <StatusBadge status={purchase.paymentStatus} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            {purchase.purchaseStatus === "DRAFT" && (
              <button
                onClick={handleReceive}
                disabled={actionLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                <Truck size={17} />
                {actionLoading ? "Processing..." : "Receive Purchase"}
              </button>
            )}

            {purchase.purchaseStatus === "RECEIVED" &&
              purchase.balanceDue > 0 && (
                <button
                  onClick={() => setShowPaymentForm((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <Plus size={17} />
                  Add Payment
                </button>
              )}
          </div>
        </div>

        {/* FINANCIAL SUMMARY */}

        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4 print:grid-cols-4 print:gap-2">
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm print:rounded-none print:p-3 print:shadow-none">
            <p className="text-xs font-medium text-gray-500">Grand Total</p>
            <h2 className="mt-2 text-xl font-bold text-gray-900 print:text-base">
              {currency(purchase.grandTotal)}
            </h2>
            <IndianRupee
              className="mt-2 text-blue-600 print:hidden"
              size={20}
            />
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm print:rounded-none print:p-3 print:shadow-none">
            <p className="text-xs font-medium text-gray-500">Amount Paid</p>
            <h2 className="mt-2 text-xl font-bold text-green-700 print:text-base">
              {currency(purchase.amountPaid)}
            </h2>
            <CreditCard
              className="mt-2 text-green-600 print:hidden"
              size={20}
            />
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm print:rounded-none print:p-3 print:shadow-none">
            <p className="text-xs font-medium text-gray-500">Balance Due</p>
            <h2 className="mt-2 text-xl font-bold text-red-600 print:text-base">
              {currency(purchase.balanceDue)}
            </h2>
            <FileText className="mt-2 text-red-600 print:hidden" size={20} />
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm print:rounded-none print:p-3 print:shadow-none">
            <p className="text-xs font-medium text-gray-500">Total Products</p>
            <h2 className="mt-2 text-xl font-bold text-gray-900 print:text-base">
              {purchase.items?.length || 0}
            </h2>
            <Package className="mt-2 text-purple-600 print:hidden" size={20} />
          </div>
        </div>

        {/* SUPPLIER + PURCHASE INFO */}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 print:grid-cols-2 print:gap-3">
          <Section
            title="Supplier Information"
            icon={<User size={19} className="text-blue-600" />}
          >
            <h3 className="text-base font-bold text-gray-900">
              {supplierName}
            </h3>

            {purchase.supplier?.companyName && (
              <p className="mt-1 text-sm text-gray-500">
                {purchase.supplier.companyName}
              </p>
            )}

            <div className="mt-3">
              <InfoRow label="GSTIN" value={purchase.supplier?.gstin} />
              <InfoRow
                label="Supplier Type"
                value={purchase.supplier?.supplierType}
              />
              <InfoRow label="Phone" value={purchase.supplier?.phone} />
              <InfoRow label="Email" value={purchase.supplier?.email} />
              <InfoRow label="Address" value={supplierAddress || "-"} />
              <InfoRow
                label="State Code"
                value={purchase.supplier?.stateCode}
              />
            </div>
          </Section>

          <Section
            title="Purchase Information"
            icon={<FileText size={19} className="text-blue-600" />}
          >
            <InfoRow label="Purchase Number" value={purchase.purchaseNumber} />
            <InfoRow
              label="Supplier Invoice"
              value={purchase.supplierInvoiceNumber || "-"}
            />
            <InfoRow
              label="Purchase Date"
              value={dateFormat(purchase.purchaseDate)}
            />
            <InfoRow label="Due Date" value={dateFormat(purchase.dueDate)} />
            <InfoRow
              label="Place of Supply"
              value={`${purchase.placeOfSupply?.state || "-"} (${purchase.placeOfSupply?.stateCode || "-"})`}
            />
            <InfoRow
              label="Supply Type"
              value={purchase.supplyType?.replace("_", " ")}
            />
            <InfoRow
              label="Received Date"
              value={dateFormat(purchase.receivedAt)}
            />
          </Section>
        </div>

        {/* PRODUCT ITEMS */}

        <Section
          title="Purchase Items"
          icon={<Package size={19} className="text-blue-600" />}
        >
          <div className="mb-3 text-xs text-gray-500">
            Product, HSN/SAC, quantity and GST details
          </div>

          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[850px] border-collapse text-left text-sm print:min-w-0 print:text-[10px]">
              <thead>
                <tr className="border-y border-gray-200 bg-gray-50 text-[11px] uppercase text-gray-500 print:bg-gray-100">
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">HSN</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-right">Rate</th>
                  <th className="px-3 py-3 text-right">Taxable</th>
                  <th className="px-3 py-3 text-right">GST %</th>
                  <th className="px-3 py-3 text-right">GST Amount</th>
                  <th className="px-3 py-3 text-right">Total</th>
                </tr>
              </thead>

              <tbody>
                {purchase.items?.map((item) => (
                  <tr
                    key={item._id}
                    className="border-b border-gray-100 print:border-gray-300"
                  >
                    <td className="px-3 py-3">
                      <p className="font-semibold text-gray-800">
                        {item.productName}
                      </p>
                      <p className="mt-1 text-xs text-gray-400 print:text-[9px]">
                        SKU: {item.sku || "-"}
                      </p>
                    </td>

                    <td className="px-3 py-3">{item.hsnSacCode || "-"}</td>

                    <td className="px-3 py-3 text-right">
                      {item.quantity} {item.unit || ""}
                    </td>

                    <td className="px-3 py-3 text-right">
                      {currency(item.rate)}
                      <p className="text-[10px] text-gray-400">
                        {item.taxType}
                      </p>
                    </td>

                    <td className="px-3 py-3 text-right">
                      {currency(item.taxableValue)}
                    </td>

                    <td className="px-3 py-3 text-right">{item.gstRate}%</td>

                    <td className="px-3 py-3 text-right">
                      {currency(item.totalTax)}
                      <p className="mt-1 text-[9px] text-gray-500">
                        {purchase.supplyType === "INTRA_STATE"
                          ? `CGST ${currency(item.cgstAmount)} + SGST ${currency(item.sgstAmount)}`
                          : `IGST ${currency(item.igstAmount)}`}
                      </p>
                    </td>

                    <td className="px-3 py-3 text-right font-semibold">
                      {currency(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {/* GST + AMOUNT SUMMARY */}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 print:grid-cols-2 print:gap-3">
          <Section
            title="GST Breakdown"
            icon={<Hash size={19} className="text-blue-600" />}
          >
            <InfoRow
              label="Taxable Value"
              value={currency(purchase.taxableValue)}
            />

            {purchase.supplyType === "INTRA_STATE" ? (
              <>
                <InfoRow label="CGST" value={currency(purchase.totalCgst)} />
                <InfoRow label="SGST" value={currency(purchase.totalSgst)} />
              </>
            ) : (
              <InfoRow label="IGST" value={currency(purchase.totalIgst)} />
            )}

            <InfoRow label="Total GST" value={currency(purchase.totalTax)} />
            <InfoRow label="Tax Type" value={taxType} />
          </Section>

          <Section
            title="Amount Summary"
            icon={<IndianRupee size={19} className="text-blue-600" />}
          >
            <InfoRow label="Subtotal" value={currency(purchase.subtotal)} />
            <InfoRow
              label="Discount"
              value={currency(purchase.totalDiscount)}
            />
            <InfoRow
              label="Taxable Value"
              value={currency(purchase.taxableValue)}
            />
            <InfoRow label="Total GST" value={currency(purchase.totalTax)} />
            <InfoRow
              label="Other Charges"
              value={currency(purchase.otherCharges)}
            />
            <InfoRow label="Round Off" value={currency(purchase.roundOff)} />

            <div className="mt-3 flex justify-between border-t border-gray-200 pt-4 print:pt-2">
              <span className="font-bold text-gray-900">Grand Total</span>
              <span className="text-xl font-bold text-blue-700 print:text-base print:text-black">
                {currency(purchase.grandTotal)}
              </span>
            </div>
          </Section>
        </div>

        {/* NOTES */}

        {purchase.notes && (
          <Section title="Purchase Notes" className="print:hidden ">
            <p className="text-sm text-gray-600">{purchase.notes}</p>
          </Section>
        )}

        {/* PAYMENT HISTORY */}

        <Section
          title="Payment History"
          icon={<CreditCard size={19} className="text-blue-600" />}
          className="print:hidden"
        >
          <p className="mb-3 text-xs text-gray-500">
            {payments.length} payment records
          </p>

          {payments.length === 0 ? (
            <p className="py-5 text-center text-sm text-gray-500">
              No payments recorded.
            </p>
          ) : (
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full min-w-[650px] text-left text-sm print:min-w-0 print:text-[10px]">
                <thead>
                  <tr className="border-y border-gray-200 bg-gray-50 text-xs uppercase text-gray-500 print:bg-gray-100">
                    <th className="px-3 py-3">Payment Number</th>
                    <th className="px-3 py-3">Date</th>
                    <th className="px-3 py-3">Mode</th>
                    <th className="px-3 py-3">Reference</th>
                    <th className="px-3 py-3 text-right">Amount</th>
                    <th className="px-3 py-3 text-right print:hidden">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {payments.map((payment) => (
                    <tr
                      key={payment._id}
                      className="border-b border-gray-100 print:border-gray-300"
                    >
                      <td className="px-3 py-3 font-medium">
                        {payment.paymentNumber}
                      </td>
                      <td className="px-3 py-3">
                        {dateFormat(payment.paymentDate)}
                      </td>
                      <td className="px-3 py-3">{payment.paymentMode}</td>
                      <td className="px-3 py-3">
                        {payment.transactionReference || "-"}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-green-700 print:text-black">
                        {currency(payment.amount)}
                      </td>
                      <td className="px-3 py-3 text-right print:hidden">
                        <button
                          onClick={() => handleCancelPayment(payment._id)}
                          disabled={actionLoading || payment.isCancelled}
                          className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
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

        {/* PAYMENT FORM - SCREEN ONLY */}

        {showPaymentForm && purchase.purchaseStatus === "RECEIVED" && (
          <div className="rounded-xl border border-blue-200 bg-white p-5 shadow-sm print:hidden">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">
                  Add Supplier Payment
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Remaining balance: {currency(purchase.balanceDue)}
                </p>
              </div>

              <button
                onClick={() => setShowPaymentForm(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <XCircle size={20} />
              </button>
            </div>

            <form onSubmit={handleAddPayment}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Payment Amount *
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    max={purchase.balanceDue}
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Payment Mode *
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK">Bank Transfer</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Transaction Reference
                  </label>
                  <input
                    type="text"
                    value={transactionReference}
                    onChange={(e) => setTransactionReference(e.target.value)}
                    placeholder="UPI ID / Cheque number"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Notes
                  </label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="Payment remarks"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentForm(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Plus size={17} />
                  {actionLoading ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* SCREEN FOOTER */}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-5 print:hidden">
          <Link
            href="/admin/billing/purchases"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Purchase List
          </Link>

          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-700"
          >
            <Printer size={17} />
            Print Purchase
          </button>
        </div>
      </div>

      {/* =================================================
          PROFESSIONAL PRINT STYLES
      ================================================= */}

      <style jsx global>{`
        @page {
          size: A4 portrait;
          margin: 5mm;
        }

        @media print {
          html,
          body {
            width: 100% !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            font-size: 8px !important;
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
            position: static !important;
            width: 100% !important;
            max-width: none !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            font-size: 8px !important;
            line-height: 1.2 !important;
            color: #111 !important;
            background: white !important;
          }

          #purchase-print-area .print\:hidden,
          #purchase-print-area .no-print {
            display: none !important;
          }

          #purchase-print-area .space-y-6 > :not([hidden]) ~ :not([hidden]) {
            margin-top: 5px !important;
          }

          #purchase-print-area .space-y-4 > :not([hidden]) ~ :not([hidden]) {
            margin-top: 4px !important;
          }

          #purchase-print-area h1 {
            font-size: 15px !important;
            line-height: 1.2 !important;
            margin: 2px 0 !important;
          }

          #purchase-print-area h2 {
            font-size: 10px !important;
            line-height: 1.2 !important;
          }

          #purchase-print-area h3 {
            font-size: 9px !important;
          }

          #purchase-print-area p,
          #purchase-print-area span {
            line-height: 1.2 !important;
          }

          #purchase-print-area section,
          #purchase-print-area .rounded-xl,
          #purchase-print-area .rounded-lg {
            margin-bottom: 3px !important;
            padding: 4px !important;
            box-shadow: none !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          #purchase-print-area section > div:first-child {
            padding: 4px 6px !important;
          }

          #purchase-print-area section > div:last-child {
            padding: 5px 6px !important;
          }

          #purchase-print-area .grid {
            gap: 5px !important;
          }

          #purchase-print-area table {
            width: 100% !important;
            min-width: 0 !important;
            border-collapse: collapse !important;
            table-layout: fixed !important;
            font-size: 7px !important;
          }

          #purchase-print-area th,
          #purchase-print-area td {
            padding: 4px 3px !important;
            overflow-wrap: anywhere !important;
            white-space: normal !important;
          }

          #purchase-print-area button,
          #purchase-print-area a {
            display: none !important;
          }

          #purchase-print-area svg {
            width: 11px !important;
            height: 11px !important;
          }

          #purchase-print-area .text-xl {
            font-size: 13px !important;
          }

          #purchase-print-area .text-2xl {
            font-size: 15px !important;
          }

          #purchase-print-area .text-sm {
            font-size: 8px !important;
          }

          #purchase-print-area .text-xs {
            font-size: 7px !important;
          }
        }
      `}</style>
    </>
  );
}
