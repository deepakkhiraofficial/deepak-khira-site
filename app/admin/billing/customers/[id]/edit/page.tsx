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

type BusinessProfile = {
  _id: string;
  legalName?: string;
  tradeName?: string;
  businessName?: string;
};

type CustomerForm = {
  businessProfileId: string;
  customerType: "REGISTERED" | "UNREGISTERED";
  customerName: string;
  businessName: string;
  gstin: string;
  phone: string;
  alternatePhone: string;
  email: string;
  billingAddress: Address;
  shippingAddress: Address;
  sameAsBilling: boolean;
  openingBalance: number | string;
  balanceType: "RECEIVABLE" | "PAYABLE";
  creditLimit: number | string;
  notes: string;
};

type CustomerRecord = Omit<Partial<CustomerForm>, "businessProfileId"> & {
  businessProfileId?: string | { _id: string } | null;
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
  const [businessProfiles, setBusinessProfiles] = useState<BusinessProfile[]>(
    []
  );

  const [form, setForm] = useState<CustomerForm>({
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

        const customer = customerResult.data as CustomerRecord;

        // setBusinessProfiles(profileResult.data?.profiles || []);
        setBusinessProfiles(
          Array.isArray(profileResult.data)
            ? (profileResult.data as BusinessProfile[])
            : []
        );

        const businessProfileId = customer.businessProfileId;
        const normalizedBusinessProfileId =
          typeof businessProfileId === "string"
            ? businessProfileId
            : businessProfileId?._id || "";

        setForm({
          businessProfileId: normalizedBusinessProfileId,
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

  const updateField = <K extends keyof CustomerForm>(
    name: K,
    value: CustomerForm[K]
  ) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const updateAddress = (
    type: "billingAddress" | "shippingAddress",
    name: keyof Address,
    value: string
  ) => {
    setForm((prev) => ({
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
      <div className="flex min-h-60 items-center justify-center gap-2 px-4 text-center text-slate-500">
        <RefreshCw className="animate-spin" size={18} />
        Loading customer...
      </div>
    );
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/admin/distributor/billing-customers"
          aria-label="Back to customers"
          className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 p-2 transition hover:bg-slate-50"
        >
          <ArrowLeft size={19} />
        </Link>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 sm:text-xs">
            GST Billing / Customers
          </p>
          <h1 className="mt-1 break-words text-xl font-bold leading-tight text-slate-900 sm:text-2xl">
            Edit Customer
          </h1>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700 sm:p-4"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="min-w-0 space-y-4 sm:space-y-6">
        <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="font-bold text-slate-900">Basic Information</h2>

          <div className="grid min-w-0 grid-cols-1 gap-4 min-[520px]:grid-cols-2">
            <Field label="Business Profile">
              <select
                required
                value={form.businessProfileId}
                onChange={(e) =>
                  updateField("businessProfileId", e.target.value)
                }
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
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
                onChange={(e) =>
                  updateField(
                    "customerType",
                    e.target.value as CustomerForm["customerType"]
                  )
                }
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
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
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
              />
            </Field>

            <Field label="Business Name">
              <input
                value={form.businessName}
                onChange={(e) => updateField("businessName", e.target.value)}
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
              />
            </Field>

            <Field label="GSTIN">
              <input
                value={form.gstin}
                onChange={(e) =>
                  updateField("gstin", e.target.value.toUpperCase())
                }
                maxLength={15}
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
              />
            </Field>

            <Field label="Mobile Number">
              <input
                required
                maxLength={10}
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
              />
            </Field>

            <Field label="Alternate Mobile">
              <input
                value={form.alternatePhone}
                onChange={(e) => updateField("alternatePhone", e.target.value)}
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
              />
            </Field>

            <Field label="Email">
              <input
                type="email"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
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

        <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <label className="flex min-w-0 items-start gap-2 text-sm font-medium leading-5 text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0"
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

        <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="font-bold text-slate-900">Opening Balance & Credit</h2>

          <div className="grid min-w-0 grid-cols-1 gap-4 min-[520px]:grid-cols-2">
            <Field label="Opening Balance">
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.openingBalance}
                onChange={(e) => updateField("openingBalance", e.target.value)}
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
              />
            </Field>

            <Field label="Balance Type">
              <select
                value={form.balanceType}
                onChange={(e) =>
                  updateField(
                    "balanceType",
                    e.target.value as CustomerForm["balanceType"]
                  )
                }
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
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
                className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
              />
            </Field>
          </div>

          <Field label="Notes">
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
            />
          </Field>
        </section>

        <div className="flex flex-col-reverse gap-2 min-[420px]:flex-row min-[420px]:justify-end min-[420px]:gap-3">
          <Link
            href="/admin/distributor/billing-customers"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 min-[420px]:w-auto min-[420px]:px-5"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 min-[420px]:w-auto min-[420px]:px-6"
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
    </main>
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
    <label className="block min-w-0 space-y-1.5">
      <span className="block break-words text-sm font-semibold text-slate-700">
        {label}
      </span>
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
  onChange: (name: keyof Address, value: string) => void;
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
    <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="break-words font-bold text-slate-900">{title}</h2>
      <div className="grid min-w-0 grid-cols-1 gap-4 min-[520px]:grid-cols-2">
        {fields.map((field) => (
          <Field key={field.name} label={field.label}>
            <input
              value={address[field.name] || ""}
              onChange={(e) => onChange(field.name, e.target.value)}
              className="field min-h-11 w-full min-w-0 text-base sm:text-sm"
            />
          </Field>
        ))}
      </div>
    </section>
  );
}
