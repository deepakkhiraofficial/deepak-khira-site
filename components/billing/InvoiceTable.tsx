"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, Download, Eye } from "lucide-react";
import { Invoice, money, getCustomerName } from "./../../types/types";

export default function InvoiceTable({ invoices }: { invoices: Invoice[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");

  const filtered = useMemo(() => {
    return invoices.filter((invoice) => {
      const searchText =
        `${invoice.invoiceNumber} ${getCustomerName(invoice)}`.toLowerCase();

      return (
        searchText.includes(query.toLowerCase()) &&
        (status === "ALL" || invoice.invoiceStatus === status)
      );
    });
  }, [invoices, query, status]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-semibold text-slate-900">All Invoices</h2>
          <p className="mt-1 text-xs text-slate-500">
            Search and manage your invoices
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative">
            <Search
              className="absolute left-3 top-2.5 text-slate-400"
              size={16}
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoice or customer"
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64"
            />
          </div>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="ALL">All Status</option>
            <option value="DRAFT">Draft</option>
            <option value="ISSUED">Issued</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Invoice</th>
              <th className="px-5 py-3">Customer</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">Amount</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {filtered.map((invoice) => (
              <tr key={invoice._id} className="hover:bg-slate-50">
                <td className="px-5 py-4 font-semibold text-slate-800">
                  {invoice.invoiceNumber}
                </td>

                <td className="px-5 py-4 text-slate-600">
                  {getCustomerName(invoice)}
                </td>

                <td className="px-5 py-4 text-slate-500">
                  {invoice.invoiceDate
                    ? new Date(invoice.invoiceDate).toLocaleDateString("en-IN")
                    : "—"}
                </td>

                <td className="px-5 py-4 font-semibold text-slate-800">
                  {money(invoice.grandTotal)}
                </td>

                <td className="px-5 py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      invoice.invoiceStatus === "ISSUED"
                        ? "bg-emerald-50 text-emerald-700"
                        : invoice.invoiceStatus === "DRAFT"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {invoice.invoiceStatus}
                  </span>
                </td>

                <td className="px-5 py-4">
                  <div className="flex justify-end gap-2">
                    <Link
                      href={`/dashboard/billing/${invoice._id}`}
                      title="View invoice"
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                    >
                      <Eye size={16} />
                    </Link>

                    <a
                      href={`/api/invoices/${invoice._id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      title="Download PDF"
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                    >
                      <Download size={16} />
                    </a>
                  </div>
                </td>
              </tr>
            ))}

            {!filtered.length && (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-12 text-center text-slate-400"
                >
                  No invoices found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
