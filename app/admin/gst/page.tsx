"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  FileBarChart,
  FileText,
  Landmark,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  registrationType: string;
  gstin?: string;
  pan?: string;
  businessType?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  district?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  isDefault: boolean;
  isActive: boolean;
};

type ProfilesResponse = {
  success: boolean;
  message?: string;
  data?: BusinessProfile[];
};

const QUICK_LINKS = [
  {
    title: "GST Reports",
    description: "Review available GST summaries and tax reports.",
    href: "/admin/gst/reports",
    icon: FileBarChart,
    accent: "bg-violet-50 text-violet-700",
  },
  {
    title: "GSTR-1",
    description: "Open the existing outward-supplies return workspace.",
    href: "/admin/gst/gstr-1",
    icon: FileText,
    accent: "bg-blue-50 text-blue-700",
  },
  {
    title: "GSTR-3B",
    description: "Open the existing summary return workspace.",
    href: "/admin/gst/gstr-3b",
    icon: FileText,
    accent: "bg-emerald-50 text-emerald-700",
  },
  {
    title: "Business Profiles",
    description: "Create, edit and manage business registrations.",
    href: "/admin/gst/business-profiles",
    icon: Building2,
    accent: "bg-amber-50 text-amber-700",
  },
] as const;

function registrationLabel(value: string): string {
  switch (value) {
    case "REGULAR":
      return "Regular GST";
    case "COMPOSITION":
      return "Composition";
    case "UNREGISTERED":
      return "Unregistered";
    default:
      return value || "Not specified";
  }
}

function ProfileDetail({ label, value }: { label: string; value?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-800">
        {value?.trim() || "—"}
      </p>
    </div>
  );
}

