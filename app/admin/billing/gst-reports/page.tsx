"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Download,
  FileText,
  IndianRupee,
  ShoppingCart,
  Wallet,
  TrendingUp,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  isActive?: boolean;
  isDefault?: boolean;
};

type ProfilesResponse = {
  success: boolean;
  message?: string;
  data?: BusinessProfile[];
};

type Summary = {
  totalBills: number;
  totalPurchase: number;
  totalDiscount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  amountPaid: number;
  outstanding: number;
};

type Monthly = {
  month: string;
  label: string;
  bills: number;
  purchaseAmount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
};

type Supplier = {
  supplierId: string;
  supplierName: string;
  gstin: string;
  bills: number;
  purchaseAmount: number;
  gstAmount: number;
  amountPaid: number;
  balanceDue: number;
};

type ReportData = {
  summary: Summary;
  monthly: Monthly[];
  supplierWise: Supplier[];
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Number(value) || 0);

const dateValue = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const today = dateValue(new Date());

const monthStart = dateValue(
  new Date(new Date().getFullYear(), new Date().getMonth(), 1)
);

const emptySummary: Summary = {
  totalBills: 0,
  totalPurchase: 0,
  totalDiscount: 0,
  taxableValue: 0,
  cgst: 0,
  sgst: 0,
  igst: 0,
  totalGst: 0,
  amountPaid: 0,
  outstanding: 0,
};

