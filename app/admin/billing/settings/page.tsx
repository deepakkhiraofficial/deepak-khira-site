"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  FileCheck,
  MapPin,
  Landmark,
  Receipt,
  Plus,
  RefreshCw,
  Save,
  Star,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  registrationType: string;
  gstin?: string;
  pan?: string;
  businessType: string;
  phone?: string;
  email?: string;
  website?: string;
  address: string;
  city: string;
  district?: string;
  state: string;
  stateCode: string;
  pincode: string;
  bankDetails?: {
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    ifsc?: string;
    branch?: string;
    upiId?: string;
  };
  invoiceSettings?: {
    prefix?: string;
    terms?: string;
    footer?: string;
    showBankDetails?: boolean;
  };
  isDefault: boolean;
  isActive: boolean;
};

const initialForm = {
  legalName: "DEEPAK KHIRA ENTERPRISES",
  tradeName: "DEEPAK KHIRA ENTERPRISES",
  registrationType: "REGULAR",
  gstin: "",
  pan: "",
  businessType: "PROPRIETORSHIP",
  phone: "",
  email: "",
  website: "",
  address: "",
  city: "Dabra",
  district: "Gwalior",
  state: "Madhya Pradesh",
  stateCode: "23",
  pincode: "",
  bankDetails: {
    bankName: "",
    accountHolder: "DEEPAK KHIRA ENTERPRISES",
    accountNumber: "",
    ifsc: "",
    branch: "",
    upiId: "",
  },
  invoiceSettings: {
    prefix: "INV",
    terms: "Goods once sold will not be taken back.",
    footer: "Thank you for your business!",
    showBankDetails: true,
  },
  isDefault: true,
  isActive: true,
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

function Section({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Icon size={20} />
        </div>
        <div>
          <h2 className="font-bold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 sm:p-6">
        {children}
      </div>
    </section>
  );
}

export default function BusinessProfileSettingsPage() {
  const [form, setForm] = useState(initialForm);
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingProfile, setViewingProfile] = useState<BusinessProfile | null>(
    null
  );

  const [showAccount, setShowAccount] = useState(false);

  const fetchProfiles = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/billing/business-profile", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load business profiles.");
      }

      setProfiles(Array.isArray(result.data) ? result.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load profiles.");
    } finally {
      setLoading(false);
    }
  }, []);

  function handleEdit(profile: BusinessProfile) {
    setEditingId(profile._id);
    setError("");
    setSuccess("");

    setForm({
      legalName: profile.legalName || "",
      tradeName: profile.tradeName || "",
      registrationType: profile.registrationType || "REGULAR",
      gstin: profile.gstin || "",
      pan: profile.pan || "",
      businessType: profile.businessType || "PROPRIETORSHIP",
      phone: profile.phone || "",
      email: profile.email || "",
      website: (profile as any).website || "",
      address: profile.address || "",
      city: profile.city || "",
      district: profile.district || "",
      state: profile.state || "",
      stateCode: profile.stateCode || "",
      pincode: profile.pincode || "",
      bankDetails: {
        bankName: profile.bankDetails?.bankName || "",
        accountHolder: profile.bankDetails?.accountHolder || "",
        accountNumber: profile.bankDetails?.accountNumber || "",
        ifsc: profile.bankDetails?.ifsc || "",
        branch: profile.bankDetails?.branch || "",
        upiId: profile.bankDetails?.upiId || "",
      },
      invoiceSettings: {
        prefix: profile.invoiceSettings?.prefix || "INV",
        terms: profile.invoiceSettings?.terms || "",
        footer: profile.invoiceSettings?.footer || "",
        showBankDetails: profile.invoiceSettings?.showBankDetails !== false,
      },
      isDefault: profile.isDefault,
      isActive: profile.isActive,
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSetDefault(id: string) {
    if (!window.confirm("Set this business as your default profile?")) return;

    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/billing/business-profile/${id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isDefault: true }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to set default profile.");
      }

      setSuccess("Default business profile updated successfully.");
      await fetchProfiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update default profile."
      );
    }
  }

  async function handleDeactivate(id: string) {
    if (
      !window.confirm(
        "Are you sure you want to deactivate this business profile? Old records will be preserved."
      )
    ) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/admin/billing/business-profile/${id}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to deactivate profile.");
      }

      setSuccess("Business profile deactivated successfully.");
      await fetchProfiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to deactivate profile."
      );
    }
  }

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  function updateField(name: string, value: string | boolean) {
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function updateBank(name: string, value: string) {
    setForm((previous) => ({
      ...previous,
      bankDetails: {
        ...previous.bankDetails,
        [name]: value,
      },
    }));
  }

  function updateInvoice(name: string, value: string | boolean) {
    setForm((previous) => ({
      ...previous,
      invoiceSettings: {
        ...previous.invoiceSettings,
        [name]: value,
      },
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (form.registrationType !== "UNREGISTERED" && !form.gstin.trim()) {
      setError("Please enter your GSTIN.");
      return;
    }

    if (
      form.registrationType !== "UNREGISTERED" &&
      form.gstin.trim().slice(2, 12) !== form.pan.trim().toUpperCase() &&
      form.pan.trim()
    ) {
      setError("PAN does not match the PAN embedded in the GSTIN.");
      return;
    }

    const normalizedUpiId = form.bankDetails.upiId.trim().toLowerCase();

    if (
      normalizedUpiId &&
      !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/.test(normalizedUpiId)
    ) {
      setError("Please enter a valid UPI ID, for example name@bank.");
      return;
    }

    const normalizedIfsc = form.bankDetails.ifsc.trim().toUpperCase();

    if (normalizedIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalizedIfsc)) {
      setError("Please enter a valid 11-character IFSC code.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        editingId
          ? `/api/admin/billing/business-profile/${editingId}`
          : "/api/admin/billing/business-profile",
        {
          method: editingId ? "PATCH" : "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...form,
            gstin:
              form.registrationType === "UNREGISTERED"
                ? ""
                : form.gstin.toUpperCase().trim(),
            pan: form.pan.toUpperCase().trim(),
            bankDetails: {
              ...form.bankDetails,
              ifsc: normalizedIfsc,
              upiId: normalizedUpiId,
            },
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save business profile.");
      }

      setSuccess(
        editingId
          ? "Business profile updated successfully."
          : "Business profile created successfully."
      );

      setEditingId(null);
      setForm(initialForm);
      await fetchProfiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-7 pb-10">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-600">
            GST Billing / Settings
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Business Profile
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your legal business identity, GST details and invoice
            settings.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchProfiles}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
          <p>{success}</p>
        </div>
      )}

      {/* Existing Profiles */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900">
              Saved Business Profiles
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Your registered business identities
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
            {profiles.length} Profiles
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <RefreshCw size={17} className="animate-spin" />
            Loading profiles...
          </div>
        ) : profiles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <Building2 className="mx-auto text-slate-400" size={30} />
            <p className="mt-3 font-semibold text-slate-700">
              No business profile added yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Complete the form below to register your business.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {profiles.map((profile) => (
              <div
                key={profile._id}
                className="rounded-xl border border-slate-200 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Building2 size={20} />
                    </div>

                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900">
                        {profile.tradeName || profile.legalName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {profile.registrationType}
                      </p>
                    </div>
                  </div>

                  {profile.isDefault && (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">
                      <Star size={11} fill="currentColor" />
                      Default
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                  <p>
                    <strong className="text-slate-800">GSTIN:</strong>{" "}
                    {profile.gstin || "Not registered"}
                  </p>

                  <p>
                    <strong className="text-slate-800">State:</strong>{" "}
                    {profile.state} ({profile.stateCode})
                  </p>

                  <p>
                    <strong className="text-slate-800">City:</strong>{" "}
                    {profile.city}
                  </p>
                </div>

                {/* Profile Actions - Outside paragraph tags */}
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setViewingProfile(profile)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <Eye size={14} />
                    View
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEdit(profile)}
                    className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    Edit
                  </button>

                  {!profile.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(profile._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                    >
                      <Star size={14} />
                      Set Default
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeactivate(profile._id)}
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                  >
                    Deactivate
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Create Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-center gap-2">
          <Plus size={19} className="text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">
            {saving
              ? "Saving Profile..."
              : editingId
                ? "Update Business Profile"
                : "Create Business Profile"}
          </h2>
        </div>

        {/* Business Details */}
        <Section
          title="Business Information"
          description="Enter your registered business details"
          icon={Building2}
        >
          <div>
            <label className={labelClass}>Legal Business Name *</label>
            <input
              className={inputClass}
              required
              value={form.legalName}
              onChange={(e) => updateField("legalName", e.target.value)}
              placeholder="Legal business name"
            />
          </div>

          <div>
            <label className={labelClass}>Trade Name</label>
            <input
              className={inputClass}
              value={form.tradeName}
              onChange={(e) => updateField("tradeName", e.target.value)}
              placeholder="Trade name"
            />
          </div>

          <div>
            <label className={labelClass}>Business Type *</label>
            <select
              className={inputClass}
              value={form.businessType}
              onChange={(e) => updateField("businessType", e.target.value)}
            >
              <option value="PROPRIETORSHIP">Proprietorship</option>
              <option value="PARTNERSHIP">Partnership</option>
              <option value="COMPANY">Company</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>GST Registration Type *</label>
            <select
              className={inputClass}
              value={form.registrationType}
              onChange={(e) => updateField("registrationType", e.target.value)}
            >
              <option value="REGULAR">Regular GST</option>
              <option value="COMPOSITION">Composition GST</option>
              <option value="UNREGISTERED">Unregistered</option>
            </select>
          </div>
        </Section>

        {/* GST Details */}
        <Section
          title="GST & Tax Details"
          description="Enter GST registration and PAN information"
          icon={FileCheck}
        >
          <div>
            <label className={labelClass}>GSTIN *</label>
            <input
              className={inputClass}
              value={form.gstin}
              onChange={(e) =>
                updateField("gstin", e.target.value.toUpperCase())
              }
              placeholder="22AAAAA0000A1Z5"
              maxLength={15}
              disabled={form.registrationType === "UNREGISTERED"}
              required={form.registrationType !== "UNREGISTERED"}
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Enter your 15-character GST identification number.
            </p>
          </div>

          <div>
            <label className={labelClass}>PAN Number</label>
            <input
              className={inputClass}
              value={form.pan}
              onChange={(e) => updateField("pan", e.target.value.toUpperCase())}
              placeholder="ABCDE1234F"
              maxLength={10}
            />
          </div>
        </Section>

        {/* Contact */}
        <Section
          title="Contact Information"
          description="Business contact details"
          icon={Building2}
        >
          <div>
            <label className={labelClass}>Mobile Number</label>
            <input
              className={inputClass}
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              placeholder="Business mobile number"
            />
          </div>

          <div>
            <label className={labelClass}>Email Address</label>
            <input
              type="email"
              className={inputClass}
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="business@example.com"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>Website</label>
            <input
              className={inputClass}
              value={form.website}
              onChange={(e) => updateField("website", e.target.value)}
              placeholder="https://example.com"
            />
          </div>
        </Section>

        {/* Address */}
        <Section
          title="Registered Business Address"
          description="Address as per GST registration certificate"
          icon={MapPin}
        >
          <div className="sm:col-span-2">
            <label className={labelClass}>Full Address *</label>
            <textarea
              className={inputClass}
              rows={3}
              required
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
              placeholder="House number, street, area, landmark"
            />
          </div>

          <div>
            <label className={labelClass}>City *</label>
            <input
              className={inputClass}
              required
              value={form.city}
              onChange={(e) => updateField("city", e.target.value)}
            />
          </div>

          <div>
            <label className={labelClass}>District</label>
            <input
              className={inputClass}
              value={form.district}
              onChange={(e) => updateField("district", e.target.value)}
            />
          </div>

          <div>
            <label className={labelClass}>State *</label>
            <input
              className={inputClass}
              required
              value={form.state}
              onChange={(e) => updateField("state", e.target.value)}
            />
          </div>

          <div>
            <label className={labelClass}>GST State Code *</label>
            <input
              className={inputClass}
              required
              maxLength={2}
              value={form.stateCode}
              onChange={(e) =>
                updateField("stateCode", e.target.value.replace(/\D/g, ""))
              }
              placeholder="23"
            />
          </div>

          <div>
            <label className={labelClass}>PIN Code *</label>
            <input
              className={inputClass}
              required
              maxLength={6}
              value={form.pincode}
              onChange={(e) =>
                updateField("pincode", e.target.value.replace(/\D/g, ""))
              }
              placeholder="6-digit PIN"
            />
          </div>
        </Section>

        {/* Bank Details */}
        <Section
          title="Bank Account Details"
          description="Bank information for invoice printing"
          icon={Landmark}
        >
          <div>
            <label className={labelClass}>Bank Name</label>
            <input
              className={inputClass}
              value={form.bankDetails.bankName}
              onChange={(e) => updateBank("bankName", e.target.value)}
              placeholder="Bank name"
            />
          </div>

          <div>
            <label className={labelClass}>Account Holder Name</label>
            <input
              className={inputClass}
              value={form.bankDetails.accountHolder}
              onChange={(e) => updateBank("accountHolder", e.target.value)}
              placeholder="Account holder"
            />
          </div>

          <div>
            <label className={labelClass}>Account Number</label>
            <div className="relative">
              <input
                className={`${inputClass} pr-12`}
                type={showAccount ? "text" : "password"}
                autoComplete="off"
                value={form.bankDetails.accountNumber}
                onChange={(e) => updateBank("accountNumber", e.target.value)}
                placeholder="Bank account number"
              />
              <button
                type="button"
                onClick={() => setShowAccount((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                aria-label="Toggle account number visibility"
              >
                {showAccount ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <div>
            <label className={labelClass}>IFSC Code</label>
            <input
              className={inputClass}
              value={form.bankDetails.ifsc}
              onChange={(e) => updateBank("ifsc", e.target.value.toUpperCase())}
              placeholder="ABCD0123456"
              maxLength={11}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>Branch</label>
            <input
              className={inputClass}
              value={form.bankDetails.branch}
              onChange={(e) => updateBank("branch", e.target.value)}
              placeholder="Bank branch"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>UPI ID</label>
            <input
              className={inputClass}
              type="text"
              inputMode="email"
              autoComplete="off"
              spellCheck={false}
              value={form.bankDetails.upiId}
              onChange={(e) =>
                updateBank(
                  "upiId",
                  e.target.value.toLowerCase().replace(/\s/g, "")
                )
              }
              placeholder="yourname@bank"
              maxLength={320}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              UPI QR will be generated automatically on the invoice using this
              ID. No QR image upload is required.
            </p>
          </div>
        </Section>

        {/* Invoice Settings */}
        <Section
          title="Invoice Configuration"
          description="Customize your GST invoice details"
          icon={Receipt}
        >
          <div>
            <label className={labelClass}>Invoice Prefix</label>
            <input
              className={inputClass}
              value={form.invoiceSettings.prefix}
              onChange={(e) =>
                updateInvoice("prefix", e.target.value.toUpperCase())
              }
              placeholder="INV"
              maxLength={10}
            />
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3">
            <input
              id="showBank"
              type="checkbox"
              checked={form.invoiceSettings.showBankDetails}
              onChange={(e) =>
                updateInvoice("showBankDetails", e.target.checked)
              }
              className="h-4 w-4 accent-blue-600"
            />
            <label
              htmlFor="showBank"
              className="text-sm font-medium text-slate-700"
            >
              Show bank details on invoice
            </label>
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>Invoice Terms & Conditions</label>
            <textarea
              className={inputClass}
              rows={3}
              value={form.invoiceSettings.terms}
              onChange={(e) => updateInvoice("terms", e.target.value)}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelClass}>Invoice Footer</label>
            <textarea
              className={inputClass}
              rows={2}
              value={form.invoiceSettings.footer}
              onChange={(e) => updateInvoice("footer", e.target.value)}
            />
          </div>
        </Section>

        {/* Default Profile */}
        <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => updateField("isDefault", e.target.checked)}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Star size={16} className="text-amber-500" />
                Set as Default Business Profile
              </span>
              <span className="mt-1 block text-xs leading-5 text-slate-500">
                This business will be selected as your default profile for
                billing.
              </span>
            </span>
          </label>
        </section>

        {/* Submit */}
        <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              setForm(initialForm);
              setEditingId(null);
              setShowAccount(false);
              setError("");
              setSuccess("");
            }}
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            {editingId ? "Cancel Edit" : "Reset Form"}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Saving Profile..." : "Save Business Profile"}
          </button>
        </div>
      </form>

      {viewingProfile && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Business Profile Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {viewingProfile.legalName}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setViewingProfile(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                Close
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                ["Legal Name", viewingProfile.legalName],
                ["Trade Name", viewingProfile.tradeName],
                ["GSTIN", viewingProfile.gstin || "Not registered"],
                ["PAN", viewingProfile.pan],
                ["Registration", viewingProfile.registrationType],
                ["Business Type", viewingProfile.businessType],
                ["Phone", viewingProfile.phone],
                ["Email", viewingProfile.email],
                ["Address", viewingProfile.address],
                ["City", viewingProfile.city],
                ["District", viewingProfile.district],
                ["State", viewingProfile.state],
                ["State Code", viewingProfile.stateCode],
                ["PIN Code", viewingProfile.pincode],
                ["Bank", viewingProfile.bankDetails?.bankName],
                ["Account Holder", viewingProfile.bankDetails?.accountHolder],
                ["IFSC", viewingProfile.bankDetails?.ifsc],
                ["UPI ID", viewingProfile.bankDetails?.upiId],
                ["Invoice Prefix", viewingProfile.invoiceSettings?.prefix],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-1 break-words text-sm font-semibold text-slate-800">
                    {value || "—"}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  handleEdit(viewingProfile);
                  setViewingProfile(null);
                }}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Edit Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
