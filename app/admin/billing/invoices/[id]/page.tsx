"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Printer,
  RefreshCw,
  FileText,
  MapPin,
  Phone,
  Mail,
  Building2,
  CreditCard,
} from "lucide-react";

type InvoiceItem = {
  productId: string;
  name: string;
  description?: string;
  sku?: string;
  hsnSacCode?: string;
  productType?: string;
  quantity: number;
  unit: string;
  rate: number;
  discount: number;
  gstRate: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  taxType: string;
};

type Address = {
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  district?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  country?: string;
};

type Invoice = {
  _id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string | null;
  invoiceType: string;
  status: string;
  paymentStatus: string;
  sellerSnapshot: any;
  customerSnapshot: any;
  placeOfSupply: string;
  placeOfSupplyStateCode: string;
  supplyType: string;
  items: InvoiceItem[];
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  roundOff: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  cancellationReason?: string;
  notes?: string;
  terms?: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const dateFormat = (date?: string | null) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const addressText = (address: Address) =>
  [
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

export default function InvoiceDetailsPage() {
  const params = useParams();
  const router = useRouter();

  const invoiceId = params.id as string;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusError, setStatusError] = useState("");

  const fetchInvoice = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`/api/admin/billing/invoices/${invoiceId}`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Invoice fetch failed.");
      }

      setInvoice(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    if (invoiceId) fetchInvoice();
  }, [invoiceId, fetchInvoice]);


  const handleInvoiceAction = async (action: "ISSUE" | "CANCEL") => {
    if (!invoice || updatingStatus) return;

    let cancellationReason = "";

    if (action === "ISSUE") {
      const confirmed = window.confirm(
        `Are you sure you want to issue invoice ${invoice.invoiceNumber}?`
      );

      if (!confirmed) return;
    }

    if (action === "CANCEL") {
      cancellationReason =
        window
          .prompt("Enter cancellation reason (minimum 5 characters):")
          ?.trim() || "";

      if (cancellationReason.length < 5) {
        setStatusError("Cancellation reason must be at least 5 characters.");
        return;
      }

      const confirmed = window.confirm(
        `Are you sure you want to cancel invoice ${invoice.invoiceNumber}?`
      );

      if (!confirmed) return;
    }

    try {
      setUpdatingStatus(true);
      setStatusError("");
      setStatusMessage("");

      const response = await fetch(`/api/admin/billing/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          action,
          ...(action === "CANCEL" ? { cancellationReason } : {}),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Invoice status update failed.");
      }

      setStatusMessage(result.message || "Invoice updated successfully.");

      await fetchInvoice();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Print a separate document with the original page styles.
  const handlePrint = async () => {
    if (!invoice || printing) return;

    const invoiceElement = document.querySelector(".invoice-paper");

    if (!invoiceElement) {
      alert("Invoice content not found.");
      return;
    }

    const printWindow = window.open("", "_blank", "width=1100,height=850");

    if (!printWindow) {
      alert("Please allow popups to print the invoice.");
      return;
    }

    setPrinting(true);

    try {
      // Copy the actual application stylesheets and style tags.
      const styles = Array.from(
        document.querySelectorAll('link[rel="stylesheet"], style')
      )
        .map((element) => element.outerHTML)
        .join("\n");

      const printCSS = `
        <style>
          @page {
            size: A4 portrait;
            margin: 9mm;
          }

          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            min-height: 0 !important;
            background: #ffffff !important;
            color: #111827 !important;
            font-family: Arial, Helvetica, sans-serif;
          }

          body {
            padding: 0 !important;
          }

          .invoice-paper {
            display: block !important;
            position: relative !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 auto !important;
            padding: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            overflow: visible !important;
            background: #ffffff !important;
          }

          .invoice-paper table {
            display: table !important;
            width: 100% !important;
            min-width: 0 !important;
            table-layout: fixed !important;
            border-collapse: collapse !important;
          }

          .invoice-paper thead {
            display: table-header-group !important;
          }

          .invoice-paper tbody {
            display: table-row-group !important;
          }

          .invoice-paper tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }

          .invoice-paper th,
          .invoice-paper td {
            overflow-wrap: anywhere !important;
            vertical-align: middle !important;
          }

          .invoice-paper .overflow-x-auto {
            overflow: visible !important;
          }

          .invoice-paper .max-w-md {
            max-width: 100% !important;
          }

          .invoice-paper .no-print {
            display: none !important;
          }

          @media print {
            html, body {
              height: auto !important;
              overflow: visible !important;
            }
          }
        </style>
      `;

      printWindow.document.open();

      printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="en">
          <head>
            <meta charset="UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <title>${invoice.invoiceNumber}</title>
            ${styles}
            ${printCSS}
          </head>
          <body>
            ${invoiceElement.outerHTML}
          </body>
        </html>
      `);

      printWindow.document.close();

      // Wait for copied CSS and fonts before opening print dialog.
      const links = Array.from(
        printWindow.document.querySelectorAll<HTMLLinkElement>(
          'link[rel="stylesheet"]'
        )
      );

      await Promise.all(
        links.map(
          (link) =>
            new Promise<void>((resolve) => {
              if (link.sheet) {
                resolve();
                return;
              }

              link.addEventListener("load", () => resolve(), {
                once: true,
              });

              link.addEventListener("error", () => resolve(), {
                once: true,
              });

              window.setTimeout(resolve, 5000);
            })
        )
      );

      if (printWindow.document.fonts?.ready) {
        await printWindow.document.fonts.ready;
      }

      await new Promise((resolve) => window.setTimeout(resolve, 500));

      printWindow.focus();
      printWindow.print();

      printWindow.onafterprint = () => {
        printWindow.close();
      };
    } catch (err) {
      console.error("INVOICE PRINT ERROR:", err);
      printWindow.close();
      alert("Unable to prepare invoice for printing.");
    } finally {
      setPrinting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        <span className="text-sm text-gray-600">Loading invoice...</span>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="font-semibold text-red-700">
            {error || "Invoice not found."}
          </p>

          <button
            onClick={() => router.back()}
            className="mt-4 rounded-lg bg-white px-4 py-2 text-sm font-medium"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const seller = invoice.sellerSnapshot || {};
  const customer = invoice.customerSnapshot || {};
  const bank = seller.bankDetails || {};

  const billingAddress = customer.billingAddress || {};
  const isIntraState = invoice.supplyType === "INTRA_STATE";

  const sellerAddress = [
    seller.address,
    seller.city,
    seller.district,
    seller.state,
    seller.pincode,
    seller.country,
  ]
    .filter(Boolean)
    .join(", ");

  const statusColor =
    invoice.status === "ISSUED"
      ? "bg-green-100 text-green-700"
      : invoice.status === "CANCELLED"
        ? "bg-red-100 text-red-700"
        : "bg-amber-100 text-amber-700";

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-6">
      {/* Page Actions */}
      <div className="no-print mx-auto mb-6 flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div>
          <button
            onClick={() => router.push("/admin/billing/invoices")}
            className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Invoices
          </button>

          <h1 className="text-2xl font-bold text-slate-900">Invoice Preview</h1>

          <p className="mt-1 text-sm text-slate-500">{invoice.invoiceNumber}</p>
        </div>

        <button
          onClick={handlePrint}
          disabled={printing}
          className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {printing ? (
            <RefreshCw size={18} className="animate-spin" />
          ) : (
            <Printer size={18} />
          )}
          {printing ? "Preparing..." : "Print Invoice"}

        </button>
      </div>

      {/* Invoice Document */}
      <main className="invoice-paper mx-auto max-w-6xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-10">
        {/* Invoice Header */}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-slate-800 pb-6">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-blue-700">
              <FileText size={20} />
              <span className="text-xs font-bold uppercase tracking-widest">
                GST Billing
              </span>
            </div>

            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
              {invoice.invoiceType === "BILL_OF_SUPPLY"
                ? "BILL OF SUPPLY"
                : "TAX INVOICE"}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Original for Recipient
            </p>
          </div>

          <div className="min-w-[220px] text-right">
            <h3 className="text-xl font-extrabold text-slate-900">
              {seller.tradeName || seller.legalName}
            </h3>

            <div className="mt-3 space-y-1 text-sm text-slate-600">
              <p>
                Invoice No:{" "}
                <strong className="text-slate-900">
                  {invoice.invoiceNumber}
                </strong>
              </p>
              <p>
                Invoice Date:{" "}
                <strong className="text-slate-900">
                  {dateFormat(invoice.invoiceDate)}
                </strong>
              </p>
              <p>
                Due Date:{" "}
                <strong className="text-slate-900">
                  {dateFormat(invoice.dueDate)}
                </strong>
              </p>
            </div>

            <span
              className={`mt-3 inline-block rounded-full px-4 py-1.5 text-xs font-bold ${statusColor}`}
            >
              {invoice.status}
            </span>
          </div>
        </header>

        {/* Supplier and Customer */}
        <section className="grid gap-6 border-b border-slate-200 py-6 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="mb-3 flex items-center gap-2 text-blue-700">
              <Building2 size={17} />
              <h3 className="text-xs font-bold uppercase tracking-wider">
                Supplier Details
              </h3>
            </div>

            <h4 className="text-base font-bold text-slate-900">
              {seller.legalName}
            </h4>

            {seller.tradeName && seller.tradeName !== seller.legalName && (
              <p className="text-sm text-slate-600">{seller.tradeName}</p>
            )}

            <p className="mt-2 flex items-start gap-2 text-sm leading-6 text-slate-600">
              <MapPin size={15} className="mt-1 shrink-0" />
              {sellerAddress}
            </p>

            <div className="mt-3 space-y-1.5 text-sm text-slate-700">
              <p>
                <strong>GSTIN:</strong> {seller.gstin || "—"}
              </p>
              <p>
                <strong>PAN:</strong> {seller.pan || "—"}
              </p>
              <p className="flex items-center gap-2">
                <Phone size={14} />
                {seller.phone || "—"}
              </p>
              <p className="flex items-center gap-2 break-all">
                <Mail size={14} />
                {seller.email || "—"}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <div className="mb-3 flex items-center gap-2 text-blue-700">
              <Building2 size={17} />
              <h3 className="text-xs font-bold uppercase tracking-wider">
                Bill To / Customer Details
              </h3>
            </div>

            <h4 className="text-base font-bold text-slate-900">
              {customer.businessName || customer.customerName}
            </h4>

            {customer.businessName &&
              customer.customerName !== customer.businessName && (
                <p className="text-sm text-slate-600">
                  {customer.customerName}
                </p>
              )}

            <p className="mt-2 flex items-start gap-2 text-sm leading-6 text-slate-600">
              <MapPin size={15} className="mt-1 shrink-0" />
              {addressText(billingAddress)}
            </p>

            <div className="mt-3 space-y-1.5 text-sm text-slate-700">
              <p>
                <strong>GSTIN:</strong> {customer.gstin || "Unregistered"}
              </p>
              <p>
                <strong>Customer Type:</strong> {customer.customerType || "—"}
              </p>
              <p className="flex items-center gap-2">
                <Phone size={14} />
                {customer.phone || "—"}
              </p>
              <p className="flex items-center gap-2 break-all">
                <Mail size={14} />
                {customer.email || "—"}
              </p>
            </div>
          </div>
        </section>

        {/* Supply Information */}
        <section className="grid grid-cols-1 gap-3 border-b border-slate-200 py-5 sm:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Place of Supply
            </p>
            <p className="mt-1 font-bold text-slate-900">
              {invoice.placeOfSupply} ({invoice.placeOfSupplyStateCode})
            </p>
          </div>

          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Supply Type
            </p>
            <p className="mt-1 font-bold text-slate-900">
              {invoice.supplyType.replace("_", " ")}
            </p>
          </div>

          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Invoice Status
            </p>
            <p className="mt-1 font-bold text-slate-900">{invoice.status}</p>
          </div>
        </section>

        {/* Items */}
        <section className="mt-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
              Invoice Items
            </h3>
            <span className="text-xs text-slate-500">
              {invoice.items.length} item(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] border-collapse text-sm">
              <colgroup>
                <col style={{ width: "4%" }} />
                <col style={{ width: "23%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "10%" }} />
                <col style={{ width: "9%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "14%" }} />
              </colgroup>

              <thead>
                <tr className="bg-slate-800 text-left text-xs uppercase text-white">
                  <th className="border border-slate-700 p-3">#</th>
                  <th className="border border-slate-700 p-3">Description</th>
                  <th className="border border-slate-700 p-3">HSN/SAC</th>
                  <th className="border border-slate-700 p-3 text-right">
                    Qty
                  </th>
                  <th className="border border-slate-700 p-3 text-right">
                    Rate
                  </th>
                  <th className="border border-slate-700 p-3 text-right">
                    Discount
                  </th>
                  <th className="border border-slate-700 p-3 text-right">
                    Taxable Value
                  </th>
                  <th className="border border-slate-700 p-3 text-right">
                    GST
                  </th>
                  <th className="border border-slate-700 p-3 text-right">
                    Total
                  </th>
                </tr>
              </thead>

              <tbody>
                {invoice.items.map((item, index) => (
                  <tr
                    key={`${item.productId}-${index}`}
                    className="text-slate-700 even:bg-slate-50"
                  >
                    <td className="border border-slate-200 p-3">{index + 1}</td>

                    <td className="border border-slate-200 p-3">
                      <p className="font-bold text-slate-900">{item.name}</p>
                      {item.description && (
                        <p className="mt-1 text-xs text-slate-500">
                          {item.description}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-slate-400">
                        SKU: {item.sku || "—"}
                      </p>
                    </td>

                    <td className="border border-slate-200 p-3">
                      {item.hsnSacCode || "—"}
                    </td>

                    <td className="border border-slate-200 p-3 text-right">
                      {item.quantity} {item.unit}
                    </td>

                    <td className="border border-slate-200 p-3 text-right">
                      {money(item.rate)}
                    </td>

                    <td className="border border-slate-200 p-3 text-right">
                      {money(item.discount)}
                    </td>

                    <td className="border border-slate-200 p-3 text-right">
                      {money(item.taxableValue)}
                    </td>

                    <td className="border border-slate-200 p-3 text-right">
                      {item.gstRate}%
                    </td>

                    <td className="border border-slate-200 p-3 text-right font-bold">
                      {money(item.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Summary */}
        <section className="mt-7 flex justify-end">
          <div className="w-full max-w-md">
            <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-slate-800">
              Invoice Summary
            </h3>

            <div className="space-y-3 border-b border-slate-200 pb-4 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Subtotal</span>
                <strong>{money(invoice.subtotal)}</strong>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Total Discount</span>
                <strong>{money(invoice.totalDiscount)}</strong>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Taxable Amount</span>
                <strong>{money(invoice.taxableAmount)}</strong>
              </div>

              {isIntraState ? (
                <>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-600">Total CGST</span>
                    <strong>{money(invoice.totalCgst)}</strong>
                  </div>

                  <div className="flex justify-between gap-4">
                    <span className="text-slate-600">Total SGST</span>
                    <strong>{money(invoice.totalSgst)}</strong>
                  </div>
                </>
              ) : (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-600">Total IGST</span>
                  <strong>{money(invoice.totalIgst)}</strong>
                </div>
              )}

              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Round Off</span>
                <strong>{money(invoice.roundOff)}</strong>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-4 rounded-lg bg-blue-50 p-4">
              <span className="font-bold text-slate-900">Grand Total</span>
              <span className="text-xl font-extrabold text-blue-700">
                {money(invoice.grandTotal)}
              </span>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Amount Paid</span>
                <strong>{money(invoice.amountPaid)}</strong>
              </div>

              <div className="flex justify-between gap-4">
                <span className="font-bold text-slate-900">Balance Due</span>
                <strong className="text-red-600">
                  {money(invoice.balanceDue)}
                </strong>
              </div>

              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Payment Status</span>
                <strong>{invoice.paymentStatus}</strong>
              </div>
            </div>
          </div>
        </section>

        {/* Bank Details */}
        {(bank.bankName || bank.accountNumber || bank.ifsc) && (
          <section className="mt-8 border-t border-slate-200 pt-5">
            <div className="mb-3 flex items-center gap-2">
              <CreditCard size={17} className="text-blue-700" />
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-800">
                Bank Details
              </h3>
            </div>

            <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-2 md:grid-cols-3">
              <p>
                <strong>Bank:</strong> {bank.bankName || "—"}
              </p>
              <p>
                <strong>Account Holder:</strong> {bank.accountHolder || "—"}
              </p>
              <p>
                <strong>Account Number:</strong> {bank.accountNumber || "—"}
              </p>
              <p>
                <strong>IFSC:</strong> {bank.ifsc || "—"}
              </p>
              <p>
                <strong>Branch:</strong> {bank.branch || "—"}
              </p>
            </div>
          </section>
        )}

        {/* Notes and Terms */}
        {(invoice.notes || invoice.terms) && (
          <section className="mt-8 grid gap-6 border-t border-slate-200 pt-5 md:grid-cols-2">
            {invoice.notes && (
              <div>
                <h3 className="mb-2 text-sm font-bold text-slate-800">Notes</h3>
                <p className="whitespace-pre-wrap text-sm text-slate-600">
                  {invoice.notes}
                </p>
              </div>
            )}

            {invoice.terms && (
              <div>
                <h3 className="mb-2 text-sm font-bold text-slate-800">
                  Terms & Conditions
                </h3>
                <p className="whitespace-pre-wrap text-sm text-slate-600">
                  {invoice.terms}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Signature */}
        <section className="mt-12 flex justify-end">
          <div className="w-64 border-t border-slate-300 pt-3 text-center">
            <p className="font-bold text-slate-900">For {seller.legalName}</p>
            <p className="mt-10 text-sm text-slate-500">Authorized Signatory</p>
          </div>
        </section>

        <footer className="mt-10 border-t border-slate-200 pt-4 text-center text-xs text-slate-400">
          This is a computer-generated invoice.
        </footer>
      </main>
    </div>
  );
}
