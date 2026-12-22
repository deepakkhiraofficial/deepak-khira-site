"use client";

import { useCallback, useState,useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  RefreshCw,
  Search,
  Download,
  AlertCircle,
  Building2,
  CalendarDays,
  IndianRupee,
  Receipt,
  FileCheck2,
} from "lucide-react";

type TaxSummary = {
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  invoiceValue?: number;
};

type DocumentRow = {
  id: string;
  documentType: string;
  documentNumber: string;
  date: string;
  customerName: string;
  customerGstin: string;
  placeOfSupply: string;
  supplyType: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  invoiceValue: number;
  reason?: string;
  reasonDescription?: string;
};

type RateRow = TaxSummary & {
  gstRate: number;
};

type HsnRow = TaxSummary & {
  hsnSacCode: string;
  description: string;
  quantity: number;
  unit: string;
};

type Gstr1Data = {
  business: {
    id: string;
    legalName: string;
    tradeName: string;
    gstin: string;
    state: string;
    stateCode: string;
  };
  period: {
    from: string;
    to: string;
    timezone: string;
  };
  summary: {
    invoiceCount: number;
    creditNoteCount: number;
    debitNoteCount: number;
    b2bCount: number;
    b2clCount: number;
    b2csCount: number;
  } & TaxSummary;
  b2b: DocumentRow[];
  b2cl: DocumentRow[];
  b2cs: DocumentRow[];
  documents: {
    invoices: DocumentRow[];
    creditNotes: DocumentRow[];
    debitNotes: DocumentRow[];
  };
  adjustments: {
    invoices: TaxSummary;
    creditNotes: TaxSummary;
    debitNotes: TaxSummary;
  };
  rateSummary: RateRow[];
  hsnSummary: HsnRow[];
  reportInfo: {
    generatedAt: string;
    b2clThreshold: number;
    source: string;
    filingStatus: string;
  };
};

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  gstin?: string;
  isDefault?: boolean;
  isActive?: boolean;
};

type BusinessProfilesResponse = {
  success: boolean;
  message: string;
  data: BusinessProfile[];
};

type ApiResponse = {
  success: boolean;
  message: string;
  data: Gstr1Data | null;
};

type TabKey =
  | "summary"
  | "b2b"
  | "b2cl"
  | "b2cs"
  | "invoices"
  | "creditNotes"
  | "debitNotes"
  | "rates"
  | "hsn";

const tabs: { key: TabKey; label: string }[] = [
  { key: "summary", label: "Summary" },
  { key: "b2b", label: "B2B" },
  { key: "b2cl", label: "B2CL" },
  { key: "b2cs", label: "B2CS" },
  { key: "invoices", label: "Invoices" },
  { key: "creditNotes", label: "Credit Notes" },
  { key: "debitNotes", label: "Debit Notes" },
  { key: "rates", label: "Rate Summary" },
  { key: "hsn", label: "HSN Summary" },
];

function getLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getMonthStart() {
  const date = new Date();
  date.setDate(1);
  return getLocalDate(date);
}

function money(value: number | undefined) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value: string) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

function SummaryCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <h3 className="mt-3 break-words text-xl font-extrabold text-slate-900 sm:text-2xl">
            {value}
          </h3>
          <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
        </div>

        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

