"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  UserRound,
  MapPin,
  Wallet,
  Save,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Copy,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  registrationType: string;
  isDefault?: boolean;
  isActive: boolean;
};

type Address = {
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  state: string;
  stateCode: string;
  pincode: string;
  country: string;
};

const initialAddress: Address = {
  addressLine1: "",
  addressLine2: "",
  city: "",
  district: "",
  state: "Madhya Pradesh",
  stateCode: "23",
  pincode: "",
  country: "India",
};

const initialForm = {
  customerName: "",
  businessName: "",
  customerType: "UNREGISTERED" as "REGISTERED" | "UNREGISTERED",
  gstin: "",
  phone: "",
  alternatePhone: "",
  email: "",
  billingAddress: { ...initialAddress },
  shippingAddress: { ...initialAddress },
  sameAsBilling: true,
  openingBalance: "0",
  balanceType: "RECEIVABLE" as "RECEIVABLE" | "PAYABLE",
  creditLimit: "0",
  notes: "",
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100";

const labelClass = "mb-1.5 block text-sm font-medium text-slate-700";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value || 0);

export default function CreateDistributorCustomerPage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [profileId, setProfileId] = useState("");
  const [form, setForm] = useState(initialForm);

  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Load active business profiles
  useEffect(() => {
    const controller = new AbortController();

    const loadProfiles = async () => {
      try {
        setLoadingProfiles(true);
        setProfileError("");

        const response = await fetch("/api/admin/billing/business-profile", {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Failed to load business profiles."
          );
        }

        const list: BusinessProfile[] = Array.isArray(result.data)
          ? result.data.filter((p: BusinessProfile) => p.isActive)
          : [];

        setProfiles(list);

        const defaultProfile = list.find((p) => p.isDefault) || list[0];

        if (defaultProfile) {
          setProfileId(defaultProfile._id);
        } else {
          setProfileError("No active business profile available.");
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setProfileError(
          err instanceof Error
            ? err.message
            : "Unable to load business profiles."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingProfiles(false);
        }
      }
    };

    loadProfiles();

    return () => controller.abort();
  }, []);

  const updateField = <K extends keyof typeof form>(
    field: K,
    value: (typeof form)[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateAddress = (
    type: "billingAddress" | "shippingAddress",
    field: keyof Address,
    value: string
  ) => {
    setForm((prev) => {
      const updatedAddress = {
        ...prev[type],
        [field]: value,
      };

      if (type === "billingAddress" && prev.sameAsBilling) {
        return {
          ...prev,
          billingAddress: updatedAddress,
          shippingAddress: { ...updatedAddress },
        };
      }

      return {
        ...prev,
        [type]: updatedAddress,
      };
    });
  };

  const handleSameAsBilling = (checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      sameAsBilling: checked,
      shippingAddress: checked
        ? { ...prev.billingAddress }
        : { ...prev.shippingAddress },
    }));
  };

  const handleCustomerType = (value: "REGISTERED" | "UNREGISTERED") => {
    setForm((prev) => ({
      ...prev,
      customerType: value,
      gstin: value === "UNREGISTERED" ? "" : prev.gstin,
    }));
  };

  const validateForm = () => {
    if (!profileId) return "Please select a business profile.";

    if (!form.customerName.trim()) {
      return "Customer name is required.";
    }

    const normalizedPhone = form.phone.replace(/[\s()+-]/g, "");

    if (!/^\d{7,15}$/.test(normalizedPhone)) {
      return "Please enter a valid phone number (7–15 digits).";
    }

    if (form.alternatePhone.trim()) {
      const alternatePhone = form.alternatePhone.replace(/[\s()+-]/g, "");

      if (!/^\d{7,15}$/.test(alternatePhone)) {
        return "Please enter a valid alternate phone number.";
      }
    }

    if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ) {
      return "Please enter a valid email address.";
    }

    if (form.customerType === "REGISTERED") {
      const gstin = form.gstin.trim().toUpperCase();

      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
        return "Please enter a valid GSTIN.";
      }
    }

    if (
      form.billingAddress.pincode.trim() &&
      !/^\d{6}$/.test(form.billingAddress.pincode.trim())
    ) {
      return "Billing pincode must contain 6 digits.";
    }

    if (
      !form.sameAsBilling &&
      form.shippingAddress.pincode.trim() &&
      !/^\d{6}$/.test(form.shippingAddress.pincode.trim())
    ) {
      return "Shipping pincode must contain 6 digits.";
    }

    const openingBalance = Number(form.openingBalance);
    const creditLimit = Number(form.creditLimit);

    if (
      !Number.isFinite(openingBalance) ||
      openingBalance < 0 ||
      !Number.isFinite(creditLimit) ||
      creditLimit < 0
    ) {
      return "Opening balance and credit limit must be valid non-negative amounts.";
    }

    if (
      !/^\d+(\.\d{1,2})?$/.test(form.openingBalance.trim()) ||
      !/^\d+(\.\d{1,2})?$/.test(form.creditLimit.trim())
    ) {
      return "Please enter amounts with a maximum of 2 decimal places.";
    }

    return "";
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSubmitting(true);

      const payload = {
        ...form,
        businessProfileId: profileId,
        customerName: form.customerName.trim(),
        businessName: form.businessName.trim(),
        customerType: form.customerType,
        gstin:
          form.customerType === "REGISTERED"
            ? form.gstin.trim().toUpperCase()
            : "",
        phone: form.phone.trim(),
        alternatePhone: form.alternatePhone.trim(),
        email: form.email.trim().toLowerCase(),
        openingBalance: Number(form.openingBalance),
        creditLimit: Number(form.creditLimit),
        notes: form.notes.trim(),
        billingAddress: form.billingAddress,
        shippingAddress: form.sameAsBilling
          ? form.billingAddress
          : form.shippingAddress,
      };

      const response = await fetch("/api/admin/distributor/customers", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to create customer.");
      }

      setSuccess("Customer created successfully.");

      const createdId = result.data?.customer?._id;

      if (createdId) {
        router.push(`/admin/distributor/customers/${createdId}`);
      } else {
        router.push("/admin/distributor/customers");
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedProfile = profiles.find((profile) => profile._id === profileId);

  const renderAddressFields = (
    type: "billingAddress" | "shippingAddress",
    disabled = false
  ) => {
    const address = form[type];

    const fields: {
      key: keyof Address;
      label: string;
      placeholder: string;
      required?: boolean;
    }[] = [
      {
        key: "addressLine1",
        label: "Address Line 1",
        placeholder: "House number, street, landmark",
      },
      {
        key: "addressLine2",
        label: "Address Line 2",
        placeholder: "Area, locality",
      },
      {
        key: "city",
        label: "City",
        placeholder: "Enter city",
      },
      {
        key: "district",
        label: "District",
        placeholder: "Enter district",
      },
      {
        key: "state",
        label: "State",
        placeholder: "Enter state",
      },
      {
        key: "stateCode",
        label: "State Code",
        placeholder: "23",
      },
      {
        key: "pincode",
        label: "Pincode",
        placeholder: "6-digit pincode",
      },
      {
        key: "country",
        label: "Country",
        placeholder: "India",
      },
    ];

    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <div
            key={field.key}
            className={
              field.key === "addressLine1" || field.key === "addressLine2"
                ? "sm:col-span-2"
                : ""
            }
          >
            <label className={labelClass}>{field.label}</label>
            <input
              className={inputClass}
              value={address[field.key]}
              disabled={disabled}
              placeholder={field.placeholder}
              onChange={(e) => updateAddress(type, field.key, e.target.value)}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link
            href="/admin/distributor/customers"
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <ArrowLeft size={17} />
            Back to Customers
          </Link>

          <div className="sm:ml-2">
            <h1 className="text-2xl font-bold text-slate-900">
              Create Customer
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Add a new distributor customer to your business profile.
            </p>
          </div>
        </div>

        {/* Business Profile */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Building2 size={21} />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">Business Profile</h2>
              <p className="text-xs text-slate-500">
                Customer will be created under this profile.
              </p>
            </div>
          </div>

          <label className={labelClass}>Select Business Profile</label>

          <select
            className={inputClass}
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            disabled={loadingProfiles || profiles.length === 0}
          >
            <option value="">Select profile</option>
            {profiles.map((profile) => (
              <option key={profile._id} value={profile._id}>
                {profile.tradeName || profile.legalName}
              </option>
            ))}
          </select>

          {selectedProfile && (
            <p className="mt-2 text-xs text-slate-500">
              Registration: {selectedProfile.registrationType}
            </p>
          )}

          {profileError && (
            <p className="mt-2 text-sm text-red-600">{profileError}</p>
          )}
        </section>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer Information */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                <UserRound size={21} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">
                  Customer Information
                </h2>
                <p className="text-xs text-slate-500">
                  Basic identity and contact information.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <input
                  className={inputClass}
                  required
                  value={form.customerName}
                  onChange={(e) => updateField("customerName", e.target.value)}
                  placeholder="Enter customer name"
                />
              </div>

              <div>
                <label className={labelClass}>Business / Shop Name</label>
                <input
                  className={inputClass}
                  value={form.businessName}
                  onChange={(e) => updateField("businessName", e.target.value)}
                  placeholder="Enter business name"
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Customer Type <span className="text-red-500">*</span>
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleCustomerType("REGISTERED")}
                    className={`rounded-xl border p-4 text-left transition ${
                      form.customerType === "REGISTERED"
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <p className="font-semibold text-slate-900">
                      GST Registered
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Customer has a valid GSTIN.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCustomerType("UNREGISTERED")}
                    className={`rounded-xl border p-4 text-left transition ${
                      form.customerType === "UNREGISTERED"
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <p className="font-semibold text-slate-900">Unregistered</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Customer does not have GST registration.
                    </p>
                  </button>
                </div>
              </div>

              {form.customerType === "REGISTERED" && (
                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    GSTIN <span className="text-red-500">*</span>
                  </label>
                  <input
                    className={inputClass}
                    required
                    maxLength={15}
                    value={form.gstin}
                    onChange={(e) =>
                      updateField("gstin", e.target.value.toUpperCase())
                    }
                    placeholder="Enter 15-character GSTIN"
                  />
                </div>
              )}

              <div>
                <label className={labelClass}>
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  className={inputClass}
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="Enter phone number"
                />
              </div>

              <div>
                <label className={labelClass}>Alternate Phone</label>
                <input
                  className={inputClass}
                  type="tel"
                  value={form.alternatePhone}
                  onChange={(e) =>
                    updateField("alternatePhone", e.target.value)
                  }
                  placeholder="Optional alternate number"
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Email Address</label>
                <input
                  className={inputClass}
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="customer@example.com"
                />
              </div>
            </div>
          </section>

          {/* Billing Address */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                <MapPin size={21} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">
                  Billing Address
                </h2>
                <p className="text-xs text-slate-500">
                  Customer&apos;s billing address.{" "}
                </p>
              </div>
            </div>

            {renderAddressFields("billingAddress")}
          </section>

          {/* Shipping Address */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                <MapPin size={21} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">
                  Shipping Address
                </h2>
                <p className="text-xs text-slate-500">
                  Delivery address for this customer.
                </p>
              </div>
            </div>

            <label className="mb-5 flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <input
                type="checkbox"
                checked={form.sameAsBilling}
                onChange={(e) => handleSameAsBilling(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              <span className="text-sm font-medium text-slate-700">
                Same as billing address
              </span>
              <Copy size={16} className="ml-auto text-slate-400" />
            </label>

            {renderAddressFields("shippingAddress", form.sameAsBilling)}
          </section>

          {/* Financial Details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                <Wallet size={21} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">
                  Financial Details
                </h2>
                <p className="text-xs text-slate-500">
                  Opening balance and credit limit.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  onChange={(e) =>
                    updateField(
                      "balanceType",
                      e.target.value as "RECEIVABLE" | "PAYABLE"
                    )
                  }
                >
                  <option value="RECEIVABLE">
                    Receivable - Customer owes us
                  </option>
                  <option value="PAYABLE">Payable - We owe customer</option>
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

              <div>
                <label className={labelClass}>Opening Balance Preview</label>
                <div className="flex min-h-[46px] items-center rounded-xl bg-slate-50 px-4 text-sm font-semibold text-slate-700">
                  {formatCurrency(Number(form.openingBalance) || 0)}
                  <span className="ml-2 text-xs font-normal text-slate-500">
                    {form.balanceType}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
              Opening balance ledger entry will be created automatically when
              the customer is saved. Please verify the amount and balance type
              before submission.
            </div>
          </section>

          {/* Notes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <label className={labelClass}>Additional Notes</label>
            <textarea
              className={inputClass}
              rows={4}
              maxLength={1000}
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              placeholder="Enter any additional customer information..."
            />
            <p className="mt-1 text-right text-xs text-slate-400">
              {form.notes.length}/1000
            </p>
          </section>

          {/* Feedback */}
          {error && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle size={19} className="mt-0.5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
              <CheckCircle2 size={19} />
              {success}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col-reverse gap-3 pb-8 sm:flex-row sm:justify-end">
            <Link
              href="/admin/distributor/customers"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={submitting || loadingProfiles || !profileId}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <RefreshCw size={18} className="animate-spin" />
                  Creating Customer...
                </>
              ) : (
                <>
                  <Save size={18} />
                  Save Customer
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
