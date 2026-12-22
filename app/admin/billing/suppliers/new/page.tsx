"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Building2, Loader2 } from "lucide-react";

interface BusinessProfile {
  _id: string;
  businessName?: string;
  legalName?: string;
  tradeName?: string;
  name?: string;
}

export default function NewSupplierPage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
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
  });

  useEffect(() => {
    const fetchProfiles = async () => {
      try {
        const response = await fetch("/api/admin/billing/business-profile", {
          credentials: "include",
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load business profiles");
        }

        const profileData = Array.isArray(result.data)
          ? result.data
          : result.data?.profiles || [];

        setProfiles(profileData);

        if (profileData.length > 0) {
          setForm((prev) => ({
            ...prev,
            businessProfileId: profileData[0]._id,
          }));
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load business profiles"
        );
      } finally {
        setLoadingProfiles(false);
      }
    };

    fetchProfiles();
  }, []);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!form.businessProfileId) {
      setError("Please select a business profile.");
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
      setError("Phone number must contain 10 digits.");
      return;
    }

    if (form.pincode.trim() && !/^[0-9]{6}$/.test(form.pincode.trim())) {
      setError("Pincode must contain 6 digits.");
      return;
    }

    const openingBalance = Number(form.openingBalance);

    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      setError("Please enter a valid opening balance.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        ...form,
        supplierName: form.supplierName.trim(),
        companyName: form.companyName.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        openingBalance,
      };

      const response = await fetch("/api/admin/billing/suppliers", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Supplier creation failed.");
      }

      router.push("/admin/distributor/suppliers");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "text-sm font-medium text-gray-700";

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div>
        <Link
          href="/admin/distributor/suppliers"
          className="mb-4 inline-flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600"
        >
          <ArrowLeft size={16} />
          Back to Suppliers
        </Link>

        <h1 className="text-2xl font-bold text-gray-900">Add New Supplier</h1>

        <p className="mt-1 text-sm text-gray-500">
          Enter supplier information and save it to your business records.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Business Details */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-3 border-b border-gray-100 pb-4">
            <Building2 className="text-blue-600" size={21} />
            <div>
              <h2 className="font-semibold text-gray-900">Business Details</h2>
              <p className="text-xs text-gray-500">
                Select the business under which this supplier belongs.
              </p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Business Profile *</label>

              <select
                name="businessProfileId"
                value={form.businessProfileId}
                onChange={handleChange}
                className={inputClass}
                required
                disabled={loadingProfiles}
              >
                <option value="">
                  {loadingProfiles
                    ? "Loading profiles..."
                    : "Select Business Profile"}
                </option>

                {profiles.map((profile) => (
                  <option key={profile._id} value={profile._id}>
                    {profile.businessName ||
                      profile.tradeName ||
                      profile.legalName ||
                      profile.name ||
                      profile._id}
                  </option>
                ))}
              </select>

              {!loadingProfiles && profiles.length === 0 && (
                <p className="mt-2 text-xs text-red-600">
                  No business profile found. Please create one in Billing
                  Settings first.
                </p>
              )}
            </div>

            <div>
              <label className={labelClass}>Supplier Type *</label>

              <select
                name="supplierType"
                value={form.supplierType}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="REGISTERED">GST Registered</option>
                <option value="UNREGISTERED">Unregistered</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Supplier Name *</label>
              <input
                name="supplierName"
                value={form.supplierName}
                onChange={handleChange}
                placeholder="Enter supplier name"
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Company Name</label>
              <input
                name="companyName"
                value={form.companyName}
                onChange={handleChange}
                placeholder="Enter company name"
                className={inputClass}
              />
            </div>

            {form.supplierType === "REGISTERED" && (
              <div>
                <label className={labelClass}>GSTIN *</label>
                <input
                  name="gstin"
                  value={form.gstin}
                  onChange={handleChange}
                  placeholder="15-character GSTIN"
                  maxLength={15}
                  className={inputClass}
                  required
                />
              </div>
            )}
          </div>
        </section>

        {/* Contact Details */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-5 border-b border-gray-100 pb-4 font-semibold text-gray-900">
            Contact Details
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Phone Number</label>
              <input
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="10-digit mobile number"
                maxLength={10}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Email Address</label>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="supplier@example.com"
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Address */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-5 border-b border-gray-100 pb-4 font-semibold text-gray-900">
            Address Details
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Billing Address</label>
              <textarea
                name="billingAddress"
                value={form.billingAddress}
                onChange={handleChange}
                rows={3}
                placeholder="Enter billing address"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Shipping Address</label>
              <textarea
                name="shippingAddress"
                value={form.shippingAddress}
                onChange={handleChange}
                rows={3}
                placeholder="Enter shipping address"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>City</label>
              <input
                name="city"
                value={form.city}
                onChange={handleChange}
                placeholder="Enter city"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>State</label>
              <input
                name="state"
                value={form.state}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>State Code</label>
              <input
                name="stateCode"
                value={form.stateCode}
                onChange={handleChange}
                placeholder="Example: 23"
                maxLength={2}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Pincode</label>
              <input
                name="pincode"
                value={form.pincode}
                onChange={handleChange}
                placeholder="6-digit pincode"
                maxLength={6}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Opening Balance */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h2 className="mb-5 border-b border-gray-100 pb-4 font-semibold text-gray-900">
            Opening Balance
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Opening Balance (₹)</label>
              <input
                type="number"
                name="openingBalance"
                value={form.openingBalance}
                onChange={handleChange}
                min="0"
                step="0.01"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Balance Type</label>
              <select
                name="balanceType"
                value={form.balanceType}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="PAYABLE">
                  Payable (Amount we owe supplier)
                </option>
                <option value="ADVANCE">Advance (Supplier owes us)</option>
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label className={labelClass}>Notes</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              rows={3}
              placeholder="Additional information..."
              className={inputClass}
            />
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            href="/admin/distributor/suppliers"
            className="rounded-lg border border-gray-300 px-5 py-2.5 text-center text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving || loadingProfiles || profiles.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 size={17} className="animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save size={17} />
                Save Supplier
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