export default function Gstr1Page() {
  const [businessProfileId, setBusinessProfileId] = useState("");
  const [from, setFrom] = useState(getMonthStart);
  const [to, setTo] = useState(() => getLocalDate(new Date()));

  const [report, setReport] = useState<Gstr1Data | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("summary");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [businessProfiles, setBusinessProfiles] = useState<BusinessProfile[]>(
    []
  );
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [profilesError, setProfilesError] = useState("");

  const activeBusinessProfiles = businessProfiles.filter(
    (profile) => profile.isActive !== false
  );

  useEffect(() => {
    let cancelled = false;

    async function fetchBusinessProfiles() {
      try {
        setProfilesLoading(true);
        setProfilesError("");

        const response = await fetch("/api/admin/billing/business-profile", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        });

        const result: BusinessProfilesResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load Business Profiles."
          );
        }

        const profiles = Array.isArray(result.data) ? result.data : [];

        if (cancelled) return;

        setBusinessProfiles(profiles);

        const activeProfiles = profiles.filter(
          (profile) => profile.isActive !== false
        );

        setBusinessProfileId((currentId) => {
          if (
            currentId &&
            activeProfiles.some((profile) => profile._id === currentId)
          ) {
            return currentId;
          }

          const defaultProfile = activeProfiles.find(
            (profile) => profile.isDefault
          );

          return defaultProfile?._id || activeProfiles[0]?._id || "";
        });
      } catch (err) {
        if (!cancelled) {
          setProfilesError(
            err instanceof Error
              ? err.message
              : "Unable to load Business Profiles."
          );
        }
      } finally {
        if (!cancelled) {
          setProfilesLoading(false);
        }
      }
    }

    fetchBusinessProfiles();

    return () => {
      cancelled = true;
    };
  }, []);


  const fetchReport = useCallback(async () => {
    setError("");
    setSuccess("");

    if (!businessProfileId) {
      setError("Please select a Business Profile.");
      return;
    }

    if (!from || !to) {
      setError("Please select the report date range.");
      return;
    }

    if (from > to) {
      setError("Start date cannot be after end date.");
      return;
    }

    try {
      setLoading(true);

      const params = new URLSearchParams({
        businessProfileId: businessProfileId.trim(),
        from,
        to,
      });

      const response = await fetch(
        `/api/admin/billing/reports/gstr-1?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
        }
      );

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.message || "Unable to generate GSTR-1 report.");
      }

      setReport(result.data);
      setActiveTab("summary");
      setSuccess("GSTR-1 preview generated successfully.");
    } catch (err) {
      console.error("[GSTR-1 PAGE]", err);

      setReport(null);
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while generating the report."
      );
    } finally {
      setLoading(false);
    }
  }, [businessProfileId, from, to]);

  const exportCsv = (rows: Record<string, unknown>[], filename: string) => {
    if (!rows.length) {
      setError("There is no data available to export.");
      return;
    }

    const headers = Object.keys(rows[0]);

    const escapeCsv = (value: unknown) => {
      const text = String(value ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };

    const csv = [
      headers.map(escapeCsv).join(","),
      ...rows.map((row) =>
        headers.map((header) => escapeCsv(row[header])).join(",")
      ),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename;
    anchor.click();

    URL.revokeObjectURL(url);
  };

  const exportCurrentTab = () => {
    if (!report) return;

    const exportMap: Partial<Record<TabKey, Record<string, unknown>[]>> = {
      b2b: report.b2b,
      b2cl: report.b2cl,
      b2cs: report.b2cs,
      invoices: report.documents.invoices,
      creditNotes: report.documents.creditNotes,
      debitNotes: report.documents.debitNotes,
      rates: report.rateSummary,
      hsn: report.hsnSummary,
    };

    const rows = exportMap[activeTab];

    if (rows) {
      exportCsv(rows, `GSTR1-${activeTab}-${from}-to-${to}.csv`);
    }
  };

  const documentRows =
    activeTab === "b2b"
      ? report?.b2b || []
      : activeTab === "b2cl"
        ? report?.b2cl || []
        : activeTab === "b2cs"
          ? report?.b2cs || []
          : activeTab === "invoices"
            ? report?.documents.invoices || []
            : activeTab === "creditNotes"
              ? report?.documents.creditNotes || []
              : report?.documents.debitNotes || [];

  const showDocuments = [
    "b2b",
    "b2cl",
    "b2cs",
    "invoices",
    "creditNotes",
    "debitNotes",
  ].includes(activeTab);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600">
            <Link href="/admin/distributor" className="hover:underline">
              GST Billing
            </Link>
            <span>/</span>
            <span>GSTR-1</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            GSTR-1 Report
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Review outward supplies, invoices, credit notes, debit notes and GST
            summaries.
          </p>
        </div>

        <Link
          href="/admin/distributor"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <ArrowLeft size={16} />
          Back to Billing
        </Link>
      </div>

      {/* PREVIEW NOTICE */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <AlertCircle className="mt-0.5 shrink-0 text-amber-600" size={20} />
        <div>
          <p className="text-sm font-bold text-amber-900">
            Preview Only — Not Filed
          </p>
          <p className="mt-1 text-sm text-amber-800">
            This report is generated from issued billing invoices and issued
            credit/debit notes. Review the figures before using them for GST
            return filing.
          </p>
        </div>
      </div>

      {/* FILTERS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-2">
          <Search size={19} className="text-blue-600" />
          <h2 className="font-bold text-slate-900">Report Filters</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          {/* BUSINESS PROFILE DROPDOWN */}
          <div className="lg:col-span-2">
            <label
              htmlFor="businessProfileId"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Select Business Profile
            </label>

            <div className="relative">
              <Building2
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <select
                id="businessProfileId"
                value={businessProfileId}
                onChange={(event) => setBusinessProfileId(event.target.value)}
                disabled={
                  profilesLoading || activeBusinessProfiles.length === 0
                }
                className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50"
              >
                <option value="">
                  {profilesLoading
                    ? "Loading Business Profiles..."
                    : activeBusinessProfiles.length === 0
                      ? "No Business Profile Available"
                      : "Select Business Profile"}
                </option>

                {activeBusinessProfiles.map((profile) => (
                  <option key={profile._id} value={profile._id}>
                    {profile.tradeName || profile.legalName}
                    {profile.gstin ? ` — ${profile.gstin}` : ""}
                    {profile.isDefault ? " (Default)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {profilesError && (
              <p className="mt-2 text-xs font-medium text-red-600">
                {profilesError}
              </p>
            )}

            {!profilesLoading &&
              !profilesError &&
              activeBusinessProfiles.length === 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  No active Business Profile found.{" "}
                  <Link
                    href="/admin/gst/business-profiles"
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    Create Business Profile
                  </Link>
                </p>
              )}
          </div>

          {/* FROM DATE */}
          <div>
            <label
              htmlFor="from"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              From Date
            </label>

            <div className="relative">
              <CalendarDays
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="from"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {/* TO DATE */}
          <div>
            <label
              htmlFor="to"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              To Date
            </label>

            <div className="relative">
              <CalendarDays
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="to"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>
        </div>

        {/* ACTION BUTTONS */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={fetchReport}
            disabled={loading || profilesLoading || !businessProfileId}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Search size={17} />
            )}
            {loading ? "Generating..." : "Generate GSTR-1"}
          </button>

          {report && (
            <button
              type="button"
              onClick={fetchReport}
              disabled={loading || profilesLoading || !businessProfileId}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} />
              Refresh Report
            </button>
          )}
        </div>
      </div>

      {/* FEEDBACK */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700">
          {success}
        </div>
      )}

      {/* REPORT */}
      {report && (
        <>
          {/* BUSINESS DETAILS */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Business Details
                </p>

                <h2 className="mt-2 text-xl font-bold text-slate-900">
                  {report.business.tradeName ||
                    report.business.legalName ||
                    "Business"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {report.business.legalName}
                </p>

                <p className="mt-2 text-sm font-semibold text-slate-700">
                  GSTIN: {report.business.gstin || "Not available"}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  {report.business.state || "-"} (
                  {report.business.stateCode || "-"})
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 sm:min-w-56">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Return Period
                </p>
                <p className="mt-2 font-bold text-slate-900">
                  {formatDate(report.period.from)}
                </p>
                <p className="text-sm text-slate-500">
                  To {formatDate(report.period.to)}
                </p>
              </div>
            </div>
          </div>

          {/* SUMMARY CARDS */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              title="Taxable Value"
              value={money(report.summary.taxableValue)}
              subtitle="Net taxable amount"
              icon={IndianRupee}
            />
            <SummaryCard
              title="Total GST"
              value={money(report.summary.totalTax)}
              subtitle="CGST + SGST + IGST"
              icon={Receipt}
            />
            <SummaryCard
              title="Invoice Value"
              value={money(report.summary.invoiceValue)}
              subtitle="Net document value"
              icon={FileText}
            />
            <SummaryCard
              title="Total Documents"
              value={String(
                report.summary.invoiceCount +
                  report.summary.creditNoteCount +
                  report.summary.debitNoteCount
              )}
              subtitle="Invoices and notes"
              icon={FileCheck2}
            />
          </div>

          {/* GST BREAKUP */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                title: "CGST",
                value: report.summary.cgst,
              },
              {
                title: "SGST",
                value: report.summary.sgst,
              },
              {
                title: "IGST",
                value: report.summary.igst,
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <p className="text-sm font-medium text-slate-500">
                  {item.title}
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {money(item.value)}
                </p>
              </div>
            ))}
          </div>

          {/* TABS */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    GSTR-1 Details
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Select a section to review its records.
                  </p>
                </div>

                {activeTab !== "summary" && (
                  <button
                    type="button"
                    onClick={exportCurrentTab}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download size={16} />
                    Export CSV
                  </button>
                )}
              </div>

              <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
                      activeTab === tab.key
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-5">
              {/* SUMMARY TAB */}
              {activeTab === "summary" && (
                <div className="space-y-6">
                  <div>
                    <h3 className="mb-3 font-bold text-slate-900">
                      Document Summary
                    </h3>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {[
                        {
                          title: "Invoices",
                          count: report.summary.invoiceCount,
                          icon: FileText,
                        },
                        {
                          title: "Credit Notes",
                          count: report.summary.creditNoteCount,
                          icon: Receipt,
                        },
                        {
                          title: "Debit Notes",
                          count: report.summary.debitNoteCount,
                          icon: FileCheck2,
                        },
                      ].map((item) => (
                        <div
                          key={item.title}
                          className="flex items-center justify-between rounded-xl border border-slate-200 p-4"
                        >
                          <div>
                            <p className="text-sm text-slate-500">
                              {item.title}
                            </p>
                            <p className="mt-1 text-xl font-bold text-slate-900">
                              {item.count}
                            </p>
                          </div>
                          <item.icon className="text-blue-600" size={22} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-3 font-bold text-slate-900">
                      Supply Classification
                    </h3>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {[
                        {
                          title: "B2B",
                          count: report.summary.b2bCount,
                        },
                        {
                          title: "B2CL",
                          count: report.summary.b2clCount,
                        },
                        {
                          title: "B2CS",
                          count: report.summary.b2csCount,
                        },
                      ].map((item) => (
                        <div
                          key={item.title}
                          className="rounded-xl border border-slate-200 p-4"
                        >
                          <p className="text-sm font-semibold text-slate-500">
                            {item.title}
                          </p>
                          <p className="mt-2 text-2xl font-extrabold text-slate-900">
                            {item.count}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-3 font-bold text-slate-900">
                      Tax Adjustments
                    </h3>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[650px] text-sm">
                        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                          <tr>
                            <th className="p-3">Document Type</th>
                            <th className="p-3 text-right">Taxable Value</th>
                            <th className="p-3 text-right">CGST</th>
                            <th className="p-3 text-right">SGST</th>
                            <th className="p-3 text-right">IGST</th>
                            <th className="p-3 text-right">Total GST</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {[
                            {
                              title: "Invoices",
                              data: report.adjustments.invoices,
                            },
                            {
                              title: "Credit Notes",
                              data: report.adjustments.creditNotes,
                            },
                            {
                              title: "Debit Notes",
                              data: report.adjustments.debitNotes,
                            },
                          ].map((item) => (
                            <tr key={item.title}>
                              <td className="p-3 font-semibold text-slate-800">
                                {item.title}
                              </td>
                              <td className="p-3 text-right">
                                {money(item.data.taxableValue)}
                              </td>
                              <td className="p-3 text-right">
                                {money(item.data.cgst)}
                              </td>
                              <td className="p-3 text-right">
                                {money(item.data.sgst)}
                              </td>
                              <td className="p-3 text-right">
                                {money(item.data.igst)}
                              </td>
                              <td className="p-3 text-right font-semibold">
                                {money(item.data.totalTax)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* DOCUMENT TABLES */}
              {showDocuments && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">Document No.</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3">GSTIN</th>
                        <th className="p-3">POS</th>
                        <th className="p-3 text-right">Taxable</th>
                        <th className="p-3 text-right">CGST</th>
                        <th className="p-3 text-right">SGST</th>
                        <th className="p-3 text-right">IGST</th>
                        <th className="p-3 text-right">Total</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {documentRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="p-3 font-semibold text-slate-800">
                            {row.documentNumber || "-"}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            {formatDate(row.date)}
                          </td>
                          <td className="p-3">{row.customerName}</td>
                          <td className="p-3">{row.customerGstin || "-"}</td>
                          <td className="p-3">{row.placeOfSupply || "-"}</td>
                          <td className="p-3 text-right">
                            {money(row.taxableValue)}
                          </td>
                          <td className="p-3 text-right">{money(row.cgst)}</td>
                          <td className="p-3 text-right">{money(row.sgst)}</td>
                          <td className="p-3 text-right">{money(row.igst)}</td>
                          <td className="p-3 text-right font-bold">
                            {money(row.invoiceValue)}
                          </td>
                        </tr>
                      ))}

                      {documentRows.length === 0 && (
                        <tr>
                          <td
                            colSpan={10}
                            className="p-10 text-center text-slate-500"
                          >
                            No records found for this section.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* RATE SUMMARY */}
              {activeTab === "rates" && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[750px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">GST Rate</th>
                        <th className="p-3 text-right">Taxable Value</th>
                        <th className="p-3 text-right">CGST</th>
                        <th className="p-3 text-right">SGST</th>
                        <th className="p-3 text-right">IGST</th>
                        <th className="p-3 text-right">Total GST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.rateSummary.map((row, index) => (
                        <tr key={`${row.gstRate}-${index}`}>
                          <td className="p-3 font-bold">{row.gstRate}%</td>
                          <td className="p-3 text-right">
                            {money(row.taxableValue)}
                          </td>
                          <td className="p-3 text-right">{money(row.cgst)}</td>
                          <td className="p-3 text-right">{money(row.sgst)}</td>
                          <td className="p-3 text-right">{money(row.igst)}</td>
                          <td className="p-3 text-right font-bold">
                            {money(row.totalTax)}
                          </td>
                        </tr>
                      ))}

                      {report.rateSummary.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="p-8 text-center text-slate-500"
                          >
                            No rate summary available.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* HSN SUMMARY */}
              {activeTab === "hsn" && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                      <tr>
                        <th className="p-3">HSN/SAC</th>
                        <th className="p-3">Description</th>
                        <th className="p-3 text-right">Quantity</th>
                        <th className="p-3">Unit</th>
                        <th className="p-3 text-right">Taxable Value</th>
                        <th className="p-3 text-right">Total GST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.hsnSummary.map((row, index) => (
                        <tr key={`${row.hsnSacCode}-${index}`}>
                          <td className="p-3 font-bold">{row.hsnSacCode}</td>
                          <td className="p-3">{row.description || "-"}</td>
                          <td className="p-3 text-right">{row.quantity}</td>
                          <td className="p-3">{row.unit}</td>
                          <td className="p-3 text-right">
                            {money(row.taxableValue)}
                          </td>
                          <td className="p-3 text-right font-bold">
                            {money(row.totalTax)}
                          </td>
                        </tr>
                      ))}

                      {report.hsnSummary.length === 0 && (
                        <tr>
                          <td
                            colSpan={6}
                            className="p-8 text-center text-slate-500"
                          >
                            No HSN summary available.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* REPORT INFORMATION */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-bold text-slate-700">
              Report Information
            </p>
            <div className="mt-2 space-y-1 text-xs text-slate-500">
              <p>Source: {report.reportInfo.source}</p>
              <p>Generated: {formatDate(report.reportInfo.generatedAt)}</p>
              <p>Status: {report.reportInfo.filingStatus}</p>
              <p>
                B2CL threshold configured in API:{" "}
                {money(report.reportInfo.b2clThreshold)}
              </p>
            </div>
          </div>
        </>
      )}

      {/* EMPTY STATE */}
      {!report && !loading && !error && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <FileText size={27} />
          </div>
          <h3 className="mt-4 text-lg font-bold text-slate-900">
            Generate Your GSTR-1 Report
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
            Select your Business Profile, choose the return period and click
            Generate GSTR-1 to review your outward supply details.
          </p>
        </div>
      )}
    </div>
  );
}
