"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Building2,
  Loader2,
  Search,
  Check,
  ChevronDown,
  X,
  RotateCcw,
  Clock3,
  UserRound,
  Contact,
  MapPin,
  Wallet,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Info,
} from "lucide-react";

interface BusinessProfile {
  _id: string;
  businessName?: string;
  legalName?: string;
  tradeName?: string;
  name?: string;
  state?: string;
  stateCode?: string;
  isDefault?: boolean;
}

type SupplierType = "REGISTERED" | "UNREGISTERED";
type BalanceType = "PAYABLE" | "ADVANCE";

type SupplierForm = {
  businessProfileId: string;
  supplierType: SupplierType;
  supplierName: string;
  companyName: string;
  gstin: string;
  phone: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  openingBalance: string;
  balanceType: BalanceType;
  notes: string;
};

type SupplierDraft = {
  version: 1;
  savedAt: string;
  form: SupplierForm;
};

type DraftStatus = "idle" | "saving" | "saved" | "restored";

const DRAFT_STORAGE_KEY = "khiramart:admin:draft:supplier-create:v1";

const INITIAL_FORM: SupplierForm = {
  businessProfileId: "",
  supplierType: "REGISTERED",
  supplierName: "",
  companyName: "",
  gstin: "",
  phone: "",
  email: "",
  billingAddress: "",
  shippingAddress: "",
  city: "",
  state: "Madhya Pradesh",
  stateCode: "23",
  pincode: "",
  openingBalance: "0",
  balanceType: "PAYABLE",
  notes: "",
};

const inputClass =
  "mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] font-medium text-slate-900 shadow-sm outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";

const labelClass = "text-sm font-semibold text-slate-700";

function createInitialForm(profileId = ""): SupplierForm {
  return { ...INITIAL_FORM, businessProfileId: profileId };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSupplierDraft(): SupplierDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.form)) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      return null;
    }

    const form = parsed.form;
    const supplierType: SupplierType =
      form.supplierType === "UNREGISTERED" ? "UNREGISTERED" : "REGISTERED";
    const balanceType: BalanceType =
      form.balanceType === "ADVANCE" ? "ADVANCE" : "PAYABLE";

    const restored: SupplierForm = {
      businessProfileId:
        typeof form.businessProfileId === "string"
          ? form.businessProfileId
          : "",
      supplierType,
      supplierName:
        typeof form.supplierName === "string" ? form.supplierName : "",
      companyName: typeof form.companyName === "string" ? form.companyName : "",
      gstin: typeof form.gstin === "string" ? form.gstin : "",
      phone: typeof form.phone === "string" ? form.phone : "",
      email: typeof form.email === "string" ? form.email : "",
      billingAddress:
        typeof form.billingAddress === "string" ? form.billingAddress : "",
      shippingAddress:
        typeof form.shippingAddress === "string" ? form.shippingAddress : "",
      city: typeof form.city === "string" ? form.city : "",
      state: typeof form.state === "string" ? form.state : INITIAL_FORM.state,
      stateCode:
        typeof form.stateCode === "string"
          ? form.stateCode
          : INITIAL_FORM.stateCode,
      pincode: typeof form.pincode === "string" ? form.pincode : "",
      openingBalance:
        typeof form.openingBalance === "string" ? form.openingBalance : "0",
      balanceType,
      notes: typeof form.notes === "string" ? form.notes : "",
    };

    return {
      version: 1,
      savedAt:
        typeof parsed.savedAt === "string"
          ? parsed.savedAt
          : new Date().toISOString(),
      form: restored,
    };
  } catch {
    return null;
  }
}

function hasSupplierDraftData(form: SupplierForm): boolean {
  return Boolean(
    form.supplierName.trim() ||
    form.companyName.trim() ||
    form.gstin.trim() ||
    form.phone.trim() ||
    form.email.trim() ||
    form.billingAddress.trim() ||
    form.shippingAddress.trim() ||
    form.city.trim() ||
    form.pincode.trim() ||
    Number(form.openingBalance) !== 0 ||
    form.notes.trim()
  );
}

function writeSupplierDraft(form: SupplierForm): string | null {
  try {
    const savedAt = new Date().toISOString();
    const draft: SupplierDraft = { version: 1, savedAt, form };
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return savedAt;
  } catch {
    return null;
  }
}

function removeSupplierDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}

function getProfileName(profile: BusinessProfile): string {
  return (
    profile.businessName ||
    profile.tradeName ||
    profile.legalName ||
    profile.name ||
    profile._id
  );
}

