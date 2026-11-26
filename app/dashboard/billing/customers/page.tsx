"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  UserPlus,
  Users,
  Search,
  Save,
  X,
  MapPin,
  Pencil,
  Trash2,
  Eye,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Building2,
  Phone,
  Mail,
  Filter,
  AlertCircle,
} from "lucide-react";

import toast from "react-hot-toast";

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

type Customer = {
  _id: string;
  businessProfileId: string;
  name: string;
  customerCode?: string;
  customerType: string;
  gstRegistrationType: string;
  gstin?: string;
  pan?: string;
  phone?: string;
  email?: string;
  billingAddress?: Address;
  shippingAddress?: Address;
  sameAsBillingAddress?: boolean;
  creditLimit?: number;
  openingBalance?: number;
  notes?: string;
  isActive: boolean;
  createdAt?: string;
};

type CustomerForm = {
  businessProfileId: string;
  name: string;
  customerCode: string;
  customerType: string;
  gstRegistrationType: string;
  gstin: string;
  pan: string;
  phone: string;
  email: string;
  billingAddress: Address;
  shippingAddress: Address;
  sameAsBillingAddress: boolean;
  creditLimit: string;
  openingBalance: string;
  notes: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

const emptyAddress: Address = {
  addressLine1: "",
  addressLine2: "",
  city: "",
  district: "",
  state: "Madhya Pradesh",
  stateCode: "23",
  pincode: "",
  country: "India",
};

const initialForm: CustomerForm = {
  businessProfileId: "",
  name: "",
  customerCode: "",
  customerType: "RETAIL",
  gstRegistrationType: "UNREGISTERED",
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

const CUSTOMER_TYPES = [
  { value: "RETAIL", label: "Retail" },
  { value: "WHOLESALE", label: "Wholesale" },
  { value: "DISTRIBUTOR", label: "Distributor" },
  { value: "OTHER", label: "Other" },
];

const REGISTRATION_TYPES = [
  { value: "REGISTERED", label: "Registered" },
  { value: "UNREGISTERED", label: "Unregistered" },
  { value: "COMPOSITION", label: "Composition" },
  { value: "SEZ", label: "SEZ" },
  { value: "CONSUMER", label: "Consumer" },
  { value: "OTHER", label: "Other" },
];

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9\s()-]{7,20}$/;

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 disabled:bg-slate-100";

const labelClass = "block text-sm font-medium text-slate-700";

const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

function formatCurrency(value = 0) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value?: string) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function validateForm(form: CustomerForm): string | null {
  if (!form.businessProfileId.trim()) {
    return "Business Profile ID is required";
  }

  if (!/^[a-f\d]{24}$/i.test(form.businessProfileId.trim())) {
    return "Enter a valid 24-character Business Profile ID";
  }

  if (form.name.trim().length < 2) {
    return "Customer name must contain at least 2 characters";
  }

  if (form.name.trim().length > 150) {
    return "Customer name cannot exceed 150 characters";
  }

  if (!CUSTOMER_TYPES.some((item) => item.value === form.customerType)) {
    return "Please select a valid customer type";
  }

  if (
    !REGISTRATION_TYPES.some((item) => item.value === form.gstRegistrationType)
  ) {
    return "Please select a valid GST registration type";
  }

  const gstin = form.gstin.trim().toUpperCase();

  if (gstin && !GSTIN_REGEX.test(gstin)) {
    return "Please enter a valid GSTIN";
  }

  if (form.gstRegistrationType === "REGISTERED" && !gstin) {
    return "GSTIN is required for registered customers";
  }

  const pan = form.pan.trim().toUpperCase();

  if (pan && !PAN_REGEX.test(pan)) {
    return "Please enter a valid PAN";
  }

  const phone = form.phone.trim();

  if (phone && !PHONE_REGEX.test(phone)) {
    return "Please enter a valid phone number";
  }

  const email = form.email.trim();

  if (email && !EMAIL_REGEX.test(email)) {
    return "Please enter a valid email address";
  }

  if (form.customerCode.trim().length > 30) {
    return "Customer code cannot exceed 30 characters";
  }

  const creditLimit = Number(form.creditLimit);
  const openingBalance = Number(form.openingBalance);

  if (!Number.isFinite(creditLimit) || creditLimit < 0) {
    return "Credit limit must be a valid non-negative number";
  }

  if (!Number.isFinite(openingBalance)) {
    return "Opening balance must be a valid number";
  }

  const addresses = [
    ["Billing", form.billingAddress],
    ...(!form.sameAsBillingAddress
      ? [["Shipping", form.shippingAddress] as const]
      : []),
  ] as const;

  for (const [label, address] of addresses) {
    if (address.stateCode && !/^[0-9]{2}$/.test(address.stateCode)) {
      return `${label} address state code must contain 2 digits`;
    }

    if (address.pincode && !/^[0-9]{6}$/.test(address.pincode)) {
      return `${label} address PIN code must contain 6 digits`;
    }
  }

  if (form.notes.length > 2000) {
    return "Notes cannot exceed 2000 characters";
  }

  return null;
}

