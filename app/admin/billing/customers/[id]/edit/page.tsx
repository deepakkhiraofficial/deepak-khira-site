"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, RefreshCw } from "lucide-react";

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

const emptyAddress: Address = {
  addressLine1: "",
  addressLine2: "",
  city: "",
  district: "",
  state: "",
  stateCode: "",
  pincode: "",
  country: "India",
};

export default function EditCustomerPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [businessProfiles, setBusinessProfiles] = useState<any[]>([]);

  const [form, setForm] = useState<any>({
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
    openingBalance: 0,
    balanceType: "RECEIVABLE",
    creditLimit: 0,
    notes: "",
  });

  useEffect(() => {
    async function loadData() {
      try {
        const [customerResponse, profileResponse] = await Promise.all([
          fetch(`/api/admin/billing/customers/${id}`, {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/admin/billing/business-profile", {
            credentials: "include",
            cache: "no-store",
          }),
        ]);

        const customerResult = await customerResponse.json();
        const profileResult = await profileResponse.json();

        if (!customerResponse.ok || !customerResult.success) {
          throw new Error(customerResult.message || "Unable to load customer.");
        }

        if (!profileResponse.ok || !profileResult.success) {
          throw new Error(
            profileResult.message || "Unable to load business profiles."
          );
        }

        const customer = customerResult.data;

        // setBusinessProfiles(profileResult.data?.profiles || []);
        setBusinessProfiles(
          Array.isArray(profileResult.data) ? profileResult.data : []
        );

        setForm({
          businessProfileId: String(
            customer.businessProfileId?._id || customer.businessProfileId || ""
          ),
          customerType: customer.customerType || "UNREGISTERED",
          customerName: customer.customerName || "",
          businessName: customer.businessName || "",
          gstin: customer.gstin || "",
          phone: customer.phone || "",
          alternatePhone: customer.alternatePhone || "",
          email: customer.email || "",
          billingAddress: {
            ...emptyAddress,
            ...(customer.billingAddress || {}),
          },
          shippingAddress: {
            ...emptyAddress,
            ...(customer.shippingAddress || {}),
          },
          sameAsBilling: customer.sameAsBilling ?? true,
          openingBalance: customer.openingBalance || 0,
          balanceType: customer.balanceType || "RECEIVABLE",
          creditLimit: customer.creditLimit || 0,
          notes: customer.notes || "",
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load customer."
        );
      } finally {
        setLoading(false);
      }
    }

    if (id) loadData();
  }, [id]);

  const updateField = (name: string, value: any) => {
    setForm((prev: any) => ({ ...prev, [name]: value }));
  };

  const updateAddress = (
    type: "billingAddress" | "shippingAddress",
    name: string,
    value: string
  ) => {
    setForm((prev: any) => ({
      ...prev,
      [type]: {
        ...prev[type],
        [name]: value,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/billing/customers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update customer.");
      }

      alert("Customer updated successfully.");
      router.push("/admin/distributor/billing-customers");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update customer."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-60 items-center justify-center gap-2 text-slate-500">
        <RefreshCw className="animate-spin" size={18} />
        Loading customer...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/distributor/billing-customers"
          className="rounded-xl border border-slate-200 p-2 hover:bg-slate-50"
        >
          <ArrowLeft size={19} />
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            GST Billing / Customers
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Edit Customer
          </h1>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Basic Information</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business Profile">
              <select
                required
                value={form.businessProfileId}
                onChange={(e) =>
                  updateField("businessProfileId", e.target.value)
                }
                className="field"
              >
                <option value="">Select Business Profile</option>
                {businessProfiles.map((profile) => (
                  <option key={profile._id} value={profile._id}>
                    {profile.tradeName ||
                      profile.legalName ||
                      profile.businessName}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Customer Type">
              <select
                value={form.customerType}
                onChange={(e) => updateField("customerType", e.target.value)}
                className="field"
              >
                <option value="UNREGISTERED">Unregistered</option>
                <option value="REGISTERED">GST Registered</option>
              </select>
            </Field>

            <Field label="Customer Name">
              <input
                required
                value={form.customerName}
                onChange={(e) => updateField("customerName", e.target.value)}
                className="field"
              />
            </Field>

            <Field label="Business Name">
              <input
                value={form.businessName}
                onChange={(e) => updateField("businessName", e.target.value)}
                className="field"
              />
            </Field>

            <Field label="GSTIN">
              <input
                value={form.gstin}
                onChange={(e) =>
                  updateField("gstin", e.target.value.toUpperCase())
                }
                maxLength={15}
                className="field"
              />
            </Field>

            <Field label="Mobile Number">
              <input
                required
                maxLength={10}
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                className="field"
              />
            </Field>

            <Field label="Alternate Mobile">
              <input
                value={form.alternatePhone}
                onChange={(e) => updateField("alternatePhone", e.target.value)}
                className="field"
              />
            </Field>

            <Field label="Email">
              <input
                type="email"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                className="field"
              />
            </Field>
          </div>
        </section>

        <AddressSection
          title="Billing Address"
          address={form.billingAddress}
          onChange={(name, value) =>
            updateAddress("billingAddress", name, value)
          }
        />

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.sameAsBilling}
              onChange={(e) => updateField("sameAsBilling", e.target.checked)}
            />
            Shipping address same as billing address
          </label>

          {!form.sameAsBilling && (
            <AddressSection
              title="Shipping Address"
              address={form.shippingAddress}
              onChange={(name, value) =>
                updateAddress("shippingAddress", name, value)
              }
            />
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Opening Balance & Credit</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Opening Balance">
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.openingBalance}
                onChange={(e) => updateField("openingBalance", e.target.value)}
                className="field"
              />
            </Field>

            <Field label="Balance Type">
              <select
                value={form.balanceType}
                onChange={(e) => updateField("balanceType", e.target.value)}
                className="field"
              >
                <option value="RECEIVABLE">Receivable</option>
                <option value="PAYABLE">Payable</option>
              </select>
            </Field>

            <Field label="Credit Limit">
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.creditLimit}
                onChange={(e) => updateField("creditLimit", e.target.value)}
                className="field"
              />
            </Field>
          </div>

          <Field label="Notes">
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              className="field"
            />
          </Field>
        </section>

        <div className="flex flex-wrap justify-end gap-3">
          <Link
            href="/admin/distributor/billing-customers"
            className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Saving..." : "Update Customer"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function AddressSection({
  title,
  address,
  onChange,
}: {
  title: string;
  address: Address;
  onChange: (name: string, value: string) => void;
}) {
  const fields: { name: keyof Address; label: string }[] = [
    { name: "addressLine1", label: "Address Line 1" },
    { name: "addressLine2", label: "Address Line 2" },
    { name: "city", label: "City" },
    { name: "district", label: "District" },
    { name: "state", label: "State" },
    { name: "stateCode", label: "State Code" },
    { name: "pincode", label: "Pincode" },
    { name: "country", label: "Country" },
  ];

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-bold text-slate-900">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => (
          <Field key={field.name} label={field.label}>
            <input
              value={address[field.name] || ""}
              onChange={(e) => onChange(field.name, e.target.value)}
              className="field"
            />
          </Field>
        ))}
      </div>
    </section>
  );
}