function formatSavedTime(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NewSupplierPage() {
  const router = useRouter();
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState<SupplierForm>(() => createInitialForm());
  const [draftStatus, setDraftStatus] = useState<DraftStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const submissionSucceededRef = useRef(false);

  const selectedProfile = useMemo(
    () =>
      profiles.find((profile) => profile._id === form.businessProfileId) ||
      null,
    [profiles, form.businessProfileId]
  );

  useEffect(() => {
    let cancelled = false;

    const fetchProfiles = async () => {
      try {
        const response = await fetch("/api/admin/billing/business-profile", {
          credentials: "include",
          cache: "no-store",
        });
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load business profiles."
          );
        }

        const profileData: BusinessProfile[] = Array.isArray(result.data)
          ? result.data
          : Array.isArray(result.data?.profiles)
            ? result.data.profiles
            : [];

        if (cancelled) return;

        setProfiles(profileData);
        const defaultProfile =
          profileData.find((profile) => profile.isDefault) ||
          profileData[0] ||
          null;
        const draft = readSupplierDraft();
        const draftProfileIsValid =
          !!draft &&
          (!draft.form.businessProfileId ||
            profileData.some(
              (profile) => profile._id === draft.form.businessProfileId
            ));

        if (draft && draftProfileIsValid) {
          setForm({
            ...draft.form,
            businessProfileId:
              draft.form.businessProfileId || defaultProfile?._id || "",
          });
          setLastSavedAt(draft.savedAt);
          setDraftStatus("restored");
        } else {
          if (draft) removeSupplierDraft();
          setForm(createInitialForm(defaultProfile?._id || ""));
        }
        setDraftHydrated(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load business profiles."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingProfiles(false);
        }
      }
    };

    void fetchProfiles();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!draftHydrated || saving || submissionSucceededRef.current) return;

    if (!hasSupplierDraftData(form)) {
      removeSupplierDraft();
      setDraftStatus("idle");
      setLastSavedAt(null);
      return;
    }

    setDraftStatus("saving");
    const timer = window.setTimeout(() => {
      const savedAt = writeSupplierDraft(form);
      if (savedAt) {
        setLastSavedAt(savedAt);
        setDraftStatus("saved");
      }
    }, 450);

    const flush = () => {
      if (submissionSucceededRef.current || !hasSupplierDraftData(form)) return;
      writeSupplierDraft(form);
    };

    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, [form, draftHydrated, saving]);

  const handleFieldChange = <K extends keyof SupplierForm>(
    name: K,
    value: SupplierForm[K]
  ) => {
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const handleChange = (
    event: ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = event.target;
    if (name === "gstin") {
      handleFieldChange(
        "gstin",
        value
          .toUpperCase()
          .replace(/[^0-9A-Z]/g, "")
          .slice(0, 15)
      );
      return;
    }
    if (name === "phone") {
      handleFieldChange("phone", value.replace(/\D/g, "").slice(0, 10));
      return;
    }
    if (name === "pincode") {
      handleFieldChange("pincode", value.replace(/\D/g, "").slice(0, 6));
      return;
    }
    if (name === "stateCode") {
      handleFieldChange("stateCode", value.replace(/\D/g, "").slice(0, 2));
      return;
    }

    if (name in form) {
      setForm((previous) => ({ ...previous, [name]: value }) as SupplierForm);
      setError("");
    }
  };

  const handleSupplierTypeChange = (supplierType: SupplierType) => {
    setForm((previous) => ({
      ...previous,
      supplierType,
      gstin: supplierType === "UNREGISTERED" ? "" : previous.gstin,
    }));
    setError("");
  };

  const handleDiscardDraft = () => {
    if (
      !window.confirm(
        "Discard this supplier form draft? All unsaved details will be removed."
      )
    ) {
      return;
    }
    removeSupplierDraft();
    setForm(
      createInitialForm(form.businessProfileId || selectedProfile?._id || "")
    );
    setDraftStatus("idle");
    setLastSavedAt(null);
    setError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!form.businessProfileId || !selectedProfile) {
      setError("Please select a valid business profile.");
      return;
    }
    if (!form.supplierName.trim()) {
      setError("Supplier name is required.");
      return;
    }
    if (form.supplierType === "REGISTERED" && !form.gstin.trim()) {
      setError("GSTIN is required for registered suppliers.");
      return;
    }
    if (form.gstin.trim() && !/^[0-9A-Z]{15}$/i.test(form.gstin.trim())) {
      setError("Please enter a valid 15-character GSTIN.");
      return;
    }
    if (form.phone.trim() && !/^[0-9]{10}$/.test(form.phone.trim())) {
      setError("Phone number must contain exactly 10 digits.");
      return;
    }
    if (form.pincode.trim() && !/^[0-9]{6}$/.test(form.pincode.trim())) {
      setError("Pincode must contain exactly 6 digits.");
      return;
    }
    if (form.stateCode.trim() && !/^[0-9]{2}$/.test(form.stateCode.trim())) {
      setError("State code must contain 2 digits.");
      return;
    }

    const openingBalance = Number(form.openingBalance);
    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      setError("Please enter a valid non-negative opening balance.");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        ...form,
        supplierName: form.supplierName.trim(),
        companyName: form.companyName.trim(),
        gstin:
          form.supplierType === "REGISTERED"
            ? form.gstin.trim().toUpperCase()
            : "",
        phone: form.phone.trim(),
        email: form.email.trim(),
        billingAddress: form.billingAddress.trim(),
        shippingAddress: form.shippingAddress.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        stateCode: form.stateCode.trim(),
        pincode: form.pincode.trim(),
        notes: form.notes.trim(),
        openingBalance,
      };

      const response = await fetch("/api/admin/billing/suppliers", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Supplier creation failed.");
      }

      submissionSucceededRef.current = true;
      removeSupplierDraft();
      router.push("/admin/distributor/suppliers");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const balancePreview = useMemo(() => {
    const amount = Number(form.openingBalance);
    return Number.isFinite(amount) && amount >= 0
      ? amount.toLocaleString("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 2,
        })
      : "₹0.00";
  }, [form.openingBalance]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto w-full max-w-6xl space-y-5 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6 lg:px-8">
        {/* Page header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Link
              href="/admin/distributor/suppliers"
              aria-label="Back to suppliers"
              className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              <ArrowLeft size={18} />
            </Link>
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-700">
                <span>Billing</span>
                <span className="text-slate-300">/</span>
                <span>Suppliers</span>
                <span className="text-slate-300">/</span>
                <span>New</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Add New Supplier
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-600">
                Create a supplier record with GST, contact, address and opening
                balance details.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <div
              aria-live="polite"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-sm"
            >
              {draftStatus === "saving" ? (
                <Loader2 size={15} className="animate-spin text-blue-600" />
              ) : draftStatus === "saved" || draftStatus === "restored" ? (
                <CheckCircle2 size={15} className="text-emerald-600" />
              ) : (
                <Clock3 size={15} className="text-slate-400" />
              )}
              <span>
                {draftStatus === "saving"
                  ? "Saving draft…"
                  : draftStatus === "restored"
                    ? "Draft restored"
                    : draftStatus === "saved"
                      ? `Draft saved${formatSavedTime(lastSavedAt) ? ` · ${formatSavedTime(lastSavedAt)}` : ""}`
                      : "Auto-save ready"}
              </span>
            </div>
            <button
              type="button"
              onClick={handleDiscardDraft}
              disabled={draftStatus === "idle" && !hasSupplierDraftData(form)}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw size={14} />
              Discard Draft
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800 shadow-sm"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" />
            <p className="min-w-0 flex-1 leading-5">{error}</p>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="rounded-lg p-1 text-red-500 hover:bg-red-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {loadingProfiles ? (
          <div className="flex min-h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm font-medium text-slate-600 shadow-sm">
            <Loader2 size={19} className="mr-2 animate-spin text-blue-600" />
            Loading business profiles…
          </div>
        ) : profiles.length === 0 ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm sm:p-7">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 shrink-0 text-amber-700" size={21} />
              <div>
                <h2 className="font-bold text-amber-950">
                  Business profile required
                </h2>
                <p className="mt-1 text-sm leading-6 text-amber-900">
                  No active business profile was found. Create a business
                  profile in Billing Settings before adding a supplier.
                </p>
                <p className="mt-3 text-xs font-semibold text-amber-800">
                  Open your existing Billing Settings section to create a
                  business profile.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
            {/* Business and supplier identity */}
            <section className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm">
              <SectionHeading
                icon={<Building2 size={19} />}
                title="Business & Supplier Details"
                description="Choose the owning business profile and identify the supplier."
                step="01"
              />
              <div className="grid gap-4 p-4 sm:grid-cols-2 sm:gap-5 sm:p-6">
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="businessProfileId">
                    Business Profile <span className="text-red-600">*</span>
                  </label>
                  <BusinessProfileCombobox
                    profiles={profiles}
                    value={form.businessProfileId}
                    onChange={(value) =>
                      handleFieldChange("businessProfileId", value)
                    }
                    disabled={loadingProfiles || saving}
                  />
                  {selectedProfile?.state && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin size={13} />
                      Business location: {selectedProfile.state}
                      {selectedProfile.stateCode
                        ? ` · ${selectedProfile.stateCode}`
                        : ""}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <span className={labelClass}>
                    Supplier Type <span className="text-red-600">*</span>
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <SupplierTypeCard
                      selected={form.supplierType === "REGISTERED"}
                      title="GST Registered"
                      description="Supplier has a valid GSTIN"
                      icon={<ShieldCheck size={18} />}
                      onClick={() => handleSupplierTypeChange("REGISTERED")}
                    />
                    <SupplierTypeCard
                      selected={form.supplierType === "UNREGISTERED"}
                      title="Unregistered"
                      description="No GST registration details"
                      icon={<UserRound size={18} />}
                      onClick={() => handleSupplierTypeChange("UNREGISTERED")}
                    />
                  </div>
                </div>

                <Field label="Supplier Name" required>
                  <input
                    name="supplierName"
                    value={form.supplierName}
                    onChange={handleChange}
                    placeholder="Enter supplier / contact person name"
                    className={inputClass}
                    autoComplete="name"
                    maxLength={120}
                    required
                  />
                </Field>
                <Field label="Company / Firm Name">
                  <input
                    name="companyName"
                    value={form.companyName}
                    onChange={handleChange}
                    placeholder="Enter company or firm name"
                    className={inputClass}
                    autoComplete="organization"
                    maxLength={150}
                  />
                </Field>

                {form.supplierType === "REGISTERED" && (
                  <div className="sm:col-span-2">
                    <Field
                      label="GSTIN"
                      required
                      hint="15 characters · Letters and numbers · Automatically converted to uppercase"
                    >
                      <input
                        name="gstin"
                        value={form.gstin}
                        onChange={handleChange}
                        placeholder="Example: 23ABCDE1234F1Z5"
                        maxLength={15}
                        minLength={15}
                        autoCapitalize="characters"
                        spellCheck={false}
                        className={`${inputClass} font-mono tracking-wide uppercase`}
                        required
                      />
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          Enter the GSTIN exactly as shown on the supplier GST
                          certificate.
                        </span>
                        <span
                          className={`shrink-0 text-[11px] font-semibold ${form.gstin.length === 15 ? "text-emerald-700" : "text-slate-500"}`}
                        >
                          {form.gstin.length}/15
                        </span>
                      </div>
                    </Field>
                  </div>
                )}
              </div>
            </section>

            {/* Contact details */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <SectionHeading
                icon={<Contact size={19} />}
                title="Contact Information"
                description="Add the supplier's phone number and email for communication."
                step="02"
              />
              <div className="grid gap-4 p-4 sm:grid-cols-2 sm:gap-5 sm:p-6">
                <Field
                  label="Mobile Number"
                  hint="10-digit Indian mobile number"
                >
                  <div className="mt-1.5 flex min-h-11 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
                    <span className="inline-flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600">
                      +91
                    </span>
                    <input
                      name="phone"
                      type="tel"
                      inputMode="numeric"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="9876543210"
                      maxLength={10}
                      autoComplete="tel-national"
                      className="min-w-0 flex-1 bg-transparent px-3 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-400"
                    />
                  </div>
                </Field>
                <Field label="Email Address">
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="supplier@example.com"
                    autoComplete="email"
                    maxLength={160}
                    className={inputClass}
                  />
                </Field>
              </div>
            </section>

            {/* Address details */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <SectionHeading
                icon={<MapPin size={19} />}
                title="Address Details"
                description="Maintain billing and delivery addresses separately."
                step="03"
              />
              <div className="grid gap-4 p-4 sm:grid-cols-2 sm:gap-5 sm:p-6">
                <Field label="Billing Address">
                  <textarea
                    name="billingAddress"
                    value={form.billingAddress}
                    onChange={handleChange}
                    rows={3}
                    placeholder="House / shop number, street, area…"
                    className={`${inputClass} min-h-24 resize-y`}
                    autoComplete="street-address"
                    maxLength={500}
                  />
                </Field>
                <Field label="Shipping / Dispatch Address">
                  <textarea
                    name="shippingAddress"
                    value={form.shippingAddress}
                    onChange={handleChange}
                    rows={3}
                    placeholder="Delivery or dispatch address…"
                    className={`${inputClass} min-h-24 resize-y`}
                    maxLength={500}
                  />
                </Field>
                <Field label="City">
                  <input
                    name="city"
                    value={form.city}
                    onChange={handleChange}
                    placeholder="Enter city"
                    autoComplete="address-level2"
                    maxLength={80}
                    className={inputClass}
                  />
                </Field>
                <Field label="State">
                  <input
                    name="state"
                    value={form.state}
                    onChange={handleChange}
                    placeholder="Enter state"
                    autoComplete="address-level1"
                    maxLength={80}
                    className={inputClass}
                  />
                </Field>
                <Field label="State Code" hint="2 digits">
                  <input
                    name="stateCode"
                    value={form.stateCode}
                    onChange={handleChange}
                    placeholder="23"
                    inputMode="numeric"
                    maxLength={2}
                    className={inputClass}
                  />
                </Field>
                <Field label="Pincode" hint="6 digits">
                  <input
                    name="pincode"
                    value={form.pincode}
                    onChange={handleChange}
                    placeholder="475110"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    className={inputClass}
                  />
                </Field>
              </div>
            </section>

            {/* Opening balance */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <SectionHeading
                icon={<Wallet size={19} />}
                title="Opening Balance & Notes"
                description="Set the supplier ledger's starting balance, when applicable."
                step="04"
              />
              <div className="grid gap-4 p-4 sm:grid-cols-2 sm:gap-5 sm:p-6">
                <Field
                  label="Opening Balance (₹)"
                  hint="Enter 0 when there is no opening balance."
                >
                  <div className="mt-1.5 flex min-h-11 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
                    <span className="inline-flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-600">
                      ₹
                    </span>
                    <input
                      type="number"
                      name="openingBalance"
                      value={form.openingBalance}
                      onChange={handleChange}
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      className="min-w-0 flex-1 bg-transparent px-3 text-sm font-semibold tabular-nums text-slate-900 outline-none placeholder:text-slate-400"
                    />
                  </div>
                </Field>
                <Field label="Balance Type">
                  <select
                    name="balanceType"
                    value={form.balanceType}
                    onChange={handleChange}
                    className={inputClass}
                  >
                    <option value="PAYABLE">
                      Payable — We owe the supplier
                    </option>
                    <option value="ADVANCE">Advance — Supplier owes us</option>
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <div className="flex flex-col gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                        Opening ledger preview
                      </p>
                      <p className="mt-1 text-sm text-slate-700">
                        {form.balanceType === "PAYABLE"
                          ? "Amount payable to supplier"
                          : "Advance amount receivable from supplier"}
                      </p>
                    </div>
                    <p className="text-xl font-bold tabular-nums text-blue-900">
                      {balancePreview}
                    </p>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <Field
                    label="Internal Notes"
                    hint="Optional notes for your team; not intended as a supplier message."
                  >
                    <textarea
                      name="notes"
                      value={form.notes}
                      onChange={handleChange}
                      rows={3}
                      placeholder="Add payment terms, supplier preferences or other internal notes…"
                      className={`${inputClass} min-h-24 resize-y`}
                      maxLength={1000}
                    />
                    <p className="mt-1 text-right text-[11px] text-slate-400">
                      {form.notes.length}/1000
                    </p>
                  </Field>
                </div>
              </div>
            </section>

            {/* Footer actions */}
            <div className="sticky bottom-0 z-20 -mx-3 border-t border-slate-200 bg-white/95 px-3 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:shadow-none sm:backdrop-blur-none">
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
                <Link
                  href="/admin/distributor/suppliers"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-100"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    loadingProfiles ||
                    profiles.length === 0 ||
                    !form.businessProfileId
                  }
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <Save size={17} />
                  )}
                  {saving ? "Saving Supplier…" : "Save Supplier"}
                </button>
              </div>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 sm:justify-end">
                <Check size={12} className="text-emerald-600" /> Your form is
                automatically saved in this browser while you work.
              </p>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function BusinessProfileCombobox({
  profiles,
  value,
  onChange,
  disabled,
}: {
  profiles: BusinessProfile[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = profiles.find((profile) => profile._id === value) || null;
  const filteredProfiles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return profiles;
    return profiles.filter((profile) =>
      [
        profile.businessName,
        profile.tradeName,
        profile.legalName,
        profile.name,
        profile.state,
        profile.stateCode,
      ]
        .filter(Boolean)
        .some((part) => String(part).toLowerCase().includes(normalized))
    );
  }, [profiles, query]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const chooseProfile = (profile: BusinessProfile) => {
    onChange(profile._id);
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        Math.min(current + 1, filteredProfiles.length - 1)
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(0, current - 1));
    } else if (event.key === "Enter" && open && filteredProfiles[activeIndex]) {
      event.preventDefault();
      chooseProfile(filteredProfiles[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  };

  return (
    <div ref={wrapperRef} className="relative mt-1.5">
      <div
        className={`flex min-h-12 items-center rounded-xl border bg-white shadow-sm transition ${open ? "border-blue-500 ring-4 ring-blue-100" : "border-slate-300 hover:border-slate-400"}`}
      >
        <Search size={17} className="ml-3.5 shrink-0 text-slate-400" />
        <input
          ref={inputRef}
          id="businessProfileId"
          role="combobox"
          aria-expanded={open}
          aria-controls="business-profile-options"
          aria-autocomplete="list"
          aria-label="Search business profiles"
          value={open ? query : selected ? getProfileName(selected) : ""}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
              setQuery("");
              setActiveIndex(0);
            }
          }}
          onClick={() => {
            if (!disabled) {
              setOpen(true);
              setQuery("");
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search business name, legal name or state…"
          disabled={disabled}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
        {value && !disabled && (
          <button
            type="button"
            aria-label="Clear selected business profile"
            onClick={() => {
              onChange("");
              setQuery("");
              setOpen(true);
              inputRef.current?.focus();
            }}
            className="mr-1 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={15} />
          </button>
        )}
        <ChevronDown
          size={17}
          className={`mr-3 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`}
        />
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_16px_45px_rgba(15,23,42,0.16)]">
          <div
            className="max-h-64 overflow-y-auto p-1.5"
            id="business-profile-options"
            role="listbox"
          >
            {filteredProfiles.length === 0 ? (
              <div className="px-3 py-7 text-center">
                <Search size={20} className="mx-auto text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  No business profile found
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try another name or state.
                </p>
              </div>
            ) : (
              filteredProfiles.map((profile, index) => {
                const isSelected = profile._id === value;
                return (
                  <button
                    key={profile._id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => chooseProfile(profile)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition ${index === activeIndex ? "bg-blue-50" : "hover:bg-slate-50"}`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isSelected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}
                    >
                      <Building2 size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">
                        {getProfileName(profile)}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {[
                          profile.legalName &&
                          profile.legalName !== getProfileName(profile)
                            ? profile.legalName
                            : "",
                          profile.state,
                          profile.stateCode,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Business profile"}
                      </span>
                    </span>
                    {isSelected && (
                      <Check size={17} className="shrink-0 text-blue-700" />
                    )}
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            {filteredProfiles.length} of {profiles.length} business profile
            {profiles.length === 1 ? "" : "s"}
            <span className="float-right">↑ ↓ Navigate · Enter Select</span>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionHeading({
  icon,
  title,
  description,
  step,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  step: string;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-slate-950">{title}</h2>
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-500">
            {step}
          </span>
        </div>
        <p className="mt-0.5 text-xs leading-5 text-slate-500 sm:text-sm">
          {description}
        </p>
      </div>
    </div>
  );
}

function SupplierTypeCard({
  selected,
  title,
  description,
  icon,
  onClick,
}: {
  selected: boolean;
  title: string;
  description: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex min-h-[76px] items-center gap-3 rounded-xl border p-3 text-left transition focus:outline-none focus:ring-4 focus:ring-blue-100 sm:p-4 ${selected ? "border-blue-500 bg-blue-50 ring-1 ring-blue-200" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"}`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"}`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-slate-900">{title}</span>
        <span className="mt-0.5 block text-[11px] leading-4 text-slate-600 sm:text-xs">
          {description}
        </span>
      </span>
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white"}`}
      >
        {selected && <Check size={12} />}
      </span>
    </button>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label className={labelClass}>
        {label} {required && <span className="text-red-600">*</span>}
      </label>
      {children}
      {hint && (
        <p className="mt-1.5 text-[11px] leading-4 text-slate-500">{hint}</p>
      )}
    </div>
  );
}
