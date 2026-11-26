"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

import BillingHeader from "@/components/billing/BillingHeader";
import BillingStats from "@/components/billing/BillingStats";
import InvoiceTable from "@/components/billing/InvoiceTable";
import { Invoice } from "@/components/billing/types";

export default function BillingDashboardPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/invoices", { credentials: "include" })
      .then(async (response) => {
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Invoices could not be loaded");
        }

        return data;
      })
      .then((data) => {
        setInvoices(
          Array.isArray(data) ? data : data.invoices || data.data || []
        );
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <BillingHeader
        title="Billing Overview"
        subtitle="Manage GST invoices, payments and sales."
      />

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border bg-white p-12 text-center text-slate-500">
          Loading invoices...
        </div>
      ) : (
        <div className="space-y-6">
          <BillingStats invoices={invoices} />
          <InvoiceTable invoices={invoices} />
        </div>
      )}

      <Link
        href="/dashboard/billing/create"
        className="fixed bottom-6 right-6 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg hover:bg-blue-700"
      >
        <Plus size={18} />
        New Invoice
      </Link>
    </div>
  );
}