function downloadCSV(data: ReportData) {
  const rows: string[][] = [
    ["PURCHASE REPORT"],
    ["Generated Date", today],
    [],
    ["SUMMARY"],
    ["Total Bills", String(data.summary.totalBills)],
    ["Total Purchase", String(data.summary.totalPurchase)],
    ["Taxable Value", String(data.summary.taxableValue)],
    ["CGST", String(data.summary.cgst)],
    ["SGST", String(data.summary.sgst)],
    ["IGST", String(data.summary.igst)],
    ["Total GST", String(data.summary.totalGst)],
    ["Amount Paid", String(data.summary.amountPaid)],
    ["Outstanding", String(data.summary.outstanding)],
    [],
    ["MONTHLY PURCHASE"],
    [
      "Month",
      "Bills",
      "Purchase",
      "Taxable",
      "CGST",
      "SGST",
      "IGST",
      "Total GST",
    ],
    ...data.monthly.map((m) => [
      m.label,
      String(m.bills),
      String(m.purchaseAmount),
      String(m.taxableValue),
      String(m.cgst),
      String(m.sgst),
      String(m.igst),
      String(m.totalGst),
    ]),
    [],
    ["SUPPLIER WISE"],
    ["Supplier", "GSTIN", "Bills", "Purchase", "GST", "Paid", "Balance"],
    ...data.supplierWise.map((s) => [
      s.supplierName,
      s.gstin,
      String(s.bills),
      String(s.purchaseAmount),
      String(s.gstAmount),
      String(s.amountPaid),
      String(s.balanceDue),
    ]),
  ];

  const csv = rows
    .map((row) =>
      row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")
    )
    .join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `purchase-report-${today}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function SummaryCard({
  title,
  value,
  icon,
  color = "blue",
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  color?: string;
}) {
  const colors: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-green-50 text-green-600",
    red: "bg-red-50 text-red-600",
    purple: "bg-purple-50 text-purple-600",
    amber: "bg-amber-50 text-amber-600",
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-500">{title}</p>
          <h3 className="mt-2 break-words text-xl font-bold text-gray-900">
            {value}
          </h3>
        </div>
        <div className={`rounded-xl p-3 ${colors[color] || colors.blue}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function PurchaseReportsPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [profilesLoading, setProfilesLoading] = useState(true);

  const [report, setReport] = useState<ReportData>({
    summary: emptySummary,
    monthly: [],
    supplierWise: [],
  });

  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load active Business Profiles and preserve the profile passed by GST Dashboard.
  useEffect(() => {
    let cancelled = false;

    async function loadProfiles() {
      setProfilesLoading(true);
      setError("");

      try {
        const response = await fetch("/api/admin/billing/business-profile", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });

        const result: ProfilesResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load Business Profiles."
          );
        }

        const allProfiles = Array.isArray(result.data) ? result.data : [];
        const activeProfiles = allProfiles.filter(
          (profile) => profile.isActive !== false
        );

        if (cancelled) return;

        setProfiles(activeProfiles);

        const requestedProfileId = new URLSearchParams(
          window.location.search
        ).get("businessProfileId");

        const requestedProfile = activeProfiles.find(
          (profile) => profile._id === requestedProfileId
        );
        const defaultProfile = activeProfiles.find(
          (profile) => profile.isDefault
        );

        setSelectedProfileId(
          requestedProfile?._id ||
            defaultProfile?._id ||
            activeProfiles[0]?._id ||
            ""
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load Business Profiles."
          );
        }
      } finally {
        if (!cancelled) setProfilesLoading(false);
      }
    }

    void loadProfiles();

    return () => {
      cancelled = true;
    };
  }, []);

  const fetchReport = useCallback(async () => {
    if (!selectedProfileId) {
      setReport({ summary: emptySummary, monthly: [], supplierWise: [] });
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        businessProfileId: selectedProfileId,
      });

      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const response = await fetch(
        `/api/admin/billing/purchase-reports?${params.toString()}`,
        {
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load purchase reports.");
      }

      setReport({
        summary: { ...emptySummary, ...(result.data?.summary || {}) },
        monthly: result.data?.monthly || [],
        supplierWise: result.data?.supplierWise || [],
      });
    } catch (err) {
      setReport({ summary: emptySummary, monthly: [], supplierWise: [] });
      setError(err instanceof Error ? err.message : "Report loading failed.");
    } finally {
      setLoading(false);
    }
  }, [selectedProfileId, from, to]);

  useEffect(() => {
    if (selectedProfileId) void fetchReport();
  }, [fetchReport, selectedProfileId]);

  const handleProfileChange = (profileId: string) => {
    setSelectedProfileId(profileId);

    const params = new URLSearchParams(window.location.search);
    if (profileId) params.set("businessProfileId", profileId);
    else params.delete("businessProfileId");

    const query = params.toString();
    const nextUrl = query
      ? `${window.location.pathname}?${query}`
      : window.location.pathname;

    window.history.replaceState(null, "", nextUrl);
  };

  const maxPurchase = Math.max(
    ...report.monthly.map((m) => m.purchaseAmount),
    1
  );

  const s = report.summary;

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-gray-500">Billing / Purchases / Reports</p>
          <h1 className="mt-2 text-2xl font-bold text-gray-900">
            Purchase Reports
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Purchase performance, GST summary and supplier balances.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={fetchReport}
            disabled={loading || profilesLoading || !selectedProfileId}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            onClick={() => downloadCSV(report)}
            disabled={loading || profilesLoading || !selectedProfileId}
            className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>

      {/* BUSINESS PROFILE FILTER */}
      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <label
          htmlFor="businessProfileId"
          className="mb-2 block text-sm font-semibold text-gray-700"
        >
          Business Profile
        </label>
        <select
          id="businessProfileId"
          value={selectedProfileId}
          onChange={(event) => handleProfileChange(event.target.value)}
          disabled={profilesLoading || profiles.length === 0}
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-xl disabled:cursor-not-allowed disabled:bg-gray-100"
        >
          {profilesLoading ? (
            <option value="">Loading Business Profiles...</option>
          ) : profiles.length === 0 ? (
            <option value="">No active Business Profile found</option>
          ) : (
            profiles.map((profile) => (
              <option key={profile._id} value={profile._id}>
                {profile.tradeName ||
                  profile.legalName ||
                  profile._id || "Business Profile"}
                {profile.isDefault ? " (Default)" : ""}
              </option>
            ))
          )}
        </select>
        <p className="mt-2 text-xs text-gray-500">
          Reports below show received purchase bills for the selected Business
          Profile only.
        </p>
      </section>

      {/* DATE FILTER */}
      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              From Date
            </label>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              To Date
            </label>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={fetchReport}
              disabled={loading || profilesLoading || !selectedProfileId}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              Apply Filter
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!profilesLoading && profiles.length === 0 && !error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active Business Profile is available. Activate or create a Business
          Profile to view purchase reports.
        </div>
      )}

      {/* PURCHASE SUMMARY */}
      <div>
        <h2 className="mb-3 font-semibold text-gray-900">Purchase Overview</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Purchase"
            value={money(s.totalPurchase)}
            icon={<ShoppingCart size={22} />}
            color="blue"
          />
          <SummaryCard
            title="Total Bills"
            value={String(s.totalBills)}
            icon={<FileText size={22} />}
            color="purple"
          />
          <SummaryCard
            title="Taxable Value"
            value={money(s.taxableValue)}
            icon={<IndianRupee size={22} />}
            color="green"
          />
          <SummaryCard
            title="Total GST Recorded"
            value={money(s.totalGst)}
            icon={<TrendingUp size={22} />}
            color="amber"
          />
          <SummaryCard
            title="Amount Paid"
            value={money(s.amountPaid)}
            icon={<Wallet size={22} />}
            color="green"
          />
          <SummaryCard
            title="Outstanding"
            value={money(s.outstanding)}
            icon={<IndianRupee size={22} />}
            color="red"
          />
          <SummaryCard
            title="Total Discount"
            value={money(s.totalDiscount)}
            icon={<FileText size={22} />}
            color="purple"
          />
        </div>
      </div>

      {/* GST BREAKDOWN */}
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-gray-900">GST Input Summary</h2>
        <p className="mt-1 text-xs text-gray-500">
          GST amounts recorded on received purchase bills. This is not an ITC
          eligibility or GSTR-2B reconciliation statement.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[
            { label: "CGST", value: s.cgst },
            { label: "SGST", value: s.sgst },
            { label: "IGST", value: s.igst },
          ].map((item) => (
            <div key={item.label} className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm text-gray-500">{item.label}</p>
              <p className="mt-2 text-xl font-bold text-gray-900">
                {money(item.value)}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-between border-t border-gray-200 pt-4 font-bold">
          <span>Total GST</span>
          <span className="text-blue-700">{money(s.totalGst)}</span>
        </div>
      </section>

      {/* MONTHLY CHART */}
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-gray-900">Monthly Purchase Trend</h2>

        {report.monthly.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">
            No purchase data available for this period.
          </p>
        ) : (
          <div className="mt-5 space-y-5">
            {report.monthly.map((item) => (
              <div key={item.month}>
                <div className="mb-2 flex justify-between gap-3 text-sm">
                  <span className="font-medium text-gray-700">
                    {item.label} · {item.bills} bills
                  </span>
                  <span className="font-semibold text-gray-900">
                    {money(item.purchaseAmount)}
                  </span>
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{
                      width: `${(item.purchaseAmount / maxPurchase) * 100}%`,
                    }}
                  />
                </div>

                <p className="mt-1 text-xs text-gray-500">
                  GST: {money(item.totalGst)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SUPPLIER WISE */}
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-gray-900">
            Supplier-wise Purchase
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Purchase amount, GST, paid amount and balance.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-3">Supplier</th>
                <th className="px-5 py-3">GSTIN</th>
                <th className="px-5 py-3 text-right">Bills</th>
                <th className="px-5 py-3 text-right">Purchase</th>
                <th className="px-5 py-3 text-right">GST</th>
                <th className="px-5 py-3 text-right">Paid</th>
                <th className="px-5 py-3 text-right">Balance</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {report.supplierWise.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-gray-500"
                  >
                    No supplier records found.
                  </td>
                </tr>
              ) : (
                report.supplierWise.map((supplier) => (
                  <tr key={supplier.supplierId} className="hover:bg-gray-50">
                    <td className="px-5 py-4 font-medium text-gray-900">
                      {supplier.supplierName}
                    </td>
                    <td className="px-5 py-4 text-gray-500">
                      {supplier.gstin || "-"}
                    </td>
                    <td className="px-5 py-4 text-right">{supplier.bills}</td>
                    <td className="px-5 py-4 text-right font-semibold">
                      {money(supplier.purchaseAmount)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      {money(supplier.gstAmount)}
                    </td>
                    <td className="px-5 py-4 text-right text-green-700">
                      {money(supplier.amountPaid)}
                    </td>
                    <td className="px-5 py-4 text-right font-semibold text-red-600">
                      {money(supplier.balanceDue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {loading && (
        <p className="text-center text-sm text-gray-500">
          <RefreshCw size={16} className="mr-2 inline animate-spin" />
          Updating report...
        </p>
      )}
    </div>
  );
}
