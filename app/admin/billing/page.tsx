"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, RotateCcw } from "lucide-react";

import {
  Receipt,
  Users,
  Package,
  FileText,
  ShoppingCart,
  TrendingUp,
  ArrowUpRight,
  IndianRupee,
  Plus,
  BarChart3,
  Settings,
  RefreshCw,
  Wallet,
  Clock3,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
} from "lucide-react";

type DashboardSummary = {
  // Sales
  totalSales: number;
  gstCollected: number;
  totalInvoices: number;
  issuedInvoices: number;
  draftInvoices: number;
  cancelledInvoices: number;
  totalCustomers: number;
  totalProducts: number;
  totalPaid: number;
  outstanding: number;
  paidInvoices: number;
  partialInvoices: number;
  unpaidInvoices: number;

  // Purchases
  totalPurchases: number;
  totalPurchaseTaxable: number;
  purchaseCgst: number;
  purchaseSgst: number;
  purchaseIgst: number;
  purchaseGst: number;
  totalPurchaseBills: number;

  // Purchase Returns
  totalPurchaseReturns: number;
  totalPurchaseReturnTax: number;
  totalPurchaseReturnCount: number;

  // Suppliers
  supplierOutstanding: number;
  totalSuppliers: number;
};

type MonthlySale = {
  month: string;
  sales: number;
  invoices: number;
};

type RecentInvoice = {
  _id: string;
  invoiceNumber: string;
  invoiceDate: string;
  status: string;
  paymentStatus: string;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  customerName: string;
};

type DashboardData = {
  summary: DashboardSummary;
  monthlySales: MonthlySale[];
  recentInvoices: RecentInvoice[];
  generatedAt: string;
};

const modules = [
  {
    title: "Customers",
    description: "Manage customer profiles and GSTIN",
    href: "/admin/distributor/billing-customers",
    icon: Users,
  },
  {
    title: "Suppliers",
    description: "Manage suppliers, GSTIN and balances",
    href: "/admin/distributor/suppliers",
    icon: Building2,
  },
  {
    title: "Products & HSN",
    description: "Manage products, HSN codes and GST rates",
    href: "/admin/distributor/products",
    icon: Package,
  },
  {
    title: "Sales Invoices",
    description: "Create and manage GST invoices",
    href: "/admin/distributor/invoices",
    icon: Receipt,
  },
  {
    title: "Purchase Bills",
    description: "Record purchases, payments and input tax",
    href: "/admin/distributor/purchases",
    icon: ShoppingCart,
  },
  {
    title: "Purchase Returns",
    description: "Manage supplier returns, stock and cancellations",
    href: "/admin/distributor/purchase-returns",
    icon: RotateCcw,
  },
  {
    title: "GST Reports",
    description: "Review purchase tax summaries and reports",
    href: "/admin/gst/reports",
    icon: BarChart3,
  },
  {
    title: "Billing Settings",
    description: "Configure business and invoice details",
    href: "/admin/gst/business-profiles",
    icon: Settings,
  },
];

const emptySummary: DashboardSummary = {
  // Sales
  totalSales: 0,
  gstCollected: 0,
  totalInvoices: 0,
  issuedInvoices: 0,
  draftInvoices: 0,
  cancelledInvoices: 0,
  totalCustomers: 0,
  totalProducts: 0,
  totalPaid: 0,
  outstanding: 0,
  paidInvoices: 0,
  partialInvoices: 0,
  unpaidInvoices: 0,

  // Purchases
  totalPurchases: 0,
  totalPurchaseTaxable: 0,
  purchaseCgst: 0,
  purchaseSgst: 0,
  purchaseIgst: 0,
  purchaseGst: 0,
  totalPurchaseBills: 0,

  // Purchase Returns
  totalPurchaseReturns: 0,
  totalPurchaseReturnTax: 0,
  totalPurchaseReturnCount: 0,

  // Suppliers
  supplierOutstanding: 0,
  totalSuppliers: 0,
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const compactMoney = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value) || 0);

const dateFormat = (value: string) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function statusClass(status: string) {
  switch (status) {
    case "ISSUED":
    case "PAID":
      return "bg-green-50 text-green-700";

    case "PARTIAL":
      return "bg-amber-50 text-amber-700";

    case "DRAFT":
      return "bg-slate-100 text-slate-600";

    case "CANCELLED":
    case "UNPAID":
      return "bg-red-50 text-red-700";

    default:
      return "bg-slate-100 text-slate-600";
  }
}