function addressToForm(address?: Address): Address {
  return {
    ...emptyAddress,
    ...address,
  };
}

export default function BillingCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [form, setForm] = useState<CustomerForm>(initialForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(
    null
  );

  const [search, setSearch] = useState("");
  const [customerTypeFilter, setCustomerTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [registrationFilter, setRegistrationFilter] = useState("");

  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [searchInput, setSearchInput] = useState("");

  const loadCustomers = useCallback(async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams();

      params.set("page", String(page));
      params.set("limit", "10");
      params.set("status", statusFilter);

      if (searchInput.trim()) {
        params.set("search", searchInput.trim());
      }

      if (customerTypeFilter) {
        params.set("customerType", customerTypeFilter);
      }

      if (registrationFilter) {
        params.set("gstRegistrationType", registrationFilter);
      }

      const response = await fetch(`/api/customers?${params.toString()}`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to load customers");
      }

      setCustomers(Array.isArray(data.customers) ? data.customers : []);

      if (data.pagination) {
        setPagination(data.pagination);
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Customer loading failed"
      );
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, searchInput, customerTypeFilter, registrationFilter]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearchInput(search);
    }, 400);

    return () => window.clearTimeout(timer);
  }, [search]);

  function updateField<K extends keyof CustomerForm>(
    name: K,
    value: CustomerForm[K]
  ) {
    setForm((old) => ({
      ...old,
      [name]: value,
    }));
  }

  function updateAddress(
    type: "billingAddress" | "shippingAddress",
    name: keyof Address,
    value: string
  ) {
    setForm((old) => ({
      ...old,
      [type]: {
        ...old[type],
        [name]: value,
      },
    }));
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(initialForm);
    setShowForm(true);
  }

  function openEditForm(customer: Customer) {
    setEditingId(customer._id);

    setForm({
      businessProfileId: customer.businessProfileId || "",
      name: customer.name || "",
      customerCode: customer.customerCode || "",
      customerType: customer.customerType || "RETAIL",
      gstRegistrationType: customer.gstRegistrationType || "UNREGISTERED",
      gstin: customer.gstin || "",
      pan: customer.pan || "",
      phone: customer.phone || "",
      email: customer.email || "",
      billingAddress: addressToForm(customer.billingAddress),
      shippingAddress: addressToForm(customer.shippingAddress),
      sameAsBillingAddress: customer.sameAsBillingAddress !== false,
      creditLimit: String(customer.creditLimit ?? 0),
      openingBalance: String(customer.openingBalance ?? 0),
      notes: customer.notes || "",
    });

    setShowForm(true);
    setViewingCustomer(null);
  }

  function closeForm() {
    if (saving) return;

    setShowForm(false);
    setEditingId(null);
    setForm(initialForm);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const validationError = validateForm(form);

    if (validationError) {
      toast.error(validationError);
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...form,
        businessProfileId: form.businessProfileId.trim(),
        name: form.name.trim(),
        customerCode: form.customerCode.trim().toUpperCase(),
        gstin: form.gstin.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
        phone: form.phone.trim(),
        email: form.email.trim().toLowerCase(),
        creditLimit: Number(form.creditLimit || 0),
        openingBalance: Number(form.openingBalance || 0),
        billingAddress: form.billingAddress,
        shippingAddress: form.sameAsBillingAddress
          ? form.billingAddress
          : form.shippingAddress,
      };

      const url = editingId ? `/api/customers/${editingId}` : "/api/customers";

      const response = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || data.success === false) {
        const details = Array.isArray(data.errors)
          ? `: ${data.errors.join(", ")}`
          : "";

        throw new Error((data.message || "Unable to save customer") + details);
      }

      toast.success(
        editingId
          ? "Customer updated successfully"
          : "Customer created successfully"
      );

      setShowForm(false);
      setEditingId(null);
      setForm(initialForm);
      setPage(1);

      await loadCustomers();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deletingCustomer) return;

    setDeleting(true);

    try {
      const response = await fetch(`/api/customers/${deletingCustomer._id}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to delete customer");
      }

      toast.success("Customer deactivated successfully");

      setDeletingCustomer(null);

      if (customers.length === 1 && page > 1) {
        setPage((old) => old - 1);
      } else {
        await loadCustomers();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  const activeCount = useMemo(
    () => customers.filter((c) => c.isActive).length,
    [customers]
  );

  const registeredCount = useMemo(
    () =>
      customers.filter((c) => c.gstRegistrationType === "REGISTERED").length,
    [customers]
  );

  const addressFields: {
    key: keyof Address;
    label: string;
  }[] = [
    { key: "addressLine1", label: "Address Line 1" },
    { key: "addressLine2", label: "Address Line 2" },
    { key: "city", label: "City" },
    { key: "district", label: "District" },
    { key: "state", label: "State" },
    { key: "stateCode", label: "State Code" },
    { key: "pincode", label: "PIN Code" },
    { key: "country", label: "Country" },
  ];

  return (
    <div className="min-h-screen space-y-6 bg-slate-50/70 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-blue-600 p-3 text-white shadow-lg shadow-blue-600/20">
            <Users size={24} />
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Customers
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage customer records, GST details and billing information.
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={loadCustomers}
            disabled={loading}
            className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-100`}
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className={`${buttonClass} bg-blue-600 text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700`}
          >
            <UserPlus size={18} />
            Add Customer
          </button>
        </div>
      </div>

      {/* Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          icon={<Users size={21} />}
          title="Total Customers"
          value={pagination.total}
          color="blue"
        />

        <StatCard
          icon={<Building2 size={21} />}
          title="Active on Current Page"
          value={activeCount}
          color="emerald"
        />

        <StatCard
          icon={<Filter size={21} />}
          title="GST Registered on Current Page"
          value={registeredCount}
          color="violet"
        />
      </div>

      {/* Form */}
      {showForm && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? "Edit Customer" : "Add New Customer"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Complete customer and billing details.
              </p>
            </div>

            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-7 p-5 sm:p-6">
            {/* Business */}
            <section className="space-y-4">
              <SectionTitle
                icon={<Building2 size={18} />}
                title="Business Profile"
              />

              <label className={labelClass}>
                Business Profile ID *
                <input
                  required
                  disabled={Boolean(editingId)}
                  value={form.businessProfileId}
                  onChange={(e) =>
                    updateField("businessProfileId", e.target.value)
                  }
                  placeholder="Enter Business Profile ID"
                  className={inputClass}
                />
                <span className="mt-1 block text-xs text-slate-400">
                  Customer will be linked to this business profile.
                </span>
              </label>
            </section>

            <Divider />

            {/* Basic */}
            <section className="space-y-4">
              <SectionTitle
                icon={<Users size={18} />}
                title="Customer Information"
              />

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Customer Name *">
                  <input
                    required
                    minLength={2}
                    maxLength={150}
                    value={form.name}
                    onChange={(e) => updateField("name", e.target.value)}
                    placeholder="Customer / Company name"
                    className={inputClass}
                  />
                </Field>

                <Field label="Customer Code">
                  <input
                    maxLength={30}
                    value={form.customerCode}
                    onChange={(e) =>
                      updateField("customerCode", e.target.value.toUpperCase())
                    }
                    placeholder="CUS-0001"
                    className={inputClass}
                  />
                </Field>

                <Field label="Customer Type">
                  <select
                    value={form.customerType}
                    onChange={(e) =>
                      updateField("customerType", e.target.value)
                    }
                    className={inputClass}
                  >
                    {CUSTOMER_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="GST Registration Type">
                  <select
                    value={form.gstRegistrationType}
                    onChange={(e) =>
                      updateField("gstRegistrationType", e.target.value)
                    }
                    className={inputClass}
                  >
                    {REGISTRATION_TYPES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="GSTIN">
                  <input
                    maxLength={15}
                    value={form.gstin}
                    onChange={(e) =>
                      updateField("gstin", e.target.value.toUpperCase())
                    }
                    placeholder="15-character GSTIN"
                    className={inputClass}
                  />
                </Field>

                <Field label="PAN">
                  <input
                    maxLength={10}
                    value={form.pan}
                    onChange={(e) =>
                      updateField("pan", e.target.value.toUpperCase())
                    }
                    placeholder="ABCDE1234F"
                    className={inputClass}
                  />
                </Field>

                <Field label="Mobile Number">
                  <input
                    type="tel"
                    maxLength={20}
                    value={form.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="Customer mobile number"
                    className={inputClass}
                  />
                </Field>

                <Field label="Email Address">
                  <input
                    type="email"
                    maxLength={150}
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="customer@example.com"
                    className={inputClass}
                  />
                </Field>
              </div>
            </section>

            <Divider />

            {/* Billing */}
            <section className="space-y-4">
              <SectionTitle
                icon={<MapPin size={18} />}
                title="Billing Address"
              />

              <AddressFields
                address={form.billingAddress}
                onChange={(key, value) =>
                  updateAddress("billingAddress", key, value)
                }
                fields={addressFields}
              />
            </section>

            <Divider />

            {/* Shipping */}
            <section className="space-y-4">
              <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.sameAsBillingAddress}
                  onChange={(e) =>
                    updateField("sameAsBillingAddress", e.target.checked)
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Shipping address same as billing address
              </label>

              {!form.sameAsBillingAddress && (
                <>
                  <SectionTitle
                    icon={<MapPin size={18} />}
                    title="Shipping Address"
                  />

                  <AddressFields
                    address={form.shippingAddress}
                    onChange={(key, value) =>
                      updateAddress("shippingAddress", key, value)
                    }
                    fields={addressFields}
                  />
                </>
              )}
            </section>

            <Divider />

            {/* Financial */}
            <section className="space-y-4">
              <SectionTitle
                icon={<Building2 size={18} />}
                title="Account Details"
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Credit Limit (₹)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.creditLimit}
                    onChange={(e) => updateField("creditLimit", e.target.value)}
                    className={inputClass}
                  />
                </Field>

                <Field label="Opening Balance (₹)">
                  <input
                    type="number"
                    step="0.01"
                    value={form.openingBalance}
                    onChange={(e) =>
                      updateField("openingBalance", e.target.value)
                    }
                    className={inputClass}
                  />
                </Field>

                <Field label="Additional Notes">
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={form.notes}
                    onChange={(e) => updateField("notes", e.target.value)}
                    placeholder="Additional customer information..."
                    className={inputClass}
                  />
                </Field>
              </div>
            </section>

            {/* Actions */}
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className={`${buttonClass} bg-blue-600 text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700`}
              >
                <Save size={17} />
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Customer"
                    : "Save Customer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer List */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-4 border-b border-slate-100 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Customer Directory
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Search, filter and manage your customer records.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search
                size={18}
                className="absolute left-3 top-3 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, phone, GSTIN..."
                className={`${inputClass} mt-0 pl-10`}
              />
            </div>

            <select
              value={customerTypeFilter}
              onChange={(e) => {
                setCustomerTypeFilter(e.target.value);
                setPage(1);
              }}
              className={`${inputClass} mt-0`}
            >
              <option value="">All Customer Types</option>
              {CUSTOMER_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className={`${inputClass} mt-0`}
            >
              <option value="active">Active Customers</option>
              <option value="inactive">Inactive Customers</option>
              <option value="all">All Customers</option>
            </select>

            <select
              value={registrationFilter}
              onChange={(e) => {
                setRegistrationFilter(e.target.value);
                setPage(1);
              }}
              className={`${inputClass} mt-0`}
            >
              <option value="">All GST Registrations</option>
              {REGISTRATION_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
            <RefreshCw size={25} className="animate-spin text-blue-600" />
            <p className="text-sm">Loading customer records...</p>
          </div>
        ) : customers.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center p-8 text-center">
            <div className="rounded-2xl bg-slate-100 p-4 text-slate-400">
              <Users size={32} />
            </div>
            <h3 className="mt-4 font-semibold text-slate-800">
              No customers found
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Try changing your filters or add a new customer to get started.
            </p>
            <button
              type="button"
              onClick={openCreateForm}
              className={`${buttonClass} mt-4 bg-blue-600 text-white hover:bg-blue-700`}
            >
              <UserPlus size={17} />
              Add Customer
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Contact</th>
                    <th className="px-5 py-4">GST Information</th>
                    <th className="px-5 py-4">Customer Type</th>
                    <th className="px-5 py-4">Balance</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {customers.map((customer) => (
                    <tr
                      key={customer._id}
                      className="transition hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-900">
                          {customer.name}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          {customer.customerCode || "No customer code"}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 text-slate-700">
                          <Phone size={14} className="text-slate-400" />
                          {customer.phone || "—"}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                          <Mail size={13} className="text-slate-400" />
                          {customer.email || "—"}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-medium text-slate-800">
                          {customer.gstin || "No GSTIN"}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {customer.gstRegistrationType || "—"}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {customer.customerType || "—"}
                      </td>

                      <td className="px-5 py-4 font-medium text-slate-800">
                        {formatCurrency(customer.openingBalance || 0)}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge active={customer.isActive} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <ActionButton
                            title="View customer"
                            onClick={() => setViewingCustomer(customer)}
                          >
                            <Eye size={16} />
                          </ActionButton>

                          {customer.isActive && (
                            <>
                              <ActionButton
                                title="Edit customer"
                                onClick={() => openEditForm(customer)}
                              >
                                <Pencil size={16} />
                              </ActionButton>

                              <ActionButton
                                title="Deactivate customer"
                                danger
                                onClick={() => setDeletingCustomer(customer)}
                              >
                                <Trash2 size={16} />
                              </ActionButton>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
              <p className="text-sm text-slate-500">
                Showing{" "}
                {pagination.total === 0
                  ? 0
                  : (pagination.page - 1) * pagination.limit + 1}
                {" – "}
                {Math.min(
                  pagination.page * pagination.limit,
                  pagination.total
                )}{" "}
                of {pagination.total} customers
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!pagination.hasPreviousPage || loading}
                  onClick={() => setPage((old) => Math.max(1, old - 1))}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft size={18} />
                </button>

                <span className="px-3 text-sm font-medium text-slate-700">
                  Page {pagination.page} of {Math.max(1, pagination.totalPages)}
                </span>

                <button
                  type="button"
                  disabled={!pagination.hasNextPage || loading}
                  onClick={() => setPage((old) => old + 1)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* View Modal */}
      {viewingCustomer && (
        <Modal
          title="Customer Details"
          onClose={() => setViewingCustomer(null)}
        >
          <div className="space-y-5">
            <div className="rounded-xl bg-blue-50 p-4">
              <h3 className="text-lg font-bold text-slate-900">
                {viewingCustomer.name}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {viewingCustomer.customerCode || viewingCustomer._id}
              </p>
              <div className="mt-3">
                <StatusBadge active={viewingCustomer.isActive} />
              </div>
            </div>

            <DetailGroup title="Customer Information">
              <Detail
                label="Customer Type"
                value={viewingCustomer.customerType}
              />
              <Detail
                label="GST Registration"
                value={viewingCustomer.gstRegistrationType}
              />
              <Detail label="GSTIN" value={viewingCustomer.gstin} />
              <Detail label="PAN" value={viewingCustomer.pan} />
              <Detail label="Phone" value={viewingCustomer.phone} />
              <Detail label="Email" value={viewingCustomer.email} />
            </DetailGroup>

            <DetailGroup title="Billing Address">
              <p className="text-sm leading-6 text-slate-600">
                {[
                  viewingCustomer.billingAddress?.addressLine1,
                  viewingCustomer.billingAddress?.addressLine2,
                  viewingCustomer.billingAddress?.city,
                  viewingCustomer.billingAddress?.district,
                  viewingCustomer.billingAddress?.state,
                  viewingCustomer.billingAddress?.pincode,
                  viewingCustomer.billingAddress?.country,
                ]
                  .filter(Boolean)
                  .join(", ") || "No address available"}
              </p>
            </DetailGroup>

            <DetailGroup title="Account Details">
              <Detail
                label="Credit Limit"
                value={formatCurrency(viewingCustomer.creditLimit || 0)}
              />
              <Detail
                label="Opening Balance"
                value={formatCurrency(viewingCustomer.openingBalance || 0)}
              />
              <Detail
                label="Created"
                value={formatDate(viewingCustomer.createdAt)}
              />
            </DetailGroup>

            {viewingCustomer.notes && (
              <DetailGroup title="Notes">
                <p className="text-sm text-slate-600">
                  {viewingCustomer.notes}
                </p>
              </DetailGroup>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setViewingCustomer(null)}
                className={`${buttonClass} border border-slate-200 text-slate-700`}
              >
                Close
              </button>

              {viewingCustomer.isActive && (
                <button
                  type="button"
                  onClick={() => openEditForm(viewingCustomer)}
                  className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
                >
                  <Pencil size={16} />
                  Edit Customer
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation */}
      {deletingCustomer && (
        <Modal
          title="Deactivate Customer"
          onClose={() => !deleting && setDeletingCustomer(null)}
        >
          <div className="space-y-5">
            <div className="flex gap-3 rounded-xl border border-red-100 bg-red-50 p-4">
              <AlertCircle className="shrink-0 text-red-600" size={22} />
              <div>
                <p className="font-semibold text-red-900">Are you sure?</p>
                <p className="mt-1 text-sm text-red-700">
                  You are about to deactivate{" "}
                  <strong>{deletingCustomer.name}</strong>. The customer will be
                  hidden from the active list, but existing invoice records will
                  remain intact.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingCustomer(null)}
                className={`${buttonClass} border border-slate-200 text-slate-700`}
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className={`${buttonClass} bg-red-600 text-white hover:bg-red-700`}
              >
                <Trash2 size={16} />
                {deleting ? "Deactivating..." : "Deactivate"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function StatCard({
  icon,
  title,
  value,
  color,
}: {
  icon: React.ReactNode;
  title: string;
  value: number;
  color: "blue" | "emerald" | "violet";
}) {
  const styles = {
    blue: "bg-blue-50 text-blue-600",
    emerald: "bg-emerald-50 text-emerald-600",
    violet: "bg-violet-50 text-violet-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{title}</p>
        <div className={`rounded-xl p-2.5 ${styles[color]}`}>{icon}</div>
      </div>
      <p className="mt-3 text-3xl font-bold text-slate-900">
        {value.toLocaleString("en-IN")}
      </p>
    </div>
  );
}

function SectionTitle({
  icon,
  title,
}: {
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <div className="flex items-center gap-2 text-blue-700">
      {icon}
      <h3 className="font-semibold text-slate-800">{title}</h3>
    </div>
  );
}

function Divider() {
  return <div className="border-t border-slate-100" />;
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className={labelClass}>
      {label}
      {children}
    </label>
  );
}

function AddressFields({
  address,
  onChange,
  fields,
}: {
  address: Address;
  onChange: (key: keyof Address, value: string) => void;
  fields: { key: keyof Address; label: string }[];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map((field) => (
        <Field key={field.key} label={field.label}>
          <input
            value={address[field.key]}
            maxLength={
              field.key === "pincode" ? 6 : field.key === "stateCode" ? 2 : 200
            }
            onChange={(e) => onChange(field.key, e.target.value)}
            className={inputClass}
          />
        </Field>
      ))}
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        active
          ? "bg-emerald-50 text-emerald-700"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function ActionButton({
  children,
  title,
  onClick,
  danger = false,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`rounded-lg p-2 transition ${
        danger
          ? "text-red-500 hover:bg-red-50"
          : "text-slate-500 hover:bg-blue-50 hover:text-blue-600"
      }`}
    >
      {children}
    </button>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="my-auto w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function DetailGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <div className="grid gap-3 rounded-xl border border-slate-100 p-4 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

function Detail({ label, value }: { label: string; value?: string | number }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-slate-700">
        {value || "—"}
      </p>
    </div>
  );
}
