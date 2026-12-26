"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CircleAlert,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react";

type Customer = {
  _id?: string;
  customerName?: string;
  businessName?: string;
  phone?: string;
};

type Invoice = {
  _id?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
};

type Allocation = {
  invoiceId?: Invoice | string | null;
  invoiceNumber?: string;
  amount?: number;
};

type Payment = {
  _id: string;
  paymentNumber?: string;
  paymentDate: string;
  paymentMode: string;
  transactionReference?: string;
  amount: number;
  allocatedAmount: number;
  advanceAmount: number;
  allocations: Allocation[];
  status: "POSTED" | "CANCELLED";
  notes?: string;
  createdAt?: string;
  customerId?: Customer | string;
};

type LedgerEntry = {
  _id: string;
  transactionType: string;
  entrySide: string;
  debitAmount: number;
  creditAmount: number;
  balanceAfter: number;
  transactionDate: string;
  referenceNumber?: string;
  notes?: string;
};

type BusinessProfile = {
  legalName: string;
  tradeName?: string;
  registrationType?: string;
  gstin?: string;
  phone?: string;
  email?: string;
  website?: string;
  address: string;
  city: string;
  district?: string;
  state: string;
  stateCode?: string;
  pincode: string;
  country?: string;
};

type ApiResponse = {
  success: boolean;
  message: string;
  data: {
    payment: Payment;
    ledgerEntries: LedgerEntry[];
    businessProfile: BusinessProfile;
  };
};