function StatCard({
  title,
  value,
  note,
  icon: Icon,
  iconClass,
}: {
  title: string;
  value: string;
  note: string;
  icon: React.ElementType;
  iconClass: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>

          <h2 className="mt-3 break-words text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {value}
          </h2>

          <p className="mt-1 text-xs text-slate-400">{note}</p>
        </div>

        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

export default function AdminBillingPage() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/admin/billing/dashboard", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load billing dashboard.");
      }

      setDashboard(result.data);
    } catch (err) {
      console.error("[BILLING DASHBOARD]", err);

      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const summary = dashboard?.summary || emptySummary;

  const netPurchaseValue = Math.max(
    0,
    summary.totalPurchases - summary.totalPurchaseReturns
  );

  const netPurchaseGst = summary.purchaseGst - summary.totalPurchaseReturnTax;

  const monthlySales = dashboard?.monthlySales || [];
  const recentInvoices = dashboard?.recentInvoices || [];

  const maxSales = Math.max(...monthlySales.map((item) => item.sales), 1);

  const paymentTotal =
    summary.paidInvoices + summary.partialInvoices + summary.unpaidInvoices;

  const paymentPercent = (value: number) =>
    paymentTotal > 0 ? (value / paymentTotal) * 100 : 0;

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-8 sm:space-y-7">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            Admin / GST Billing
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            GST Billing Dashboard
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage invoices, customers, purchases and GST reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchDashboard(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>

          <Link
            href="/admin/distributor/invoices"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
          >
            <Plus size={17} />
            Create Invoice
          </Link>
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div
          className="flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center"
          role="alert"
        >
          <div className="flex items-center gap-3">
            <AlertCircle className="shrink-0 text-red-600" size={20} />

            <div>
              <p className="font-semibold text-red-800">
                Dashboard loading failed
              </p>
              <p className="text-sm text-red-600">{error}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fetchDashboard(true)}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      )}

      {/* LOADING */}
      {loading && !dashboard ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : (
        <>
          {/* SUMMARY CARDS */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Total Sales"
              value={money(summary.totalSales)}
              note="Issued invoice value"
              icon={IndianRupee}
              iconClass="bg-blue-50 text-blue-600"
            />

            <StatCard
              title="GST Collected"
              value={money(summary.gstCollected)}
              note="Output CGST + SGST + IGST"
              icon={TrendingUp}
              iconClass="bg-purple-50 text-purple-600"
            />

            <StatCard
              title="Total Invoices"
              value={String(summary.totalInvoices)}
              note={`${summary.issuedInvoices} issued · ${summary.draftInvoices} drafts`}
              icon={Receipt}
              iconClass="bg-green-50 text-green-600"
            />

            <StatCard
              title="Total Customers"
              value={String(summary.totalCustomers)}
              note={`${summary.totalProducts} active billing products`}
              icon={Users}
              iconClass="bg-orange-50 text-orange-600"
            />

            <StatCard
              title="Amount Received"
              value={money(summary.totalPaid)}
              note="Payments recorded against issued invoices"
              icon={Wallet}
              iconClass="bg-emerald-50 text-emerald-600"
            />

            <StatCard
              title="Outstanding Balance"
              value={money(summary.outstanding)}
              note="Pending invoice balance"
              icon={Clock3}
              iconClass="bg-red-50 text-red-600"
            />

            <StatCard
              title="Paid Invoices"
              value={String(summary.paidInvoices)}
              note="Fully paid invoices"
              icon={CheckCircle2}
              iconClass="bg-green-50 text-green-600"
            />

            <StatCard
              title="Pending Invoices"
              value={String(summary.unpaidInvoices + summary.partialInvoices)}
              note={`${summary.unpaidInvoices} unpaid · ${summary.partialInvoices} partial`}
              icon={FileText}
              iconClass="bg-amber-50 text-amber-600"
            />

            {/* PURCHASE SUMMARY CARDS */}

            <StatCard
              title="Total Purchases"
              value={money(summary.totalPurchases)}
              note={`${summary.totalPurchaseBills} received purchase bills`}
              icon={ShoppingCart}
              iconClass="bg-indigo-50 text-indigo-600"
            />

            <StatCard
              title="Purchase GST"
              value={money(summary.purchaseGst)}
              note={`CGST ${money(summary.purchaseCgst)} · SGST ${money(summary.purchaseSgst)}`}
              icon={TrendingUp}
              iconClass="bg-purple-50 text-purple-600"
            />

            <StatCard
              title="Purchase Returns"
              value={money(summary.totalPurchaseReturns)}
              note={`${summary.totalPurchaseReturnCount} completed return entries`}
              icon={RotateCcw}
              iconClass="bg-amber-50 text-amber-600"
            />

            <StatCard
              title="Net Purchase Value"
              value={money(netPurchaseValue)}
              note="Purchases minus completed returns"
              icon={IndianRupee}
              iconClass="bg-cyan-50 text-cyan-600"
            />

            <StatCard
              title="Supplier Outstanding"
              value={money(summary.supplierOutstanding)}
              note={
                summary.supplierOutstanding < 0
                  ? "Net supplier advance balance"
                  : "Net payable supplier balance"
              }
              icon={Building2}
              iconClass="bg-red-50 text-red-600"
            />

            <StatCard
              title="Total Suppliers"
              value={String(summary.totalSuppliers)}
              note="Registered supplier accounts"
              icon={Users}
              iconClass="bg-orange-50 text-orange-600"
            />
          </section>

          {/* CHART + PAYMENT SUMMARY */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* MONTHLY SALES */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Sales Overview
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Monthly issued invoice sales · Last 6 months
                  </p>
                </div>

                <div className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                  {summary.issuedInvoices} issued invoices
                </div>
              </div>

              <div className="mt-7 flex h-56 items-end gap-2 sm:gap-4">
                {monthlySales.map((item) => {
                  const height =
                    item.sales > 0
                      ? Math.max((item.sales / maxSales) * 100, 4)
                      : 0;

                  return (
                    <div
                      key={item.month}
                      className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                      title={`${item.month}: ${money(item.sales)} · ${item.invoices} invoices`}
                    >
                      <span className="mb-2 max-w-full truncate text-[9px] font-semibold text-slate-500 sm:text-xs">
                        {item.sales > 0 ? compactMoney(item.sales) : "—"}
                      </span>

                      <div className="flex h-40 w-full items-end justify-center rounded-t-lg bg-slate-50">
                        <div
                          className="w-full max-w-12 rounded-t-lg bg-blue-600 transition-all duration-500 hover:bg-blue-700"
                          style={{ height: `${height}%` }}
                        />
                      </div>

                      <span className="mt-3 text-[10px] font-semibold text-slate-500 sm:text-xs">
                        {item.month}
                      </span>
                    </div>
                  );
                })}
              </div>

              {monthlySales.every((item) => item.sales === 0) && (
                <p className="mt-3 text-center text-xs text-slate-400">
                  Sales chart will update when invoices are issued.
                </p>
              )}
            </div>

            {/* PAYMENT SUMMARY */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-bold text-slate-900">
                Payment Overview
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Issued invoice payment status
              </p>

              <div className="mt-7">
                <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="bg-green-500 transition-all"
                    style={{
                      width: `${paymentPercent(summary.paidInvoices)}%`,
                    }}
                  />

                  <div
                    className="bg-amber-400 transition-all"
                    style={{
                      width: `${paymentPercent(summary.partialInvoices)}%`,
                    }}
                  />

                  <div
                    className="bg-red-500 transition-all"
                    style={{
                      width: `${paymentPercent(summary.unpaidInvoices)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="mt-7 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
                    <span className="text-sm text-slate-600">Paid</span>
                  </div>
                  <span className="text-sm font-bold text-slate-900">
                    {summary.paidInvoices}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="text-sm text-slate-600">Partial</span>
                  </div>
                  <span className="text-sm font-bold text-slate-900">
                    {summary.partialInvoices}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                    <span className="text-sm text-slate-600">Unpaid</span>
                  </div>
                  <span className="text-sm font-bold text-slate-900">
                    {summary.unpaidInvoices}
                  </span>
                </div>
              </div>

              <div className="mt-7 rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Total received</p>
                <p className="mt-1 text-xl font-extrabold text-green-700">
                  {money(summary.totalPaid)}
                </p>

                <p className="mt-3 text-xs text-slate-500">Total outstanding</p>
                <p className="mt-1 text-xl font-extrabold text-red-600">
                  {money(summary.outstanding)}
                </p>
              </div>
            </div>
          </section>

          {/* RECENT INVOICES */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:px-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Recent Invoices
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Latest billing transactions
                </p>
              </div>

              <Link
                href="/admin/distributor/invoices"
                className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                View All
                <ArrowUpRight size={16} />
              </Link>
            </div>

            {recentInvoices.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <FileText size={36} className="mx-auto text-slate-300" />
                <h3 className="mt-3 font-bold text-slate-800">
                  No invoices found
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Create your first invoice to see it here.
                </p>
                <Link
                  href="/admin/distributor/invoices"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <Plus size={16} />
                  Create Invoice
                </Link>
              </div>
            ) : (
              <>
                {/* Mobile cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {recentInvoices.map((invoice) => (
                    <Link
                      key={invoice._id}
                      href={`/admin/distributor/invoices/${invoice._id}`}
                      className="block p-4 transition hover:bg-slate-50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {invoice.invoiceNumber}
                          </p>
                          <p className="mt-1 truncate text-xs text-slate-500">
                            {invoice.customerName}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {dateFormat(invoice.invoiceDate)}
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-slate-900">
                            {money(invoice.grandTotal)}
                          </p>
                          <span
                            className={`mt-2 inline-flex rounded-full px-2 py-1 text-[10px] font-bold ${statusClass(invoice.status)}`}
                          >
                            {invoice.status}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>

                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[750px] text-left">
                    <thead className="bg-slate-50">
                      <tr>
                        {[
                          "Invoice",
                          "Customer",
                          "Date",
                          "Amount",
                          "Payment",
                          "Status",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-slate-500"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {recentInvoices.map((invoice) => (
                        <tr
                          key={invoice._id}
                          className="transition hover:bg-slate-50"
                        >
                          <td className="px-5 py-4">
                            <Link
                              href={`/admin/distributor/invoices/${invoice._id}`}
                              className="font-bold text-blue-600 hover:text-blue-700"
                            >
                              {invoice.invoiceNumber}
                            </Link>
                          </td>

                          <td className="max-w-48 truncate px-5 py-4 text-sm text-slate-700">
                            {invoice.customerName}
                          </td>

                          <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-500">
                            {dateFormat(invoice.invoiceDate)}
                          </td>

                          <td className="whitespace-nowrap px-5 py-4 text-sm font-bold text-slate-900">
                            {money(invoice.grandTotal)}
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass(invoice.paymentStatus)}`}
                            >
                              {invoice.paymentStatus}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass(invoice.status)}`}
                            >
                              {invoice.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* BILLING MODULES */}
          <section>
            <div className="mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Billing Management
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Select a module to manage your business billing operations.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {modules.map(({ title, description, href, icon: Icon }) => (
                <Link
                  key={title}
                  href={href}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition group-hover:bg-blue-600 group-hover:text-white">
                      <Icon size={21} />
                    </div>

                    <ArrowUpRight
                      size={18}
                      className="text-slate-300 transition group-hover:text-blue-600"
                    />
                  </div>

                  <h3 className="mt-5 text-base font-bold text-slate-900">
                    {title}
                  </h3>

                  <p className="mt-1 text-sm leading-6 text-slate-500">
                    {description}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {/* QUICK ACTIONS */}
          <section className="rounded-2xl bg-slate-950 p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-bold text-white">Quick Actions</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Common billing tasks at your fingertips.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link
                  href="/admin/distributor/billing-customers/new"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-slate-900 transition hover:bg-blue-50 sm:text-sm"
                >
                  <Users size={16} />
                  Add Customer
                </Link>

                <Link
                  href="/admin/distributor/products/new"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-slate-900 transition hover:bg-blue-50 sm:text-sm"
                >
                  <Package size={16} />
                  Add Product
                </Link>

                <Link
                  href="/admin/distributor/suppliers/new"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-slate-900 hover:bg-blue-50 sm:text-sm"
                >
                  <Building2 size={16} />
                  Add Supplier
                </Link>

                <Link
                  href="/admin/distributor/purchase-returns"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-slate-900 hover:bg-blue-50 sm:text-sm"
                >
                  <RotateCcw size={16} />
                  Purchase Returns
                </Link>

                <Link
                  href="/admin/gst/business-profiles"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold text-white transition hover:bg-blue-700 sm:text-sm"
                >
                  <Settings size={16} />
                  Settings
                </Link>
              </div>
            </div>
          </section>
        </>
      )}

      {/* FOOTER */}
      <div className="flex flex-col justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400 sm:flex-row sm:items-center">
        <p>DEEPAK KHIRA ENTERPRISES · GST Billing</p>

        <p className="inline-flex items-center gap-1">
          <CalendarDays size={13} />
          {dashboard?.generatedAt
            ? `Updated ${new Date(dashboard.generatedAt).toLocaleString("en-IN")}`
            : "Live billing overview"}
        </p>
      </div>
    </div>
  );
}
