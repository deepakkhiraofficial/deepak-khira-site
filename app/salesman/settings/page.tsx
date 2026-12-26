"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Settings,
  UserRound,
  Mail,
  ShieldCheck,
  Building2,
  BriefcaseBusiness,
  LockKeyhole,
  Bell,
  Smartphone,
  MapPin,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Info,
} from "lucide-react";

type Profile = {
  mobile: string;
  photo: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  joiningDate: string;
  employeeId: string;
  emergencyContact: string;
  remarks: string;
};

type UserData = {
  id: string;
  name: string;
  email: string;
  role: string;
  profile: Profile;
  assignedBrandCount: number;
};

type BusinessData = {
  id: string;
  legalName: string;
  tradeName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  user?: UserData;
  businessProfile?: BusinessData;
};

async function readJson(response: Response): Promise<ApiResponse> {
  try {
    return await response.json();
  } catch {
    return { success: false, message: "Invalid server response." };
  }
}

function SettingRow({
  icon: Icon,
  title,
  description,
  value,
}: {
  icon: typeof Settings;
  title: string;
  description: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3 py-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
        <Icon size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-800">{title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
        <p className="mt-2 break-all text-sm font-semibold text-slate-700">
          {value || "Not available"}
        </p>
      </div>
      <ShieldCheck size={17} className="mt-2 shrink-0 text-emerald-600" />
    </div>
  );
}

