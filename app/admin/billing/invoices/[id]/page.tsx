"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Printer, RefreshCw, CreditCard } from "lucide-react";

type InvoiceItem = {
  productId: string;
  name: string;
  description?: string;
  sku?: string;
  hsnSacCode?: string;
  mrp?: number;
  weight?: string;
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
type CopyType =
  | "ORIGINAL FOR RECIPIENT"
  | "DUPLICATE FOR TRANSPORTER"
  | "TRIPLICATE FOR SUPPLIER";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
const number = (value: unknown) => Number(value) || 0;
const dateFormat = (date?: string | null) =>
  date
    ? new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "—";
const addressText = (a: any = {}) =>
  [
    a.addressLine1,
    a.addressLine2,
    a.city,
    a.district,
    a.state,
    a.pincode,
    a.country,
  ]
    .filter(Boolean)
    .join(", ") || "—";

function amountInWords(value: number) {
  const n = Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  const whole = Math.floor(n);
  const paise = Math.round((n - whole) * 100);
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
  const underThousand = (x: number): string => {
    let out = "";
    if (x >= 100) out += `${ones[Math.floor(x / 100)]} Hundred `;
    x %= 100;
    if (x >= 20) out += `${tens[Math.floor(x / 10)]} ${ones[x % 10]} `;
    else if (x > 0) out += `${ones[x]} `;
    return out.trim();
  };
  const indian = (x: number): string => {
    if (!x) return "Zero";
    const parts: string[] = [];
    const crore = Math.floor(x / 10000000);
    x %= 10000000;
    const lakh = Math.floor(x / 100000);
    x %= 100000;
    const thousand = Math.floor(x / 1000);
    x %= 1000;
    if (crore) parts.push(`${underThousand(crore)} Crore`);
    if (lakh) parts.push(`${underThousand(lakh)} Lakh`);
    if (thousand) parts.push(`${underThousand(thousand)} Thousand`);
    if (x) parts.push(underThousand(x));
    return parts.join(" ");
  };
  return `${indian(whole)} Rupees${paise ? ` and ${indian(paise)} Paise` : ""} Only`;
}

function buildUpiPaymentUrl({
  upiId,
  payeeName,
  amount,
  invoiceNumber,
}: {
  upiId: string;
  payeeName: string;
  amount: number;
  invoiceNumber: string;
}) {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: payeeName.trim() || "Merchant",
    am: amount.toFixed(2),
    cu: "INR",
    tn: `Invoice ${invoiceNumber}`,
  });

  return `upi://pay?${params.toString()}`;
}

