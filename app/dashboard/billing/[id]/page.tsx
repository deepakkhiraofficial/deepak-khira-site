"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, Send } from "lucide-react";
import toast from "react-hot-toast";

import { Invoice, money, getCustomerName } from "@/types/types";

export default function InvoiceDetailPage() {
  const params = useParams<{ id: string }>();

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/invoices/${params.id}`, {
      credentials: "include",
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Invoice not found");
        }
        return data;
      })
      .then((data) => {
        setInvoice(data.invoice || data.data || data);
      })
      .catch((error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [params.id]);

  async function issueInvoice() {
    setBusy(true);

    try {
      const response = await fetch(`/api/invoices/${params.id}/issue`, {
        method: "POST",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not issue invoice");
      }

      setInvoice(
        data.invoice ||
          data.data ||
          (invoice ? { ...invoice, invoiceStatus: "ISSUED" } : null)
      );

      toast.success("Invoice issued successfully");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-12 text-center text-slate-500">
        Loading invoice...
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="rounded-2xl bg-white p-12 text-center text-slate-500">
        Invoice not found.
        <Link className="ml-2 text-blue-600" href="/dashboard/billing">
          Back to billing
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/billing"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500"
        >
          <ArrowLeft size={17} /> Back to invoices
        </Link>

        <div className="flex gap-2">
          <a
            href={`/api/invoices/${invoice._id}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
          >
            <Download size={16} /> Download PDF
          </a>

          {invoice.invoiceStatus === "DRAFT" && (
            <button
              onClick={issueInvoice}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Send size={16} />
              {busy ? "Issuing..." : "Issue Invoice"}
            </button>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              Tax Invoice
            </p>

            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              {invoice.invoiceNumber}
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Date: {new Date(invoice.invoiceDate).toLocaleDateString("en-IN")}
            </p>
          </div>

          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
            {invoice.invoiceStatus}
          </span>
        </div>

        <div className="grid gap-5 py-5 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Bill To
            </p>
            <p className="mt-1 font-semibold text-slate-900">
              {getCustomerName(invoice)}
            </p>
            <p className="text-sm text-slate-500">
              {invoice.customer?.phone || invoice.customerSnapshot?.phone || ""}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">
              Payment
            </p>
            <p className="mt-1 text-sm text-slate-700">
              Status: {invoice.paymentStatus || "UNPAID"}
            </p>
            <p className="text-sm text-slate-500">
              Balance: {money(invoice.balanceAmount ?? invoice.grandTotal)}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Description</th>
                <th className="p-3">HSN</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Rate</th>
                <th className="p-3 text-right">Amount</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {(invoice.items || []).map((item, index) => (
                <tr key={index}>
                  <td className="p-3 font-medium text-slate-800">
                    {item.productName}
                  </td>
                  <td className="p-3 text-slate-500">{item.hsnCode || "—"}</td>
                  <td className="p-3">{item.quantity}</td>
                  <td className="p-3">{money(item.rate)}</td>
                  <td className="p-3 text-right font-semibold">
                    {money(item.totalAmount ?? item.rate * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex justify-end">
          <div className="w-full max-w-xs border-t border-slate-200 pt-4">
            <div className="flex justify-between text-lg font-bold text-slate-900">
              <span>Grand Total</span>
              <span>{money(invoice.grandTotal)}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