export default function GstDashboardPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchProfiles = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await fetch("/api/admin/billing/business-profile", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const result = (await response.json()) as ProfilesResponse;

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load business profiles.");
      }

      const allProfiles = Array.isArray(result.data) ? result.data : [];
      setProfiles(allProfiles);

      setSelectedProfileId((currentId) => {
        const current = allProfiles.find(
          (profile) => profile._id === currentId && profile.isActive
        );

        if (current) return current._id;

        const defaultProfile = allProfiles.find(
          (profile) => profile.isActive && profile.isDefault
        );

        const firstActive = allProfiles.find((profile) => profile.isActive);

        return defaultProfile?._id || firstActive?._id || "";
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading profiles."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchProfiles();
  }, [fetchProfiles]);

  const activeProfiles = useMemo(
    () => profiles.filter((profile) => profile.isActive),
    [profiles]
  );

  const registeredProfiles = useMemo(
    () =>
      activeProfiles.filter(
        (profile) => profile.registrationType !== "UNREGISTERED"
      ),
    [activeProfiles]
  );

  const selectedProfile = useMemo(
    () =>
      activeProfiles.find((profile) => profile._id === selectedProfileId) ||
      null,
    [activeProfiles, selectedProfileId]
  );

  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-6 pb-10">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-blue-600">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            Admin / GST Management
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            GST Dashboard
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Manage business registrations, GST reports and return workspaces
            from one place.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchProfiles(true)}
          disabled={loading || refreshing}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          Refresh Profiles
        </button>
      </header>

      {error ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={19} className="mt-0.5 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold text-red-800">
                Unable to load GST business profiles
              </p>
              <p className="mt-1 text-sm text-red-700">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchProfiles(true)}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            Try Again
          </button>
        </div>
      ) : null}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Active Business Profiles
              </p>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
                {loading ? "—" : activeProfiles.length}
              </p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Building2 size={21} />
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Profiles currently marked active
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-500">
                GST Registered Profiles
              </p>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
                {loading ? "—" : registeredProfiles.length}
              </p>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck size={21} />
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Regular and composition registrations
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Default Business
              </p>
              <p className="mt-3 truncate text-lg font-extrabold text-slate-900">
                {loading
                  ? "Loading…"
                  : selectedProfile?.tradeName ||
                    selectedProfile?.legalName ||
                    "Not configured"}
              </p>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Landmark size={21} />
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Currently selected active profile
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Business Profile Overview
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Select an active profile to review its registration details.
            </p>
          </div>
          <Link
            href="/admin/gst/business-profiles"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            <Building2 size={16} />
            Manage Profiles
            <ArrowUpRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="mt-5 h-36 animate-pulse rounded-xl bg-slate-100" />
        ) : activeProfiles.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
            <Building2 size={32} className="mx-auto text-slate-400" />
            <h3 className="mt-3 font-bold text-slate-800">
              No active business profile
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Add or activate a business profile before managing GST
              registrations.
            </p>
            <Link
              href="/admin/gst/business-profiles"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Create Business Profile
              <ArrowUpRight size={15} />
            </Link>
          </div>
        ) : (
          <>
            <label
              htmlFor="gst-business-profile"
              className="mt-5 block text-sm font-semibold text-slate-700"
            >
              Active Business Profile
            </label>
            <select
              id="gst-business-profile"
              value={selectedProfileId}
              onChange={(event) => setSelectedProfileId(event.target.value)}
              className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 sm:max-w-xl"
            >
              {activeProfiles.map((profile) => (
                <option key={profile._id} value={profile._id}>
                  {profile.tradeName || profile.legalName}
                  {profile.isDefault ? " (Default)" : ""}
                </option>
              ))}
            </select>

            {selectedProfile ? (
              <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50/80 p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Selected business
                    </p>
                    <h3 className="mt-1 break-words text-lg font-extrabold text-slate-900">
                      {selectedProfile.tradeName || selectedProfile.legalName}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                        {registrationLabel(selectedProfile.registrationType)}
                      </span>
                      {selectedProfile.isDefault ? (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                          Default profile
                        </span>
                      ) : null}
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        Active
                      </span>
                    </div>
                  </div>
                  <CheckCircle2
                    className="shrink-0 text-emerald-600"
                    size={22}
                  />
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <ProfileDetail
                    label="Legal Name"
                    value={selectedProfile.legalName}
                  />
                  <ProfileDetail
                    label="GSTIN"
                    value={selectedProfile.gstin || "Not registered"}
                  />
                  <ProfileDetail label="State" value={selectedProfile.state} />
                  <ProfileDetail
                    label="State Code"
                    value={selectedProfile.stateCode}
                  />
                  <ProfileDetail label="PAN" value={selectedProfile.pan} />
                  <ProfileDetail
                    label="Contact"
                    value={selectedProfile.phone}
                  />
                  <ProfileDetail label="City" value={selectedProfile.city} />
                  <ProfileDetail
                    label="PIN Code"
                    value={selectedProfile.pincode}
                  />
                </div>
                {selectedProfile.address ? (
                  <div className="mt-4 border-t border-slate-200 pt-4">
                    <ProfileDetail
                      label="Registered Address"
                      value={[
                        selectedProfile.address,
                        selectedProfile.city,
                        selectedProfile.district,
                        selectedProfile.state,
                        selectedProfile.pincode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            GST & Compliance Workspace
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Open an existing GST module. Each link keeps its current route and
            implementation.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_LINKS.map(
            ({ title, description, href, icon: Icon, accent }) => (
                <Link
                key={href}
                href={
                  title === "GST Reports" && selectedProfileId
                    ? `${href}?businessProfileId=${encodeURIComponent(selectedProfileId)}`
                    : href
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}
                  >
                    <Icon size={21} />
                  </span>
                  <ArrowUpRight
                    size={18}
                    className="text-slate-300 transition group-hover:text-blue-600"
                  />
                </div>
                <h3 className="mt-5 font-bold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {description}
                </p>
              </Link>
            )
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Wallet className="mt-0.5 shrink-0 text-blue-700" size={20} />
          <div>
            <h2 className="font-bold text-blue-950">
              Profile and report scope
            </h2>
            <p className="mt-1 text-sm leading-6 text-blue-900/80">
              This dashboard displays the selected profile details and links to
              the existing GST pages. The current billing dashboard API does not
              accept a selected business profile filter, so this page
              intentionally does not display profile-specific tax totals or
              imply that the existing reports are filtered by the selector.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
