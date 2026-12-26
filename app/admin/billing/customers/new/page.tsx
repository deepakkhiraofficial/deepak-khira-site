"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  Loader2,
  UserRound,
  MapPin,
  Wallet,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  gstin: string;
  isDefault?: boolean;
};

const emptyAddress = {
  addressLine1: "",
  addressLine2: "",
  city: "",
  district: "",
  state: "",
  stateCode: "",
  pincode: "",
  country: "India",
};

const initialForm = {
  businessProfileId: "",
  customerType: "UNREGISTERED",
  customerName: "",
  businessName: "",
  gstin: "",
  phone: "",
  alternatePhone: "",
  email: "",
  billingAddress: { ...emptyAddress },
  shippingAddress: { ...emptyAddress },
  sameAsBilling: true,
  openingBalance: "0",
  balanceType: "RECEIVABLE",
  creditLimit: "0",
  notes: "",
};

export default function NewBillingCustomerPage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [form, setForm] = useState(initialForm);
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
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

        const list = Array.isArray(result.data)
          ? result.data
          : result.data?.profiles || [];

        setProfiles(list);

        const defaultProfile =
          list.find((profile: BusinessProfile) => profile.isDefault) || list[0];

        if (defaultProfile) {
          setForm((prev) => ({
            ...prev,
            businessProfileId: defaultProfile._id,
          }));
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load business profiles."
        );
      } finally {
        setLoadingProfiles(false);
      }
    };

    fetchProfiles();
  }, []);

  const updateField = (
    field: keyof typeof initialForm,
    value: string | boolean
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateAddress = (
    type: "billingAddress" | "shippingAddress",
    field: keyof typeof emptyAddress,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        [field]: value,
      },
    }));
  };

  const handleSameAddress = (checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      sameAsBilling: checked,
      shippingAddress: checked
        ? { ...prev.billingAddress }
        : { ...emptyAddress },
    }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.businessProfileId) {
      setError("Please select a business profile.");
      return;
    }

    if (!form.customerName.trim()) {
      setError("Customer name is required.");
      return;
    }

    if (!/^[0-9]{10}$/.test(form.phone)) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }

    if (
      form.customerType === "REGISTERED" &&
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(
        form.gstin.trim().toUpperCase()
      )
    ) {
      setError("Enter a valid 15-character GSTIN.");
      return;
    }

    if (
      !Number.isFinite(Number(form.openingBalance)) ||
      Number(form.openingBalance) < 0 ||
      !Number.isFinite(Number(form.creditLimit)) ||
      Number(form.creditLimit) < 0
    ) {
      setError("Opening balance and credit limit must be non-negative.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/billing/customers", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          gstin: form.gstin.trim().toUpperCase(),
          openingBalance: Number(form.openingBalance),
          creditLimit: Number(form.creditLimit),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save customer.");
      }

      setSuccess("Customer created successfully!");

      setTimeout(() => {
        router.push("/admin/distributor/billing-customers");
        router.refresh();
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save customer.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "mt-1 min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm";

  const labelClass = "text-sm font-medium text-slate-700";

  const renderAddress = (
    title: string,
    type: "billingAddress" | "shippingAddress"
  ) => (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900 sm:mb-5">
        <MapPin size={19} />
        {title}
      </h2>

      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 sm:col-span-2">
          <label className={labelClass}>Address Line 1</label>
          <input
            className={inputClass}
            value={form[type].addressLine1}
            onChange={(e) =>
              updateAddress(type, "addressLine1", e.target.value)
            }
            placeholder="House / Shop / Street"
          />
        </div>

        <div className="min-w-0 sm:col-span-2">
          <label className={labelClass}>Address Line 2</label>
          <input
            className={inputClass}
            value={form[type].addressLine2}
            onChange={(e) =>
              updateAddress(type, "addressLine2", e.target.value)
            }
            placeholder="Landmark / Area"
          />
        </div>

        <div>
          <label className={labelClass}>City</label>
          <input
            className={inputClass}
            value={form[type].city}
            onChange={(e) => updateAddress(type, "city", e.target.value)}
          />
        </div>

        <div>
          <label className={labelClass}>District</label>
          <input
            className={inputClass}
            value={form[type].district}
            onChange={(e) => updateAddress(type, "district", e.target.value)}
          />
        </div>

        <div>
          <label className={labelClass}>State</label>
          <input
            className={inputClass}
            value={form[type].state}
            onChange={(e) => updateAddress(type, "state", e.target.value)}
          />
        </div>

        <div>
          <label className={labelClass}>State Code</label>
          <input
            className={inputClass}
            value={form[type].stateCode}
            onChange={(e) =>
              updateAddress(
                type,
                "stateCode",
                e.target.value.replace(/\D/g, "").slice(0, 2)
              )
            }
            inputMode="numeric"
            placeholder="e.g. 23"
          />
        </div>

        <div>
          <label className={labelClass}>PIN Code</label>
          <input
            className={inputClass}
            value={form[type].pincode}
            onChange={(e) =>
              updateAddress(
                type,
                "pincode",
                e.target.value.replace(/\D/g, "").slice(0, 6)
              )
            }
            inputMode="numeric"
            maxLength={6}
          />
        </div>

        <div>
          <label className={labelClass}>Country</label>
          <input
            className={inputClass}
            value={form[type].country}
            onChange={(e) => updateAddress(type, "country", e.target.value)}
          />
        </div>
      </div>
    </section>
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6 lg:px-6">
      <div className="flex min-w-0 items-start gap-3 sm:items-center">
        <Link
          href="/admin/distributor/billing-customers"
          aria-label="Back to customers"
          className="mt-0.5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 p-2 transition hover:bg-slate-50 sm:mt-0"
        >
          <ArrowLeft size={19} />
        </Link>

        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight text-slate-900 sm:text-2xl">
            Add New Customer
          </h1>
          <p className="text-sm text-slate-500">
            GST Billing / Customer Management
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="break-words rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="break-words rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
        >
          {success}
        </div>
      )}

      {loadingProfiles ? (
        <div className="flex min-w-0 items-center justify-center gap-2 rounded-xl border bg-white p-6 text-center text-sm text-slate-500 sm:p-8">
          <Loader2 size={18} className="animate-spin" />
          Loading business profiles...
        </div>
      ) : profiles.length === 0 ? (
        <div className="rounded-xl border bg-white p-5 text-center sm:p-6">
          <p className="font-semibold text-slate-800">
            No Business Profile found.
          </p>
          <Link
            href="/admin/gst/business-profiles"
            className="mt-3 inline-block text-sm text-blue-600 hover:underline"
          >
            Create Business Profile
          </Link>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="min-w-0 space-y-4 sm:space-y-6"
        >
          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900 sm:mb-5">
              <UserRound size={19} />
              Customer Information
            </h2>

            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 sm:col-span-2">
                <label className={labelClass}>Business Profile *</label>
                <select
                  className={inputClass}
                  value={form.businessProfileId}
                  onChange={(e) =>
                    updateField("businessProfileId", e.target.value)
                  }
                  required
                >
                  <option value="">Select Business Profile</option>
                  {profiles.map((profile) => (
                    <option key={profile._id} value={profile._id}>
                      {profile.tradeName || profile.legalName} — {profile.gstin}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Customer Type *</label>
                <select
                  className={inputClass}
                  value={form.customerType}
                  onChange={(e) => {
                    setForm((prev) => ({
                      ...prev,
                      customerType: e.target.value,
                      gstin:
                        e.target.value === "UNREGISTERED" ? "" : prev.gstin,
                    }));
                  }}
                >
                  <option value="UNREGISTERED">Unregistered</option>
                  <option value="REGISTERED">GST Registered</option>
                </select>
              </div>

              <div>
                <label className={labelClass}>Customer Name *</label>
                <input
                  className={inputClass}
                  value={form.customerName}
                  onChange={(e) => updateField("customerName", e.target.value)}
                  placeholder="Enter customer name"
                  required
                />
              </div>

              <div>
                <label className={labelClass}>Business / Company Name</label>
                <input
                  className={inputClass}
                  value={form.businessName}
                  onChange={(e) => updateField("businessName", e.target.value)}
                  placeholder="Company name"
                />
              </div>

              {form.customerType === "REGISTERED" && (
                <div>
                  <label className={labelClass}>GSTIN *</label>
                  <input
                    className={inputClass}
                    value={form.gstin}
                    onChange={(e) =>
                      updateField(
                        "gstin",
                        e.target.value.toUpperCase().slice(0, 15)
                      )
                    }
                    placeholder="15-character GSTIN"
                    maxLength={15}
                    required
                  />
                </div>
              )}

              <div>
                <label className={labelClass}>Mobile Number *</label>
                <input
                  className={inputClass}
                  value={form.phone}
                  onChange={(e) =>
                    updateField(
                      "phone",
                      e.target.value.replace(/\D/g, "").slice(0, 10)
                    )
                  }
                  placeholder="10-digit mobile"
                  inputMode="numeric"
                  maxLength={10}
                  required
                />
              </div>

              <div>
                <label className={labelClass}>Alternate Mobile</label>
                <input
                  className={inputClass}
                  value={form.alternatePhone}
                  onChange={(e) =>
                    updateField(
                      "alternatePhone",
                      e.target.value.replace(/\D/g, "").slice(0, 10)
                    )
                  }
                  maxLength={10}
                />
              </div>

              <div>
                <label className={labelClass}>Email Address</label>
                <input
                  className={inputClass}
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="customer@email.com"
                />
              </div>
            </div>
          </section>

          {renderAddress("Billing Address", "billingAddress")}

          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.sameAsBilling}
                onChange={(e) => handleSameAddress(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Shipping address same as billing address
            </label>
          </section>

          {!form.sameAsBilling &&
            renderAddress("Shipping Address", "shippingAddress")}

          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900 sm:mb-5">
              <Wallet size={19} />
              Account & Credit Details
            </h2>

            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Opening Balance (₹)</label>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.openingBalance}
                  onChange={(e) =>
                    updateField("openingBalance", e.target.value)
                  }
                />
              </div>

              <div>
                <label className={labelClass}>Balance Type</label>
                <select
                  className={inputClass}
                  value={form.balanceType}
                  onChange={(e) => updateField("balanceType", e.target.value)}
                >
                  <option value="RECEIVABLE">
                    Receivable (Customer owes us)
                  </option>
                  <option value="PAYABLE">Payable (We owe customer)</option>
                </select>
              </div>

              <div>
                <label className={labelClass}>Credit Limit (₹)</label>
                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.creditLimit}
                  onChange={(e) => updateField("creditLimit", e.target.value)}
                />
              </div>

              <div className="min-w-0 sm:col-span-2">
                <label className={labelClass}>Notes</label>
                <textarea
                  className={inputClass}
                  rows={3}
                  value={form.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                  placeholder="Additional customer notes..."
                />
              </div>
            </div>
          </section>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end sm:border-0 sm:pt-0">
            <Link
              href="/admin/distributor/billing-customers"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium transition hover:bg-slate-50 sm:w-auto"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {saving ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Save size={17} />
              )}
              {saving ? "Saving..." : "Save Customer"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