export default function SalesmanSettingsPage() {
  const [user, setUser] = useState<UserData | null>(null);
  const [business, setBusiness] = useState<BusinessData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/salesman/profile", {
        cache: "no-store",
        credentials: "same-origin",
      });

      const data = await readJson(response);

      if (!response.ok || !data.success || !data.user) {
        throw new Error(data.message || "Unable to load account settings.");
      }

      setUser(data.user);
      setBusiness(data.businessProfile || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2 size={34} className="mx-auto animate-spin text-blue-600" />
          <p className="mt-3 text-sm text-slate-500">
            Loading account settings...
          </p>
        </div>
      </div>
    );
  }

  if (error || !user) {
    return (
      <main className="mx-auto max-w-3xl p-5 sm:p-8">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
          <AlertCircle size={25} className="text-red-600" />
          <h1 className="mt-3 font-bold text-red-900">
            Unable to load settings
          </h1>
          <p className="mt-2 text-sm text-red-700">
            {error || "Account information is unavailable."}
          </p>
          <button
            type="button"
            onClick={() => void loadSettings()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <RefreshCw size={16} />
            Try Again
          </button>
        </div>
      </main>
    );
  }

  const profile = user.profile || {
    mobile: "",
    photo: "",
    address: "",
    city: "",
    state: "",
    pinCode: "",
    joiningDate: "",
    employeeId: "",
    emergencyContact: "",
    remarks: "",
  };

  const profileFields = [
    user.name,
    profile.mobile,
    profile.address,
    profile.city,
    profile.state,
    profile.pinCode,
    profile.employeeId,
    profile.joiningDate,
  ];

  const completion = Math.round(
    (profileFields.filter((value) => Boolean(value?.trim())).length /
      profileFields.length) *
      100
  );

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
      <header>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600">
          <Settings size={15} />
          Salesman Portal
        </div>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Account Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review your account, security and business assignment.
        </p>
      </header>

      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2
            size={22}
            className="mt-0.5 shrink-0 text-emerald-700"
          />
          <div>
            <h2 className="font-bold text-emerald-900">
              Account access verified
            </h2>
            <p className="mt-1 text-sm leading-6 text-emerald-800">
              Your salesman session and assigned business profile were
              successfully verified by the server.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-2 flex items-center gap-3">
              <UserRound className="text-blue-600" size={21} />
              <div>
                <h2 className="font-bold text-slate-900">
                  Account Information
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Information associated with your login.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              <SettingRow
                icon={UserRound}
                title="Full Name"
                description="Your salesman display name."
                value={user.name}
              />
              <SettingRow
                icon={Mail}
                title="Login Email"
                description="Your registered login email address."
                value={user.email}
              />
              <SettingRow
                icon={ShieldCheck}
                title="Account Role"
                description="Your portal access role."
                value="Salesman"
              />
              <SettingRow
                icon={Smartphone}
                title="Mobile Number"
                description="Contact number in your profile."
                value={profile.mobile}
              />
            </div>

            <Link
              href="/salesman/profile"
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Manage My Profile
              <ArrowRight size={16} />
            </Link>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-2 flex items-center gap-3">
              <Building2 size={21} className="text-blue-600" />
              <div>
                <h2 className="font-bold text-slate-900">Assigned Business</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Your business assignment is controlled by the administrator.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              <SettingRow
                icon={Building2}
                title="Business Name"
                description="Assigned legal business name."
                value={business?.legalName || ""}
              />
              <SettingRow
                icon={BriefcaseBusiness}
                title="Trade Name"
                description="Assigned business trade name."
                value={business?.tradeName || ""}
              />
              <SettingRow
                icon={Mail}
                title="Business Email"
                description="Business contact email."
                value={business?.email || ""}
              />
              <SettingRow
                icon={MapPin}
                title="Business Address"
                description="Registered business address."
                value={
                  business
                    ? [
                        business.address,
                        business.city,
                        business.district,
                        business.state,
                        business.pincode,
                      ]
                        .filter(Boolean)
                        .join(", ")
                    : ""
                }
              />
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <ActivityIcon />
              <h2 className="font-bold text-slate-900">Profile Completion</h2>
            </div>

            <p className="mt-5 text-3xl font-extrabold text-slate-900">
              {completion}%
            </p>

            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={completion}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Profile completion"
            >
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${completion}%` }}
              />
            </div>

            <p className="mt-3 text-xs leading-5 text-slate-500">
              Complete your personal and employment details to keep your profile
              up to date.
            </p>

            <Link
              href="/salesman/profile"
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              Complete Profile <ArrowRight size={15} />
            </Link>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <LockKeyhole size={19} className="text-blue-600" />
              <h2 className="font-bold text-slate-900">Security</h2>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-2 text-slate-600">
                <ShieldCheck
                  size={17}
                  className="mt-0.5 shrink-0 text-emerald-600"
                />
                <span>Login is protected by an HTTP-only session cookie.</span>
              </div>
              <div className="flex items-start gap-2 text-slate-600">
                <LockKeyhole
                  size={17}
                  className="mt-0.5 shrink-0 text-emerald-600"
                />
                <span>
                  Business assignment and permissions are server controlled.
                </span>
              </div>
              <div className="flex items-start gap-2 text-slate-600">
                <Mail size={17} className="mt-0.5 shrink-0 text-emerald-600" />
                <span>Login email cannot be changed from this page.</span>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-3">
              <div className="flex items-start gap-2">
                <Info size={17} className="mt-0.5 shrink-0 text-amber-700" />
                <p className="text-xs leading-5 text-amber-800">
                  For login email or password assistance, contact your
                  administrator. Self-service password changes are not
                  configured here.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Bell size={19} className="text-blue-600" />
              <h2 className="font-bold text-slate-900">Notifications</h2>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Notification preferences are not currently available in your
              account settings.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">Account ID</h2>
            <p className="mt-2 break-all font-mono text-xs text-slate-500">
              {user.id}
            </p>
            <p className="mt-3 text-xs text-slate-400">
              Keep this ID available when contacting your administrator for
              account support.
            </p>
          </section>
        </aside>
      </div>

      <div className="pb-5 text-center text-xs text-slate-400">
        Salesman Portal · Account Settings
      </div>
    </main>
  );
}

function ActivityIcon() {
  return <Settings size={19} className="text-blue-600" />;
}