function buildUpiQrImageUrl(upiPaymentUrl: string) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
    upiPaymentUrl
  )}`;
}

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
  const [copyType, setCopyType] = useState<CopyType>("ORIGINAL FOR RECIPIENT");
  const [printMode, setPrintMode] = useState<"A4" | "THERMAL_80MM">("A4");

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
      if (!response.ok || !result.success)
        throw new Error(result.message || "Invoice fetch failed.");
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
    if (
      action === "ISSUE" &&
      !window.confirm(
        `Are you sure you want to issue invoice ${invoice.invoiceNumber}?`
      )
    )
      return;
    if (action === "CANCEL") {
      cancellationReason =
        window
          .prompt("Enter cancellation reason (minimum 5 characters):")
          ?.trim() || "";
      if (cancellationReason.length < 5) {
        setStatusError("Cancellation reason must be at least 5 characters.");
        return;
      }
      if (
        !window.confirm(
          `Are you sure you want to cancel invoice ${invoice.invoiceNumber}?`
        )
      )
        return;
    }
    try {
      setUpdatingStatus(true);
      setStatusError("");
      setStatusMessage("");
      const response = await fetch(`/api/admin/billing/invoices/${invoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action,
          ...(action === "CANCEL" ? { cancellationReason } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success)
        throw new Error(result.message || "Invoice status update failed.");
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

  const handlePrint = async () => {
    if (!invoice || printing) return;
    const element = document.querySelector<HTMLElement>(".invoice-paper");
    if (!element) {
      window.alert("Invoice content not found.");
      return;
    }
    const printWindow = window.open("", "_blank", "width=1100,height=850");
    if (!printWindow) {
      window.alert("Please allow popups to print the invoice.");
      return;
    }
    setPrinting(true);
    try {
      const styles = Array.from(
        document.querySelectorAll('link[rel="stylesheet"], style')
      )
        .map((el) => el.outerHTML)
        .join("\n");
      const thermal = printMode === "THERMAL_80MM";
      const printCSS = `<style>
        @page{size:${thermal ? "80mm auto" : "A4 portrait"};margin:${thermal ? "3mm" : "8mm"}}
        *{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
        html,body{margin:0!important;padding:0!important;background:#fff!important;color:#111!important;font-family:Arial,Helvetica,sans-serif;font-size:${thermal ? "9px" : "10px"}}
        .invoice-paper{width:${thermal ? "74mm" : "100%"}!important;max-width:none!important;margin:0 auto!important;padding:${thermal ? "2mm" : "0"}!important;border:0!important;border-radius:0!important;box-shadow:none!important;overflow:visible!important}
        .thermal-receipt{break-inside:avoid!important;page-break-inside:avoid!important;font-size:9px!important}
        .thermal-receipt table{table-layout:fixed!important}
        .thermal-receipt td,.thermal-receipt th{padding:3px 1px!important;overflow-wrap:anywhere!important}
        .thermal-receipt *{max-width:100%!important}
        .invoice-paper table{width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse!important}
        .invoice-paper thead{display:table-header-group!important}.invoice-paper tr{break-inside:avoid;page-break-inside:avoid}
        .invoice-paper th,.invoice-paper td{overflow-wrap:anywhere;vertical-align:middle;padding:${thermal ? "3px 2px" : "6px 4px"}!important}
        .invoice-paper .thermal-hide{display:${thermal ? "none" : "block"}!important}
        .invoice-paper .thermal-stack{display:${thermal ? "block" : "grid"}!important;grid-template-columns:1fr!important}
        .invoice-paper .thermal-stack>div{border-right:0!important;border-left:0!important}
        .no-print{display:none!important}.print-copy{display:block!important}
        .invoice-paper .screen-only{display:none!important}
        @media print{html,body{height:auto!important;overflow:visible!important}}
      </style>`;
      printWindow.document.open();
      printWindow.document.write(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${invoice.invoiceNumber}</title>${styles}${printCSS}</head><body>${element.outerHTML}</body></html>`
      );
      printWindow.document.close();
      const links = Array.from(
        printWindow.document.querySelectorAll<HTMLLinkElement>(
          'link[rel="stylesheet"]'
        )
      );
      await Promise.all(
        links.map(
          (link) =>
            new Promise<void>((resolve) => {
              if (link.sheet) return resolve();
              link.addEventListener("load", () => resolve(), { once: true });
              link.addEventListener("error", () => resolve(), { once: true });
              window.setTimeout(resolve, 4000);
            })
        )
      );
      if (printWindow.document.fonts?.ready)
        await printWindow.document.fonts.ready;
      await new Promise((resolve) => window.setTimeout(resolve, 300));
      printWindow.focus();
      printWindow.print();
      printWindow.onafterprint = () => printWindow.close();
    } catch (err) {
      console.error("INVOICE PRINT ERROR:", err);
      printWindow.close();
      window.alert("Unable to prepare invoice for printing.");
    } finally {
      setPrinting(false);
    }
  };

  if (loading)
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-600">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
        Loading invoice...
      </div>
    );
  if (error || !invoice)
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

  const seller = invoice.sellerSnapshot || {};
  const customer = invoice.customerSnapshot || {};
  const isUnregistered = customer.customerType === "UNREGISTERED";
  const bank = seller.bankDetails || {};
  const billingAddress = customer.billingAddress || {};
  const outstandingAmount = Math.max(
    0,
    number(invoice.balanceDue) > 0
      ? number(invoice.balanceDue)
      : number(invoice.grandTotal) - number(invoice.amountPaid)
  );
  const upiPaymentUrl =
    bank.upiId && outstandingAmount > 0
      ? buildUpiPaymentUrl({
          upiId: String(bank.upiId),
          payeeName: String(seller.tradeName || seller.legalName || "Merchant"),
          amount: outstandingAmount,
          invoiceNumber: invoice.invoiceNumber,
        })
      : "";
  const upiQrImageUrl = upiPaymentUrl ? buildUpiQrImageUrl(upiPaymentUrl) : "";
  const isIntraState = invoice.supplyType === "INTRA_STATE";
  const sellerAddress =
    [
      seller.address,
      seller.addressLine2,
      seller.city,
      seller.district,
      seller.state,
      seller.pincode,
      seller.country,
    ]
      .filter(Boolean)
      .join(", ") || "—";
  const customerAddress = addressText(billingAddress);
  const statusColor =
    invoice.status === "ISSUED"
      ? "bg-green-100 text-green-700"
      : invoice.status === "CANCELLED"
        ? "bg-red-100 text-red-700"
        : "bg-amber-100 text-amber-700";
  const taxGroups = invoice.items.reduce<
    Record<
      string,
      {
        rate: number;
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
      }
    >
  >((acc, item) => {
    const key = String(number(item.gstRate));
    if (!acc[key])
      acc[key] = {
        rate: number(item.gstRate),
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
      };
    acc[key].taxable += number(item.taxableValue);
    acc[key].cgst += number(item.cgstAmount);
    acc[key].sgst += number(item.sgstAmount);
    acc[key].igst += number(item.igstAmount);
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-6">
      <div className="no-print mx-auto mb-5 flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <div>
          <button
            onClick={() => router.push("/admin/distributor/invoices")}
            className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
          >
            <ArrowLeft size={16} />
            Back to Invoices
          </button>
          <h1 className="text-2xl font-bold text-slate-900">
            {isUnregistered ? "Sales Invoice" : "GST Tax Invoice"}
          </h1>
          <p className="text-sm text-slate-500">{invoice.invoiceNumber}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={printMode}
            onChange={(e) =>
              setPrintMode(e.target.value as "A4" | "THERMAL_80MM")
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
          >
            <option value="A4">A4 Full Page</option>
            <option value="THERMAL_80MM">80mm Thermal</option>
          </select>
          <select
            value={copyType}
            onChange={(e) => setCopyType(e.target.value as CopyType)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
          >
            <option>ORIGINAL FOR RECIPIENT</option>
            <option>DUPLICATE FOR TRANSPORTER</option>
            <option>TRIPLICATE FOR SUPPLIER</option>
          </select>
          <button
            onClick={handlePrint}
            disabled={printing}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {printing ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Printer size={17} />
            )}
            {printing
              ? "Preparing..."
              : `Print / Save ${printMode === "A4" ? "A4 PDF" : "80mm Receipt"}`}
          </button>
        </div>
      </div>
      {(statusMessage || statusError) && (
        <div
          className={`no-print mx-auto mb-4 max-w-5xl rounded-lg p-3 text-sm ${statusError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}
        >
          {statusError || statusMessage}
        </div>
      )}
      <div className="no-print mx-auto mb-4 flex max-w-5xl flex-wrap gap-2">
        {invoice.status === "DRAFT" && (
          <button
            disabled={updatingStatus}
            onClick={() => handleInvoiceAction("ISSUE")}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {updatingStatus ? "Please wait..." : "Issue Invoice"}
          </button>
        )}
        {invoice.status === "ISSUED" && (
          <button
            disabled={updatingStatus}
            onClick={() => handleInvoiceAction("CANCEL")}
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
          >
            {updatingStatus ? "Please wait..." : "Cancel Invoice"}
          </button>
        )}
        <span
          className={`rounded-lg px-3 py-2 text-xs font-bold ${statusColor}`}
        >
          STATUS: {invoice.status}
        </span>
      </div>

      {printMode === "THERMAL_80MM" ? (
        <main className="invoice-paper thermal-receipt mx-auto w-full max-w-[74mm] border border-black bg-white p-2 text-[10px] leading-tight text-black shadow-sm">
          <header className="border-b border-dashed border-black pb-2 text-center">
            <h2 className="text-sm font-extrabold uppercase">
              {seller.tradeName || seller.legalName || "Business Name"}
            </h2>
            <p className="mt-1 whitespace-pre-wrap text-[9px]">
              {sellerAddress}
            </p>
            {seller.phone && <p className="mt-1">Phone: {seller.phone}</p>}
            <p className="mt-2 text-xs font-black">
              {isUnregistered
                ? "SALES INVOICE"
                : invoice.invoiceType === "BILL_OF_SUPPLY"
                  ? "BILL OF SUPPLY"
                  : "TAX INVOICE"}
            </p>
            <p className="mt-1 font-bold">Invoice: {invoice.invoiceNumber}</p>
            <p>Date: {dateFormat(invoice.invoiceDate)}</p>
          </header>

          <section className="border-b border-dashed border-black py-2">
            <p className="font-bold">Customer</p>
            <p>{customer.businessName || customer.customerName || "—"}</p>
            {customer.customerName &&
              customer.businessName &&
              customer.customerName !== customer.businessName && (
                <p>{customer.customerName}</p>
              )}
            <p className="whitespace-pre-wrap">{customerAddress}</p>
            {customer.phone && <p>Phone: {customer.phone}</p>}
            {!isUnregistered && customer.gstin && (
              <p>GSTIN: {customer.gstin}</p>
            )}
            <p className="mt-1">Payment: {invoice.paymentStatus || "—"}</p>
          </section>

          <section className="py-2">
            <table className="w-full border-collapse text-[9px]">
              <colgroup>
                <col style={{ width: "58%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "28%" }} />
              </colgroup>
              <thead>
                <tr className="border-b border-black">
                  <th className="py-1 text-left">Item</th>
                  <th className="py-1 text-right">Qty</th>
                  <th className="py-1 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, index) => (
                  <tr
                    key={`${item.productId}-${index}`}
                    className="border-b border-dotted border-black"
                  >
                    <td className="py-1 pr-1 align-top">
                      <p className="font-bold break-words">
                        {index + 1}. {item.name}
                      </p>
                      {item.description && (
                        <p className="break-words">{item.description}</p>
                      )}
                      <p className="text-[8px]">
                        {item.weight ? `Weight: ${item.weight} | ` : ""}
                        MRP: ₹{number(item.mrp).toFixed(2)}
                      </p>
                      <p className="text-[8px]">
                        Rate: ₹{number(item.rate).toFixed(2)} | Disc: ₹
                        {number(item.discount).toFixed(2)}
                      </p>
                      {!isUnregistered && (
                        <p className="text-[8px]">
                          HSN: {item.hsnSacCode || "—"} | GST:{" "}
                          {number(item.gstRate)}%
                        </p>
                      )}
                    </td>
                    <td className="py-1 text-right align-top">
                      {number(item.quantity).toLocaleString("en-IN")}
                    </td>
                    <td className="py-1 text-right align-top font-bold">
                      ₹{number(item.totalAmount).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {!isUnregistered && (
            <section className="border-t border-dashed border-black py-2 text-[9px]">
              <p>Taxable: {money(invoice.taxableAmount)}</p>
              {isIntraState ? (
                <>
                  <p>CGST: {money(invoice.totalCgst)}</p>
                  <p>SGST: {money(invoice.totalSgst)}</p>
                </>
              ) : (
                <p>IGST: {money(invoice.totalIgst)}</p>
              )}
            </section>
          )}

          <section className="border-t border-black py-2 text-[10px]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <b>{money(invoice.subtotal)}</b>
            </div>
            <div className="flex justify-between">
              <span>Discount</span>
              <b>{money(invoice.totalDiscount)}</b>
            </div>
            {!isUnregistered && (
              <div className="flex justify-between">
                <span>Round Off</span>
                <b>{money(invoice.roundOff)}</b>
              </div>
            )}
            <div className="mt-1 flex justify-between border-y border-black py-1 text-xs font-black">
              <span>GRAND TOTAL</span>
              <span>{money(invoice.grandTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>Paid</span>
              <b>{money(invoice.amountPaid)}</b>
            </div>
            <div className="flex justify-between">
              <span>Balance Due</span>
              <b>{money(invoice.balanceDue)}</b>
            </div>
            <p className="mt-2 border-t border-dashed border-black pt-2 text-[9px]">
              Amount in Words: {amountInWords(invoice.grandTotal)}
            </p>
          </section>

          {(bank.bankName || bank.accountNumber || bank.ifsc || bank.upiId) && (
            <section className="border-t border-dashed border-black py-2 text-[9px]">
              <p className="mb-1 font-bold">PAYMENT DETAILS</p>
              {bank.bankName && <p>Bank: {bank.bankName}</p>}
              <p>Account: {bank.accountNumber || "—"}</p>
              <p>IFSC: {bank.ifsc || "—"}</p>
              {bank.upiId && <p>UPI: {bank.upiId}</p>}
            </section>
          )}

          {(invoice.notes || invoice.terms) && (
            <section className="border-t border-dashed border-black py-2 text-[9px]">
              {invoice.notes && <p>Note: {invoice.notes}</p>}
              {invoice.terms && <p>Terms: {invoice.terms}</p>}
            </section>
          )}

          <footer className="border-t border-black pt-2 text-center text-[9px]">
            {isUnregistered ? (
              <>
                <p>बिका हुआ माल वापस या बदला नहीं जाएगा।</p>
                <p className="mt-1">
                  बिल में किसी भी प्रकार की भूल-चूक के लिए क्षमा करें। कृपया
                  भुगतान एवं सामान प्राप्त करते समय जाँच लें।
                </p>
                <p className="mt-1">
                  धन्यवाद! आपके व्यापारिक सहयोग के लिए आभार।
                </p>
              </>
            ) : (
              <p>This is a computer-generated invoice.</p>
            )}
            <p className="mt-2 font-bold">
              For {seller.legalName || seller.tradeName || "Seller"}
            </p>
            <p className="mt-2 border-t border-black pt-1">
              Authorized Signatory
            </p>
          </footer>
          {invoice.status === "CANCELLED" && (
            <p className="mt-2 border-2 border-red-700 p-1 text-center font-black text-red-700">
              CANCELLED
            </p>
          )}
        </main>
      ) : (
        <main className="invoice-paper mx-auto max-w-5xl border border-black bg-white p-5 text-[11px] leading-snug text-black shadow-sm md:p-7">
          <div className="mb-2 flex items-center justify-between gap-2 text-[9px]">
            <span className="font-semibold">
              {isUnregistered ? "SALES INVOICE" : "GST TAX INVOICE"}
            </span>
            <span className="print-copy font-bold">{copyType}</span>
          </div>
          <header className="grid grid-cols-[1fr_auto] items-start gap-4 border border-black p-3">
            <div>
              <h2 className="text-xl font-extrabold uppercase">
                {seller.tradeName || seller.legalName || "Business Name"}
              </h2>
              <p className="mt-1 whitespace-pre-line">{sellerAddress}</p>
              {!isUnregistered && (
                <p className="mt-1">
                  <b>GSTIN:</b> {seller.gstin || "—"}{" "}
                  <span className="ml-3">
                    <b>PAN:</b> {seller.pan || "—"}
                  </span>
                </p>
              )}
              <p className="mt-1">
                <b>Phone:</b> {seller.phone || "—"}{" "}
                <span className="ml-3">
                  <b>Email:</b> {seller.email || "—"}
                </span>
              </p>
            </div>
            <div className="min-w-[175px] text-right">
              <h1 className="text-lg font-black tracking-wide">
                {isUnregistered
                  ? "SALES INVOICE"
                  : invoice.invoiceType === "BILL_OF_SUPPLY"
                    ? "BILL OF SUPPLY"
                    : "TAX INVOICE"}
              </h1>
              <p className="mt-1 font-bold">{copyType}</p>
              <p className="mt-3">
                <b>Invoice No.:</b> {invoice.invoiceNumber}
              </p>
              <p>
                <b>Date:</b> {dateFormat(invoice.invoiceDate)}
              </p>
              <p>
                <b>Due Date:</b> {dateFormat(invoice.dueDate)}
              </p>
            </div>
          </header>

          <section className="mt-2 grid grid-cols-2 border border-black">
            <div className="border-r border-black p-3">
              <h3 className="mb-2 border-b border-black pb-1 font-extrabold uppercase">
                Details of Receiver / Billed To
              </h3>
              <p className="font-bold">
                {customer.businessName || customer.customerName || "—"}
              </p>
              {customer.customerName &&
                customer.businessName &&
                customer.customerName !== customer.businessName && (
                  <p>{customer.customerName}</p>
                )}
              <p className="mt-1">{customerAddress}</p>
              {!isUnregistered && (
                <>
                  <p className="mt-1">
                    <b>GSTIN/UIN:</b> {customer.gstin || "—"}
                  </p>
                  <p>
                    <b>State:</b> {billingAddress.state || "—"}{" "}
                    <b className="ml-2">Code:</b>{" "}
                    {billingAddress.stateCode ||
                      invoice.placeOfSupplyStateCode ||
                      "—"}
                  </p>
                </>
              )}
              <p>
                <b>Phone:</b> {customer.phone || "—"}
              </p>
            </div>
            <div className="p-3">
              <h3 className="mb-2 border-b border-black pb-1 font-extrabold uppercase">
                Invoice & Supply Details
              </h3>
              {!isUnregistered && (
                <>
                  <p>
                    <b>Place of Supply:</b> {invoice.placeOfSupply || "—"}
                  </p>
                  <p>
                    <b>State Code:</b> {invoice.placeOfSupplyStateCode || "—"}
                  </p>
                  <p>
                    <b>Supply Type:</b>{" "}
                    {(invoice.supplyType || "—").replaceAll("_", " ")}
                  </p>
                  <p>
                    <b>Reverse Charge:</b> No
                  </p>
                </>
              )}
              <p>
                <b>Payment Status:</b> {invoice.paymentStatus || "—"}
              </p>
            </div>
          </section>

          <section className="mt-3">
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-black px-1.5 py-2">S.No.</th>
                  <th className="border border-black px-1.5 py-2 text-left">
                    Description of Goods / Services
                  </th>
                  {!isUnregistered && (
                    <th className="border border-black px-1.5 py-2">HSN/SAC</th>
                  )}
                  <th className="border border-black px-1.5 py-2">Weight</th>
                  <th className="border border-black px-1.5 py-2">Qty</th>
                  {!isUnregistered && (
                    <th className="border border-black px-1.5 py-2">Unit</th>
                  )}
                  <th className="border border-black px-1.5 py-2">MRP (₹)</th>
                  <th className="border border-black px-1.5 py-2 text-right">
                    Rate (₹)
                  </th>
                  <th className="border border-black px-1.5 py-2 text-right">
                    Discount (₹)
                  </th>
                  {!isUnregistered && (
                    <th className="border border-black px-1.5 py-2 text-right">
                      Taxable (₹)
                    </th>
                  )}
                  {!isUnregistered && (
                    <th className="border border-black px-1.5 py-2 text-right">
                      GST %
                    </th>
                  )}
                  <th className="border border-black px-1.5 py-2 text-right">
                    {isUnregistered ? "Amount (₹)" : "Total (₹)"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item, index) => (
                  <tr key={`${item.productId}-${index}`}>
                    <td className="border border-black px-1.5 py-2 text-center">
                      {index + 1}
                    </td>
                    <td className="border border-black px-1.5 py-2">
                      <b>{item.name}</b>
                      {item.description && (
                        <p className="mt-0.5">{item.description}</p>
                      )}
                      {item.sku && (
                        <p className="text-[8px]">SKU: {item.sku}</p>
                      )}
                    </td>
                    {!isUnregistered && (
                      <td className="border border-black px-1.5 py-2 text-center">
                        {item.hsnSacCode || "—"}
                      </td>
                    )}
                    <td className="border border-black px-1.5 py-2 text-center">
                      {item.weight || "—"}
                    </td>
                    <td className="border border-black px-1.5 py-2 text-right">
                      {number(item.quantity).toLocaleString("en-IN")}
                    </td>
                    {!isUnregistered && (
                      <td className="border border-black px-1.5 py-2 text-center">
                        {item.unit || "PCS"}
                      </td>
                    )}
                    <td className="border border-black px-1.5 py-2 text-right">
                      {number(item.mrp).toFixed(2)}
                    </td>
                    <td className="border border-black px-1.5 py-2 text-right">
                      {number(item.rate).toFixed(2)}
                    </td>
                    <td className="border border-black px-1.5 py-2 text-right">
                      {number(item.discount).toFixed(2)}
                    </td>
                    {!isUnregistered && (
                      <td className="border border-black px-1.5 py-2 text-right">
                        {number(item.taxableValue).toFixed(2)}
                      </td>
                    )}
                    {!isUnregistered && (
                      <td className="border border-black px-1.5 py-2 text-right">
                        {number(item.gstRate).toFixed(2)}%
                      </td>
                    )}
                    <td className="border border-black px-1.5 py-2 text-right font-bold">
                      {number(item.totalAmount).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section
            className={`mt-3 grid grid-cols-2 gap-3 ${isUnregistered ? "thermal-stack" : ""}`}
          >
            <div>
              {!isUnregistered && (
                <h3 className="mb-1 font-bold uppercase">Tax Summary</h3>
              )}
              {!isUnregistered && (
                <table className="w-full border-collapse text-[9px]">
                  <thead>
                    <tr>
                      <th className="border border-black p-1 text-left">
                        GST Rate
                      </th>
                      <th className="border border-black p-1 text-right">
                        Taxable Value
                      </th>
                      {isIntraState ? (
                        <>
                          <th className="border border-black p-1 text-right">
                            CGST
                          </th>
                          <th className="border border-black p-1 text-right">
                            SGST
                          </th>
                        </>
                      ) : (
                        <th className="border border-black p-1 text-right">
                          IGST
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(taxGroups)
                      .sort((a, b) => a.rate - b.rate)
                      .map((g) => (
                        <tr key={g.rate}>
                          <td className="border border-black p-1">{g.rate}%</td>
                          <td className="border border-black p-1 text-right">
                            {g.taxable.toFixed(2)}
                          </td>
                          {isIntraState ? (
                            <>
                              <td className="border border-black p-1 text-right">
                                {g.cgst.toFixed(2)}
                              </td>
                              <td className="border border-black p-1 text-right">
                                {g.sgst.toFixed(2)}
                              </td>
                            </>
                          ) : (
                            <td className="border border-black p-1 text-right">
                              {g.igst.toFixed(2)}
                            </td>
                          )}
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
              <div className="mt-3 border border-black p-2">
                <b>Amount in Words:</b>
                <p className="mt-1 capitalize">
                  {amountInWords(invoice.grandTotal)}
                </p>
              </div>
            </div>
            <div>
              <table className="w-full border-collapse text-[10px]">
                <tbody>
                  <tr>
                    <td className="border border-black p-2">Subtotal</td>
                    <td className="border border-black p-2 text-right">
                      {money(invoice.subtotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black p-2">Discount</td>
                    <td className="border border-black p-2 text-right">
                      {money(invoice.totalDiscount)}
                    </td>
                  </tr>
                  {!isUnregistered && (
                    <tr>
                      <td className="border border-black p-2">
                        Taxable Amount
                      </td>
                      <td className="border border-black p-2 text-right">
                        {money(invoice.taxableAmount)}
                      </td>
                    </tr>
                  )}
                  {!isUnregistered &&
                    (isIntraState ? (
                      <>
                        <tr>
                          <td className="border border-black p-2">CGST</td>
                          <td className="border border-black p-2 text-right">
                            {money(invoice.totalCgst)}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-black p-2">SGST</td>
                          <td className="border border-black p-2 text-right">
                            {money(invoice.totalSgst)}
                          </td>
                        </tr>
                      </>
                    ) : (
                      <tr>
                        <td className="border border-black p-2">IGST</td>
                        <td className="border border-black p-2 text-right">
                          {money(invoice.totalIgst)}
                        </td>
                      </tr>
                    ))}
                  {!isUnregistered && (
                    <tr>
                      <td className="border border-black p-2">Round Off</td>
                      <td className="border border-black p-2 text-right">
                        {money(invoice.roundOff)}
                      </td>
                    </tr>
                  )}
                  <tr className="bg-gray-100 font-extrabold">
                    <td className="border border-black p-2">GRAND TOTAL</td>
                    <td className="border border-black p-2 text-right text-sm">
                      {money(invoice.grandTotal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black p-2">Amount Paid</td>
                    <td className="border border-black p-2 text-right">
                      {money(invoice.amountPaid)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-black p-2">Balance Due</td>
                    <td className="border border-black p-2 text-right font-bold">
                      {money(invoice.balanceDue)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {(bank.bankName ||
            bank.accountHolder ||
            bank.accountNumber ||
            bank.ifsc ||
            bank.branch ||
            bank.upiId) && (
            <section className="mt-3 border border-black p-3">
              <h3 className="mb-2 flex items-center gap-2 font-bold uppercase">
                <CreditCard size={13} />
                Bank / Payment Details
              </h3>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                <p>
                  <b>Bank:</b> {bank.bankName || "—"}
                </p>
                <p>
                  <b>Account Holder:</b>{" "}
                  {bank.accountHolder || seller.legalName || "—"}
                </p>
                <p>
                  <b>A/c No.:</b> {bank.accountNumber || "—"}
                </p>
                <p>
                  <b>IFSC:</b> {bank.ifsc || "—"}
                </p>
                <p>
                  <b>Branch:</b> {bank.branch || "—"}
                </p>
                {bank.upiId && (
                  <p>
                    <b>UPI ID:</b> {bank.upiId}
                  </p>
                )}
              </div>

              {upiQrImageUrl && (
                <div className="mt-3 flex items-center gap-3 border-t border-dashed border-black pt-3">
                  <img
                    src={upiQrImageUrl}
                    alt={`UPI payment QR for invoice ${invoice.invoiceNumber}`}
                    width={120}
                    height={120}
                    loading="eager"
                    className="h-[120px] w-[120px] shrink-0 object-contain"
                  />
                  <div className="text-[9px]">
                    <p className="font-bold">SCAN & PAY USING ANY UPI APP</p>
                    <p className="mt-1">UPI ID: {bank.upiId}</p>
                    <p className="mt-1">
                      Amount Due: {money(outstandingAmount)}
                    </p>
                    <p className="mt-1">Invoice: {invoice.invoiceNumber}</p>
                  </div>
                </div>
              )}

              {bank.upiId && outstandingAmount <= 0 && (
                <p className="mt-2 border-t border-dashed border-black pt-2 text-[9px] font-semibold">
                  This invoice has no outstanding amount.
                </p>
              )}
            </section>
          )}
          {(invoice.notes || invoice.terms) && (
            <section className="mt-3 grid grid-cols-2 gap-3 border border-black p-3">
              {invoice.notes && (
                <div>
                  <b>Notes:</b>
                  <p className="mt-1 whitespace-pre-wrap">{invoice.notes}</p>
                </div>
              )}
              {invoice.terms && (
                <div>
                  <b>Terms & Conditions:</b>
                  <p className="mt-1 whitespace-pre-wrap">{invoice.terms}</p>
                </div>
              )}
            </section>
          )}
          <footer className="mt-4 grid grid-cols-2 gap-4 border border-black p-3">
            <div className="self-end">
              <p className="font-bold">Declaration</p>
              <p className="mt-1">
                We declare that this invoice shows the actual price of the
                goods/services described and that all particulars are true and
                correct.
              </p>
              {isUnregistered ? (
                <div className="mt-3 space-y-1 text-[9px]">
                  <p>बिका हुआ माल वापस या बदला नहीं जाएगा।</p>
                  <p>
                    बिल में किसी भी प्रकार की भूल-चूक के लिए क्षमा करें। कृपया
                    भुगतान एवं सामान प्राप्त करते समय जाँच लें।
                  </p>
                  <p>धन्यवाद! आपके व्यापारिक सहयोग के लिए आभार।</p>
                </div>
              ) : (
                <p className="mt-3 text-[9px]">
                  This is a computer-generated invoice.
                </p>
              )}
            </div>
            <div className="flex min-h-[105px] flex-col items-end justify-between text-right">
              <p className="font-bold">
                For {seller.legalName || seller.tradeName || "Seller"}
              </p>
              <div className="mt-12 border-t border-black px-8 pt-1">
                Authorized Signatory
              </div>
            </div>
          </footer>
          {invoice.status === "CANCELLED" && (
            <div className="mt-3 border-2 border-red-700 p-2 text-center font-black tracking-widest text-red-700">
              CANCELLED
            </div>
          )}
        </main>
      )}
    </div>
  );
}
