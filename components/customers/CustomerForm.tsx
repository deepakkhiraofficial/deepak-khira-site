"use client";

import { useEffect, useState } from "react";
import {
  Search,
  MapPin,
  Building2,
  User,
  Phone,
  Mail,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plus,
  FileCheck,
} from "lucide-react";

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

type CustomerType = "RETAIL" | "WHOLESALE" | "DISTRIBUTOR" | "OTHER";

type RegistrationType =
  | "REGISTERED"
  | "UNREGISTERED"
  | "COMPOSITION"
  | "SEZ"
  | "CONSUMER"
  | "OTHER";

interface CustomerSuggestion {
  _id: string;
  name: string;
  phone?: string;
  email?: string;
  gstin?: string;
  customerType?: CustomerType;
  gstRegistrationType?: RegistrationType;
  billingAddress?: Address;
  shippingAddress?: Address;
  sameAsBillingAddress?: boolean;
}

interface PostalOffice {
  name: string;
  district: string;
  state: string;
  region: string;
  branchType: string;
}

interface CustomerFormProps {
  businessProfileId: string;
  onSuccess?: (customer: unknown) => void;
  onCancel?: () => void;
}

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

const initialForm = {
  name: "",
  customerCode: "",
  customerType: "RETAIL" as CustomerType,
  gstRegistrationType: "UNREGISTERED" as RegistrationType,
  gstin: "",
  pan: "",
  phone: "",
  email: "",
  billingAddress: { ...emptyAddress },
  shippingAddress: { ...emptyAddress },
  sameAsBillingAddress: true,
  creditLimit: "0",
  openingBalance: "0",
  notes: "",
};

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const labelClass = "mb-1.5 block text-sm font-medium text-gray-700";