function money(value?: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function dateFormat(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function getCustomer(value?: Customer | string) {
  return typeof value === "object" && value !== null ? value : null;
}

function getInvoice(value?: Invoice | string | null) {
  return typeof value === "object" && value !== null ? value : null;
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function printMoney(value?: number) {
  return money(value);
}

function buildReceiptDocument(
  payment: Payment,
  customer: Customer | null,
  profile: BusinessProfile
) {
  const isCancelled = payment.status === "CANCELLED";
  const address = [
    profile.address,
    profile.city,
    profile.district,
    profile.state,
    profile.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  const allocations = (payment.allocations || [])
    .map((allocation, index) => {
      const invoice = getInvoice(allocation.invoiceId);
      const invoiceNumber =
        invoice?.invoiceNumber || allocation.invoiceNumber || "—";
      const invoiceDate = invoice?.invoiceDate
        ? dateFormat(invoice.invoiceDate)
        : "—";

      return `
        <tr>
          <td class="center">${index + 1}</td>
          <td><strong>${escapeHtml(invoiceNumber)}</strong></td>
          <td>${escapeHtml(invoiceDate)}</td>
          <td class="right"><strong>${escapeHtml(
            printMoney(allocation.amount)
          )}</strong></td>
        </tr>`;
    })
    .join("");

  const allocationContent =
    allocations.length > 0
      ? `
        <table class="items">
          <thead>
            <tr>
              <th class="center" style="width: 9%">S.No.</th>
              <th>Invoice Number</th>
              <th style="width: 27%">Invoice Date</th>
              <th class="right" style="width: 22%">Allocated</th>
            </tr>
          </thead>
          <tbody>${allocations}</tbody>
        </table>`
      : `<div class="advance-note">No invoice allocation. This payment is recorded as customer advance.</div>`;

  const businessName = profile.tradeName || profile.legalName || "Business";
  const legalName =
    profile.tradeName &&
    profile.legalName &&
    profile.tradeName !== profile.legalName
      ? `<div class="legal-name">${escapeHtml(profile.legalName)}</div>`
      : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Payment Receipt - ${escapeHtml(payment.paymentNumber)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #172033; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; line-height: 1.45; }
    .receipt { width: 100%; max-width: 186mm; margin: 0 auto; border: 1px solid #d7dee8; }
    .business-header { display: flex; justify-content: space-between; gap: 18px; padding: 22px 24px 18px; border-bottom: 3px solid #1e293b; }
    .business { min-width: 0; flex: 1; }
    .business-name { margin: 0; font-size: 17pt; line-height: 1.2; font-weight: 800; letter-spacing: .35px; text-transform: uppercase; color: #111827; }
    .legal-name { margin-top: 4px; font-size: 9pt; color: #64748b; }
    .business-meta { margin-top: 10px; color: #475569; font-size: 9pt; line-height: 1.55; overflow-wrap: anywhere; }
    .business-meta div { margin-top: 2px; }
    .gst { margin-top: 5px; font-weight: 700; color: #334155; }
    .receipt-meta { width: 64mm; flex: 0 0 64mm; text-align: right; }
    .receipt-label { display: inline-block; border: 2px solid #1e293b; border-radius: 7px; padding: 9px 12px; text-align: center; }
    .receipt-label strong { display: block; font-size: 13pt; letter-spacing: 1.1px; white-space: nowrap; }
    .receipt-label span { display: block; margin-top: 3px; font-size: 7pt; font-weight: 700; letter-spacing: 2px; color: #64748b; }
    .meta-caption { margin-top: 12px; font-size: 8pt; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: .7px; }
    .receipt-number { margin-top: 3px; font-size: 12pt; font-weight: 800; overflow-wrap: anywhere; }
    .status { display: inline-block; margin-top: 8px; padding: 4px 10px; border-radius: 20px; font-size: 8pt; font-weight: 800; letter-spacing: .5px; }
    .status.posted { color: #047857; background: #d1fae5; }
    .status.cancelled { color: #be123c; background: #ffe4e6; }
    .amount-panel { padding: 17px 24px 16px; border-bottom: 1px solid #e2e8f0; background: #f8fafc; }
    .eyebrow { color: #64748b; font-size: 8pt; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; }
    .amount { margin-top: 4px; font-size: 27pt; line-height: 1.15; font-weight: 800; letter-spacing: -.6px; color: #0f172a; }
    .amount-words { margin-top: 4px; font-size: 8.5pt; color: #64748b; }
    .payment-facts { display: grid; grid-template-columns: 1fr 1fr 1.4fr; gap: 14px; margin-top: 15px; }
    .fact-label { color: #64748b; font-size: 8pt; }
    .fact-value { margin-top: 3px; font-size: 9.5pt; font-weight: 700; overflow-wrap: anywhere; }
    .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; padding: 18px 24px; border-bottom: 1px solid #e2e8f0; }
    .section-label { margin: 0 0 9px; color: #64748b; font-size: 8pt; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; }
    .customer-name { font-size: 11pt; font-weight: 800; color: #111827; }
    .customer-sub { margin-top: 3px; color: #64748b; font-size: 9pt; }
    .summary { display: grid; grid-template-columns: 1fr auto; gap: 7px 18px; font-size: 9pt; }
    .summary .label { color: #64748b; }
    .summary .value { text-align: right; font-weight: 700; white-space: nowrap; }
    .summary .allocated { color: #047857; }
    .summary .advance { color: #b45309; }
    .allocation-section { padding: 18px 24px 16px; }
    .allocation-title { margin: 0 0 11px; font-size: 11pt; font-weight: 800; color: #172033; }
    .items { width: 100%; border-collapse: collapse; font-size: 9pt; }
    .items thead { display: table-header-group; }
    .items th { padding: 9px 8px; background: #f1f5f9; color: #475569; text-align: left; font-size: 7.5pt; text-transform: uppercase; letter-spacing: .45px; border-top: 1px solid #dbe3ec; border-bottom: 1px solid #dbe3ec; }
    .items td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    .center { text-align: center !important; }
    .right { text-align: right !important; }
    .advance-note { padding: 12px; border: 1px solid #fde68a; background: #fffbeb; color: #92400e; font-size: 9pt; }
    .remarks { margin-top: 15px; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 5px; }
    .remarks-label { color: #64748b; font-size: 7.5pt; font-weight: 800; letter-spacing: .8px; text-transform: uppercase; }
    .remarks-text { margin-top: 5px; font-size: 9pt; white-space: pre-wrap; overflow-wrap: anywhere; }
    .footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; padding: 17px 24px 20px; border-top: 1px dashed #cbd5e1; }
    .thanks { font-size: 9.5pt; font-weight: 800; }
    .footer-note { margin-top: 4px; color: #64748b; font-size: 8pt; }
    .generated { margin-top: 9px; color: #94a3b8; font-size: 7.5pt; }
    .signature { width: 48mm; flex: 0 0 48mm; text-align: center; }
    .signature-line { border-top: 1px solid #64748b; margin-bottom: 6px; }
    .signature-label { font-size: 8pt; font-weight: 700; color: #334155; }
    @media print {
      html, body { width: auto; height: auto; }
      .receipt { max-width: none; width: 100%; }
      .business-header, .amount-panel, .parties, .allocation-section, .footer, .remarks, tr { break-inside: avoid; page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <article class="receipt">
    <header class="business-header">
      <div class="business">
        <h1 class="business-name">${escapeHtml(businessName)}</h1>
        ${legalName}
        <div class="business-meta">
          <div>${escapeHtml(address)}</div>
          ${profile.phone ? `<div>Phone: ${escapeHtml(profile.phone)}</div>` : ""}
          ${profile.email ? `<div>Email: ${escapeHtml(profile.email)}</div>` : ""}
          ${profile.website ? `<div>${escapeHtml(profile.website)}</div>` : ""}
          ${profile.gstin ? `<div class="gst">GSTIN: ${escapeHtml(profile.gstin)}</div>` : ""}
        </div>
      </div>
      <div class="receipt-meta">
        <div class="receipt-label">
          <strong>PAYMENT RECEIPT</strong>
          <span>MONEY RECEIPT</span>
        </div>
        <div class="meta-caption">Receipt Number</div>
        <div class="receipt-number">${escapeHtml(payment.paymentNumber || "—")}</div>
        <span class="status ${isCancelled ? "cancelled" : "posted"}">${isCancelled ? "CANCELLED" : "PAID / POSTED"}</span>
      </div>
    </header>

    <section class="amount-panel">
      <div class="eyebrow">Amount ${isCancelled ? "Recorded" : "Received"}</div>
      <div class="amount">${escapeHtml(printMoney(payment.amount))}</div>
      <div class="amount-words">Payment acknowledgement for the amount shown above.</div>
      <div class="payment-facts">
        <div><div class="fact-label">Payment Date</div><div class="fact-value">${escapeHtml(dateFormat(payment.paymentDate))}</div></div>
        <div><div class="fact-label">Payment Mode</div><div class="fact-value">${escapeHtml(payment.paymentMode.replaceAll("_", " "))}</div></div>
        <div><div class="fact-label">Transaction Reference / UTR</div><div class="fact-value">${escapeHtml(payment.transactionReference || "—")}</div></div>
      </div>
    </section>

    <section class="parties">
      <div>
        <h2 class="section-label">Received From</h2>
        <div class="customer-name">${escapeHtml(customer?.customerName || "Customer")}</div>
        ${customer?.businessName ? `<div class="customer-sub">${escapeHtml(customer.businessName)}</div>` : ""}
        ${customer?.phone ? `<div class="customer-sub">${escapeHtml(customer.phone)}</div>` : ""}
      </div>
      <div>
        <h2 class="section-label">Payment Summary</h2>
        <div class="summary">
          <div class="label">Total ${isCancelled ? "Recorded" : "Received"}</div><div class="value">${escapeHtml(printMoney(payment.amount))}</div>
          <div class="label">Bill Allocation</div><div class="value allocated">${escapeHtml(printMoney(payment.allocatedAmount))}</div>
          <div class="label">Customer Advance</div><div class="value advance">${escapeHtml(printMoney(payment.advanceAmount))}</div>
        </div>
      </div>
    </section>

    <section class="allocation-section">
      <h2 class="allocation-title">Invoice Allocation Details</h2>
      ${allocationContent}
      ${payment.notes ? `<div class="remarks"><div class="remarks-label">Remarks</div><div class="remarks-text">${escapeHtml(payment.notes)}</div></div>` : ""}
    </section>

    <footer class="footer">
      <div>
        <div class="thanks">${isCancelled ? "Payment receipt cancelled." : "Thank you for your payment."}</div>
        <div class="footer-note">${isCancelled ? "This receipt is retained for accounting and audit reference only." : "This receipt acknowledges the payment recorded in our system."}</div>
        <div class="generated">Generated on ${escapeHtml(dateFormat(new Date().toISOString()))}</div>
      </div>
      <div class="signature">
        <div class="signature-line"></div>
        <div class="signature-label">Authorized Signatory</div>
      </div>
    </footer>
  </article>
</body>
</html>`;
}

export default function CustomerPaymentDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();

  const paymentId = params.id;
  const profileId = searchParams.get("businessProfileId") || "";

  const [payment, setPayment] = useState<Payment | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [businessProfile, setBusinessProfile] =
    useState<BusinessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchPayment = useCallback(async () => {
    if (!paymentId || !profileId) {
      setError("Payment ID or business profile is missing.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const query = new URLSearchParams({ businessProfileId: profileId });
      const response = await fetch(
        `/api/admin/distributor/customer-payments/${encodeURIComponent(paymentId)}?${query}`,
        { credentials: "include", cache: "no-store" }
      );

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load payment receipt.");
      }

      setPayment(result.data.payment);
      setLedgerEntries(result.data.ledgerEntries || []);
      setBusinessProfile(result.data.businessProfile || null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load payment details."
      );
    } finally {
      setLoading(false);
    }
  }, [paymentId, profileId]);

  useEffect(() => {
    void fetchPayment();
  }, [fetchPayment]);

  const handlePrintReceipt = useCallback(() => {
    if (!payment || !businessProfile) {
      window.alert("Receipt or business profile details are not loaded.");
      return;
    }

    const customer = getCustomer(payment.customerId);
    const html = buildReceiptDocument(payment, customer, businessProfile);
    const printWindow = window.open("", "_blank", "width=1000,height=800");

    if (!printWindow) {
      window.alert("Please allow pop-ups for this site to print the receipt.");
      return;
    }

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    const triggerPrint = () => {
      printWindow.focus();
      window.setTimeout(() => {
        printWindow.print();
      }, 250);
    };

    if (printWindow.document.readyState === "complete") {
      triggerPrint();
    } else {
      printWindow.addEventListener("load", triggerPrint, { once: true });
    }
  }, [payment, businessProfile]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
          <Loader2 className="animate-spin text-blue-600" size={22} />
          <span className="text-sm font-semibold text-slate-600">
            Loading payment receipt...
          </span>
        </div>
      </main>
    );
  }

  if (error || !payment) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <div className="mx-auto max-w-xl rounded-2xl border border-rose-100 bg-white p-8 text-center shadow-sm">
          <CircleAlert className="mx-auto text-rose-500" size={38} />
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            Unable to Open Receipt
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {error || "Payment record not found."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => void fetchPayment()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <RefreshCw size={15} />
              Retry
            </button>
            <Link
              href={`/admin/distributor/customer-payments?businessProfileId=${encodeURIComponent(profileId)}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft size={15} />
              Back to Payments
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const customer = getCustomer(payment.customerId);
  const allocations = payment.allocations || [];
  const isCancelled = payment.status === "CANCELLED";
  const businessName =
    businessProfile?.tradeName || businessProfile?.legalName || "Business";

  const address = [
    businessProfile?.address,
    businessProfile?.city,
    businessProfile?.district,
    businessProfile?.state,
    businessProfile?.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="min-h-screen w-full min-w-0 overflow-x-hidden bg-slate-50 px-3 py-4 sm:px-6 sm:py-8">
      <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4 sm:space-y-6">
        <section className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div>
            <Link
              href={`/admin/distributor/customer-payments?businessProfileId=${encodeURIComponent(profileId)}`}
              className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-600"
            >
              <ArrowLeft size={17} />
              Back to Payments
            </Link>
            <h1 className="text-xl font-bold leading-tight text-slate-900 sm:text-3xl">
              Payment Receipt
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              View customer payment, allocations and ledger information.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePrintReceipt}
            disabled={!businessProfile}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <Printer size={17} />
            Print A4 Receipt
          </button>
        </section>

        {/* Responsive on-screen receipt */}
        <section className="mx-auto w-full min-w-0 max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="border-b-2 border-slate-900 px-4 py-5 sm:px-8 sm:py-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="break-words text-lg font-extrabold uppercase tracking-wide text-slate-900 sm:text-2xl">
                  {businessName}
                </p>
                {businessProfile?.tradeName &&
                  businessProfile?.legalName &&
                  businessProfile.tradeName !== businessProfile.legalName && (
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {businessProfile.legalName}
                    </p>
                  )}
                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
                  {address || "Business address not available"}
                </p>
                {businessProfile?.phone && (
                  <p className="mt-1 text-sm text-slate-600">
                    Phone: {businessProfile.phone}
                  </p>
                )}
                {businessProfile?.email && (
                  <p className="text-sm text-slate-600">
                    Email: {businessProfile.email}
                  </p>
                )}
                {businessProfile?.gstin && (
                  <p className="mt-1 text-sm font-semibold text-slate-700">
                    GSTIN: {businessProfile.gstin}
                  </p>
                )}
              </div>

              <div className="min-w-0 shrink-0 sm:text-right">
                <div className="inline-block max-w-full rounded-lg border-2 border-slate-900 px-3 py-2 sm:px-4">
                  <p className="break-words text-base font-black tracking-wider text-slate-900 sm:text-lg sm:tracking-widest">
                    PAYMENT RECEIPT
                  </p>
                  <p className="mt-1 text-center text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                    Money Receipt
                  </p>
                </div>
                <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Receipt Number
                </p>
                <p className="mt-1 break-all text-sm font-extrabold text-slate-900 sm:text-base">
                  {payment.paymentNumber || "—"}
                </p>
                <span
                  className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                    isCancelled
                      ? "bg-rose-100 text-rose-700"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {payment.status}
                </span>
              </div>
            </div>
          </header>

          <section className="border-b border-slate-100 bg-slate-50 px-4 py-5 sm:px-8 sm:py-6">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Amount {isCancelled ? "Recorded" : "Received"}
            </p>
            <p className="mt-2 break-words text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {money(payment.amount)}
            </p>
            <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:gap-4">
              <div>
                <p className="text-xs text-slate-500">Payment Date</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {dateFormat(payment.paymentDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Payment Mode</p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {payment.paymentMode.replaceAll("_", " ")}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  Transaction Reference / UTR
                </p>
                <p className="mt-1 break-all text-sm font-semibold text-slate-800">
                  {payment.transactionReference || "—"}
                </p>
              </div>
            </div>
          </section>

          <section className="grid min-w-0 gap-5 border-b border-slate-100 px-4 py-5 sm:grid-cols-2 sm:gap-6 sm:px-8 sm:py-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Received From
              </p>
              <p className="mt-3 text-base font-bold text-slate-900">
                {customer?.customerName || "Customer"}
              </p>
              {customer?.businessName && (
                <p className="mt-1 text-sm text-slate-600">
                  {customer.businessName}
                </p>
              )}
              {customer?.phone && (
                <p className="mt-1 text-sm text-slate-500">{customer.phone}</p>
              )}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 sm:text-right">
                Payment Summary
              </p>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4 sm:justify-end">
                  <span className="text-slate-500">
                    Total {isCancelled ? "Recorded" : "Received"}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {money(payment.amount)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 sm:justify-end">
                  <span className="text-slate-500">Bill Allocation</span>
                  <span className="font-semibold text-emerald-700">
                    {money(payment.allocatedAmount)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 sm:justify-end">
                  <span className="text-slate-500">Customer Advance</span>
                  <span className="font-semibold text-amber-700">
                    {money(payment.advanceAmount)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section className="min-w-0 px-4 py-5 sm:px-8 sm:py-6">
            <div className="mb-4 flex items-center gap-2">
              <FileText size={18} className="shrink-0 text-blue-600" />
              <h2 className="font-bold text-slate-900">
                Invoice Allocation Details
              </h2>
            </div>

            {allocations.length === 0 ? (
              <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
                No invoice allocation. This payment is recorded as customer
                advance.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:hidden">
                  {allocations.map((allocation, index) => {
                    const invoice = getInvoice(allocation.invoiceId);
                    return (
                      <article
                        key={`${invoice?._id || allocation.invoiceNumber || index}`}
                        className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                              Invoice {index + 1}
                            </p>
                            <p className="mt-1 break-all text-sm font-bold text-slate-800">
                              {invoice?.invoiceNumber ||
                                allocation.invoiceNumber ||
                                "—"}
                            </p>
                          </div>
                          <p className="shrink-0 text-sm font-bold text-slate-900">
                            {money(allocation.amount)}
                          </p>
                        </div>
                        <div className="mt-3 border-t border-slate-200 pt-2">
                          <p className="text-[11px] font-medium text-slate-400">
                            Invoice Date
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-slate-600">
                            {dateFormat(invoice?.invoiceDate)}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full min-w-[480px] text-left">
                    <thead className="border-y border-slate-100 bg-slate-50">
                      <tr className="text-xs font-bold uppercase text-slate-500">
                        <th className="px-4 py-3">S.No.</th>
                        <th className="px-4 py-3">Invoice Number</th>
                        <th className="px-4 py-3">Invoice Date</th>
                        <th className="px-4 py-3 text-right">Allocated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {allocations.map((allocation, index) => {
                        const invoice = getInvoice(allocation.invoiceId);
                        return (
                          <tr
                            key={`${invoice?._id || allocation.invoiceNumber || index}`}
                          >
                            <td className="px-4 py-4 text-sm text-slate-500">
                              {index + 1}
                            </td>
                            <td className="px-4 py-4 text-sm font-semibold text-slate-800">
                              {invoice?.invoiceNumber ||
                                allocation.invoiceNumber ||
                                "—"}
                            </td>
                            <td className="px-4 py-4 text-sm text-slate-600">
                              {dateFormat(invoice?.invoiceDate)}
                            </td>
                            <td className="px-4 py-4 text-right text-sm font-bold text-slate-900">
                              {money(allocation.amount)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {payment.notes && (
              <div className="mt-5 min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Remarks
                </p>
                <p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {payment.notes}
                </p>
              </div>
            )}
          </section>

          <footer className="border-t border-dashed border-slate-300 px-4 py-5 sm:px-8 sm:py-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-bold text-slate-800">
                  {isCancelled
                    ? "Payment receipt cancelled."
                    : "Thank you for your payment."}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {isCancelled
                    ? "This receipt is retained for accounting and audit reference only."
                    : "This receipt acknowledges the payment recorded in our system."}
                </p>
                <p className="mt-3 text-[11px] text-slate-400">
                  Generated on {dateFormat(new Date().toISOString())}
                </p>
              </div>
              <div className="w-full min-w-0 text-center sm:w-auto sm:min-w-44 sm:text-right">
                <div className="mb-2 ml-auto w-40 border-t border-slate-400" />
                <p className="text-xs font-bold text-slate-700">
                  Authorized Signatory
                </p>
              </div>
            </div>
          </footer>
        </section>

        {/* Ledger stays on screen only and is never included in print document */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
            <h2 className="font-bold text-slate-900">Customer Ledger Entry</h2>
            <p className="mt-1 text-xs text-slate-500">
              Accounting entries associated with this payment.
            </p>
          </div>
          {ledgerEntries.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">
              No ledger entries available.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {ledgerEntries.map((entry) => (
                <div
                  key={entry._id}
                  className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="break-words text-sm font-bold text-slate-800">
                      {entry.transactionType.replaceAll("_", " ")}
                    </p>
                    <p className="mt-1 break-words text-xs text-slate-500">
                      {dateFormat(entry.transactionDate)}
                      {entry.referenceNumber
                        ? ` · ${entry.referenceNumber}`
                        : ""}
                    </p>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <p
                      className={`text-sm font-bold ${
                        entry.entrySide === "CREDIT"
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {entry.entrySide === "CREDIT" ? "+" : "-"}
                      {money(
                        entry.entrySide === "CREDIT"
                          ? entry.creditAmount
                          : entry.debitAmount
                      )}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Balance: {money(entry.balanceAfter)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex justify-end print:hidden">
          <Link
            href={`/admin/distributor/customer-payments?businessProfileId=${encodeURIComponent(profileId)}`}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto"
          >
            <ArrowLeft size={16} />
            Back to Payment History
          </Link>
        </div>
      </div>
    </main>
  );
}