export default function CustomerForm({
  businessProfileId,
  onSuccess,
  onCancel,
}: CustomerFormProps) {
  const [form, setForm] = useState(initialForm);

  const [suggestions, setSuggestions] = useState<CustomerSuggestion[]>([]);

  const [postOffices, setPostOffices] = useState<PostalOffice[]>([]);

  const [selectedOffice, setSelectedOffice] = useState("");

  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "info">(
    "info"
  );

  const [gstStatus, setGstStatus] = useState("");
  const [gstLoading, setGstLoading] = useState(false);

  function showMessage(
    text: string,
    type: "success" | "error" | "info" = "info"
  ) {
    setMessage(text);
    setMessageType(type);
  }

  function updateField(field: keyof typeof initialForm, value: unknown) {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }

  function updateBillingAddress(field: keyof Address, value: string) {
    setForm((prev) => {
      const billingAddress = {
        ...prev.billingAddress,
        [field]: value,
      };

      return {
        ...prev,
        billingAddress,
        shippingAddress: prev.sameAsBillingAddress
          ? { ...billingAddress }
          : prev.shippingAddress,
      };
    });
  }

  function updateShippingAddress(field: keyof Address, value: string) {
    setForm((prev) => ({
      ...prev,
      shippingAddress: {
        ...prev.shippingAddress,
        [field]: value,
      },
    }));
  }

  // Existing customer suggestions
  useEffect(() => {
    const query = form.phone.trim() || form.name.trim();

    if (query.length < 3 || !businessProfileId) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setSearching(true);

      try {
        const params = new URLSearchParams({
          businessProfileId,
          search: query,
          limit: "8",
          status: "active",
        });

        const response = await fetch(`/api/customers?${params}`, {
          signal: controller.signal,
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message);
        }

        setSuggestions(data.customers || []);
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          console.error(error);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [form.name, form.phone, businessProfileId]);

  // Select existing customer details
  function selectCustomer(customer: CustomerSuggestion) {
    setForm((prev) => ({
      ...prev,
      name: customer.name || "",
      phone: customer.phone || "",
      email: customer.email || "",
      gstin: customer.gstin || "",
      customerType: customer.customerType || "RETAIL",
      gstRegistrationType: customer.gstRegistrationType || "UNREGISTERED",
      billingAddress: {
        ...emptyAddress,
        ...customer.billingAddress,
      },
      shippingAddress: {
        ...emptyAddress,
        ...customer.shippingAddress,
      },
      sameAsBillingAddress: customer.sameAsBillingAddress ?? true,
    }));

    setSuggestions([]);
    showMessage(
      "Existing customer details loaded. Check before creating a new record.",
      "info"
    );
  }

  // GSTIN format validation and state code
  async function lookupGSTIN() {
    setGstLoading(true);
    setGstStatus("");

    try {
      const response = await fetch("/api/customers/lookup-gstin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          gstin: form.gstin,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message);
      }

      setForm((prev) => ({
        ...prev,
        gstin: data.data.gstin,
        pan: data.data.pan,
        gstRegistrationType: "REGISTERED",
        billingAddress: {
          ...prev.billingAddress,
          stateCode: data.data.stateCode,
        },
        shippingAddress: prev.sameAsBillingAddress
          ? {
              ...prev.billingAddress,
              stateCode: data.data.stateCode,
            }
          : prev.shippingAddress,
      }));

      setGstStatus(
        "GSTIN format valid. Actual registration status is not verified."
      );

      window.open(data.data.verificationUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      setGstStatus(
        error instanceof Error ? error.message : "GSTIN validation failed"
      );
    } finally {
      setGstLoading(false);
    }
  }

  // Pincode lookup
  async function lookupPincode() {
    const pincode = form.billingAddress.pincode;

    if (!/^[0-9]{6}$/.test(pincode)) {
      showMessage("Enter a valid 6-digit pincode", "error");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `/api/customers/lookup-pincode?pincode=${encodeURIComponent(pincode)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message);
      }

      setPostOffices(data.offices || []);

      const office = data.offices[0];

      if (office) {
        setSelectedOffice(office.name);

        setForm((prev) => {
          const address = {
            ...prev.billingAddress,
            city: office.district,
            district: office.district,
            state: office.state,
          };

          return {
            ...prev,
            billingAddress: address,
            shippingAddress: prev.sameAsBillingAddress
              ? { ...address }
              : prev.shippingAddress,
          };
        });
      }

      showMessage(
        `${data.offices.length} post office result(s) found`,
        "success"
      );
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Pincode lookup failed",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  // Select post office
  function selectPostOffice(name: string) {
    const office = postOffices.find((item) => item.name === name);

    if (!office) return;

    setSelectedOffice(name);

    setForm((prev) => {
      const address = {
        ...prev.billingAddress,
        city: office.district,
        district: office.district,
        state: office.state,
      };

      return {
        ...prev,
        billingAddress: address,
        shippingAddress: prev.sameAsBillingAddress
          ? { ...address }
          : prev.shippingAddress,
      };
    });
  }

  // Save customer using existing POST API
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!businessProfileId) {
      showMessage("Business profile is required", "error");
      return;
    }

    if (form.name.trim().length < 2) {
      showMessage("Enter a valid customer name", "error");
      return;
    }

    if (form.gstRegistrationType === "REGISTERED" && !form.gstin.trim()) {
      showMessage("GSTIN is required", "error");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
        businessProfileId,
        creditLimit: Number(form.creditLimit || 0),
        openingBalance: Number(form.openingBalance || 0),
      };

      const response = await fetch("/api/customers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to create customer");
      }

      showMessage("Customer created successfully!", "success");

      setForm({
        ...initialForm,
        billingAddress: { ...emptyAddress },
        shippingAddress: { ...emptyAddress },
      });

      setSuggestions([]);
      setPostOffices([]);

      onSuccess?.(data.customer);
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : "Something went wrong",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-5xl space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Create Customer</h2>
          <p className="mt-1 text-sm text-gray-500">
            Add customer details with automatic lookup.
          </p>
        </div>

        <div className="flex gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border px-4 py-2 text-sm"
            >
              Cancel
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Save Customer
          </button>
        </div>
      </div>

      {/* Message */}
      {message && (
        <div
          className={`flex items-center gap-2 rounded-lg p-3 text-sm ${
            messageType === "success"
              ? "bg-green-50 text-green-700"
              : messageType === "error"
                ? "bg-red-50 text-red-700"
                : "bg-blue-50 text-blue-700"
          }`}
        >
          {messageType === "success" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
          {message}
        </div>
      )}

      {/* Basic Information */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h3 className="mb-5 flex items-center gap-2 font-semibold text-gray-900">
          <User className="h-5 w-5 text-blue-600" />
          Basic Information
        </h3>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="relative">
            <label className={labelClass}>Customer Name *</label>
            <input
              className={inputClass}
              placeholder="Enter customer name"
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              required
              minLength={2}
              maxLength={150}
            />

            {suggestions.length > 0 && (
              <div className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border bg-white shadow-lg">
                <p className="border-b px-3 py-2 text-xs text-gray-500">
                  Existing customers — selecting one only fills the form; it
                  does not update that record.
                </p>

                {suggestions.map((customer) => (
                  <button
                    key={customer._id}
                    type="button"
                    onClick={() => selectCustomer(customer)}
                    className="block w-full border-b p-3 text-left hover:bg-blue-50"
                  >
                    <p className="font-medium">{customer.name}</p>
                    <p className="text-xs text-gray-500">
                      {customer.phone || "No phone"} ·{" "}
                      {customer.gstin || "No GSTIN"}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {searching && (
              <p className="mt-1 text-xs text-gray-500">
                Searching customers...
              </p>
            )}
          </div>

          <div>
            <label className={labelClass}>Customer Code</label>
            <input
              className={inputClass}
              placeholder="Optional customer code"
              value={form.customerCode}
              onChange={(e) => updateField("customerCode", e.target.value)}
              maxLength={30}
            />
          </div>

          <div>
            <label className={labelClass}>Customer Type *</label>
            <select
              className={inputClass}
              value={form.customerType}
              onChange={(e) => updateField("customerType", e.target.value)}
            >
              <option value="RETAIL">Retail</option>
              <option value="WHOLESALE">Wholesale</option>
              <option value="DISTRIBUTOR">Distributor</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>GST Registration Type *</label>
            <select
              className={inputClass}
              value={form.gstRegistrationType}
              onChange={(e) =>
                updateField("gstRegistrationType", e.target.value)
              }
            >
              <option value="UNREGISTERED">Unregistered</option>
              <option value="REGISTERED">Regular Registered</option>
              <option value="COMPOSITION">Composition</option>
              <option value="SEZ">SEZ</option>
              <option value="CONSUMER">Consumer</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>
      </section>

      {/* GST Information */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h3 className="mb-5 flex items-center gap-2 font-semibold">
          <FileCheck className="h-5 w-5 text-blue-600" />
          GST Information
        </h3>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>GSTIN</label>
            <div className="flex gap-2">
              <input
                className={inputClass}
                placeholder="15 digit GSTIN"
                value={form.gstin}
                maxLength={15}
                onChange={(e) => {
                  updateField("gstin", e.target.value.toUpperCase());
                  setGstStatus("");
                }}
              />

              <button
                type="button"
                onClick={lookupGSTIN}
                disabled={gstLoading || !form.gstin}
                className="shrink-0 rounded-lg bg-blue-600 px-4 text-sm text-white disabled:opacity-50"
              >
                {gstLoading ? "Checking..." : "Verify"}
              </button>
            </div>

            {gstStatus && (
              <p className="mt-2 text-xs text-blue-600">{gstStatus}</p>
            )}

            <a
              href="https://services.gst.gov.in/services/quicklinks/searchtxp"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-xs text-blue-600 underline"
            >
              Open Official GST Portal
            </a>
          </div>

          <div>
            <label className={labelClass}>PAN</label>
            <input
              className={inputClass}
              placeholder="PAN number"
              value={form.pan}
              maxLength={10}
              onChange={(e) => updateField("pan", e.target.value.toUpperCase())}
            />
          </div>
        </div>
      </section>

      {/* Contact */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h3 className="mb-5 font-semibold text-gray-900">
          Contact Information
        </h3>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>
              <Phone className="mr-1 inline h-4 w-4" />
              Mobile Number
            </label>
            <input
              className={inputClass}
              placeholder="Enter mobile number"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              maxLength={20}
            />
          </div>

          <div>
            <label className={labelClass}>
              <Mail className="mr-1 inline h-4 w-4" />
              Email Address
            </label>
            <input
              className={inputClass}
              type="email"
              placeholder="customer@example.com"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Billing Address */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h3 className="mb-5 flex items-center gap-2 font-semibold">
          <MapPin className="h-5 w-5 text-blue-600" />
          Billing Address
        </h3>

        <div className="mb-5 flex gap-2">
          <input
            className={inputClass}
            placeholder="Enter 6 digit pincode"
            maxLength={6}
            value={form.billingAddress.pincode}
            onChange={(e) =>
              updateBillingAddress("pincode", e.target.value.replace(/\D/g, ""))
            }
          />

          <button
            type="button"
            onClick={lookupPincode}
            disabled={loading}
            className="flex shrink-0 items-center gap-2 rounded-lg bg-gray-900 px-4 text-sm text-white disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            Fetch
          </button>
        </div>

        {postOffices.length > 0 && (
          <div className="mb-4">
            <label className={labelClass}>Select Post Office</label>
            <select
              className={inputClass}
              value={selectedOffice}
              onChange={(e) => selectPostOffice(e.target.value)}
            >
              {postOffices.map((office, index) => (
                <option key={index} value={office.name}>
                  {office.name} — {office.branchType}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className={labelClass}>Address Line 1</label>
            <input
              className={inputClass}
              value={form.billingAddress.addressLine1}
              onChange={(e) =>
                updateBillingAddress("addressLine1", e.target.value)
              }
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass}>Address Line 2</label>
            <input
              className={inputClass}
              value={form.billingAddress.addressLine2}
              onChange={(e) =>
                updateBillingAddress("addressLine2", e.target.value)
              }
            />
          </div>

          {(
            [
              ["City", "city"],
              ["District", "district"],
              ["State", "state"],
              ["State Code", "stateCode"],
            ] as [string, keyof Address][]
          ).map(([label, field]) => (
            <div key={field}>
              <label className={labelClass}>{label}</label>
              <input
                className={inputClass}
                value={form.billingAddress[field]}
                onChange={(e) => updateBillingAddress(field, e.target.value)}
              />
            </div>
          ))}

          <div>
            <label className={labelClass}>Country</label>
            <input
              className={inputClass}
              value={form.billingAddress.country}
              onChange={(e) => updateBillingAddress("country", e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Shipping Address */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h3 className="mb-4 flex items-center gap-2 font-semibold">
          <Building2 className="h-5 w-5 text-blue-600" />
          Shipping Address
        </h3>

        <label className="mb-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.sameAsBillingAddress}
            onChange={(e) => {
              const checked = e.target.checked;

              setForm((prev) => ({
                ...prev,
                sameAsBillingAddress: checked,
                shippingAddress: checked
                  ? { ...prev.billingAddress }
                  : { ...emptyAddress },
              }));
            }}
          />
          Same as billing address
        </label>

        {!form.sameAsBillingAddress && (
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ["Address Line 1", "addressLine1"],
                ["Address Line 2", "addressLine2"],
                ["City", "city"],
                ["District", "district"],
                ["State", "state"],
                ["State Code", "stateCode"],
                ["Pincode", "pincode"],
                ["Country", "country"],
              ] as [string, keyof Address][]
            ).map(([label, field]) => (
              <div key={field}>
                <label className={labelClass}>{label}</label>
                <input
                  className={inputClass}
                  value={form.shippingAddress[field]}
                  onChange={(e) => updateShippingAddress(field, e.target.value)}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Financial Details */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h3 className="mb-5 font-semibold">Financial Details</h3>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={labelClass}>Credit Limit (₹)</label>
            <input
              type="number"
              min="0"
              className={inputClass}
              value={form.creditLimit}
              onChange={(e) => updateField("creditLimit", e.target.value)}
            />
          </div>

          <div>
            <label className={labelClass}>Opening Balance (₹)</label>
            <input
              type="number"
              className={inputClass}
              value={form.openingBalance}
              onChange={(e) => updateField("openingBalance", e.target.value)}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass}>Notes</label>
            <textarea
              className={inputClass}
              rows={3}
              maxLength={2000}
              placeholder="Additional customer information..."
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <div className="flex justify-end gap-3 pb-6">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border px-5 py-3 text-sm"
          >
            Cancel
          </button>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Create Customer
        </button>
      </div>
    </form>
  );
}
