"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Pencil,
  RefreshCw,
  UserRound,
  Building2,
  Phone,
  Mail,
  MapPin,
  FileText,
  CreditCard,
  Wallet,
} from "lucide-react";

type Address = {
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  district?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  country?: string;
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  customerType: string;
  gstin?: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  billingAddress?: Address;
  shippingAddress?: Address;
  sameAsBilling?: boolean;
  openingBalance?: number;
  balanceType?: string;
  creditLimit?: number;
  notes?: string;
  businessProfileId?:
    | string
    | {
        _id: string;
        legalName?: string;
        tradeName?: string;
      };
  createdAt?: string;
  updatedAt?: string;
};

export default function CustomerDetailsPage() {
  const params = useParams();
  const id = params.id as string;

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchCustomer() {
      try {
        setLoading(true);
        setError("");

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
          throw new Error(
            customerResult.message || "Unable to fetch customer."
          );
        }

        const customerData = customerResult.data as Customer;
        setCustomer(customerData);

        if (profileResponse.ok && profileResult.success) {
          const profiles: {
            _id: string;
            legalName?: string;
            tradeName?: string;
          }[] = Array.isArray(profileResult.data) ? profileResult.data : [];

          const profileId =
            typeof customerData.businessProfileId === "object"
              ? customerData.businessProfileId?._id
              : customerData.businessProfileId;

          const profile = profiles.find(
            (item) => String(item._id) === String(profileId)
          );

          setBusinessName(
            profile?.tradeName ||
              profile?.legalName ||
              (typeof customerData.businessProfileId === "object"
                ? customerData.businessProfileId?.tradeName ||
                  customerData.businessProfileId?.legalName
                : "") ||
              "Business Profile"
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load customer details."
        );
      } finally {
        setLoading(false);
      }
    }

    if (id) fetchCustomer();
  }, [id]);

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 px-4 text-center text-sm text-slate-500 sm:min-h-72">
        <RefreshCw size={18} className="animate-spin" />
        Loading customer details...
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="mx-auto w-full max-w-4xl rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-6">
        <p className="font-semibold text-red-700">
          {error || "Customer not found."}
        </p>
        <Link
          href="/admin/distributor/billing-customers"
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-600"
        >
          <ArrowLeft size={16} />
          Back to Customers
        </Link>
      </div>
    );
  }

  const billing = customer.billingAddress || {};
  const shipping = customer.shippingAddress || {};

  const formatAddress = (address: Address) => {
    return [
      address.addressLine1,
      address.addressLine2,
      address.city,
      address.district,
      address.state,
      address.pincode,
      address.country,
    ]
      .filter(Boolean)
      .join(", ");
  };

  const createdDate = customer.createdAt
    ? new Date(customer.createdAt).toLocaleDateString("en-IN")
    : "—";

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6 lg:px-6">
      {/* Header */}
      <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 items-start gap-2 sm:gap-3">
          <Link
            href="/admin/distributor/billing-customers"
            aria-label="Back to customers"
            className="mt-1 inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
          >
            <ArrowLeft size={19} />
          </Link>

          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 sm:text-xs">
              GST Billing / Customers / Details
            </p>
            <h1 className="mt-1 break-words text-xl font-bold leading-tight text-slate-900 sm:text-2xl lg:text-3xl">
              Customer Details
            </h1>
            <p className="mt-1 text-sm leading-5 text-slate-500">
              Complete customer profile and account information.
            </p>
          </div>
        </div>

        <Link
          href={`/admin/distributor/billing-customers/${customer._id}/edit`}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 sm:w-auto sm:px-5"
        >
          <Pencil size={17} />
          Edit Customer
        </Link>
      </div>

      {/* Customer Profile */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 sm:h-16 sm:w-16 sm:rounded-2xl">
              <UserRound size={32} />
            </div>

            <div className="min-w-0">
              <h2 className="break-words text-lg font-bold text-slate-900 sm:text-xl">
                {customer.customerName}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {customer.businessName || "Individual Customer"}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    customer.customerType === "REGISTERED"
                      ? "bg-green-50 text-green-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {customer.customerType === "REGISTERED"
                    ? "GST Registered"
                    : "Unregistered"}
                </span>

                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                  Active Customer
                </span>
              </div>
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-slate-50 p-3 sm:p-4">
            <p className="text-xs text-slate-500">Customer ID</p>
            <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-800">
              {customer._id}
            </p>
          </div>
        </div>
      </section>

      {/* Account Summary */}
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3 sm:gap-4">
        <SummaryCard
          icon={<Wallet size={21} />}
          title="Opening Balance"
          value={`₹${Number(customer.openingBalance || 0).toFixed(2)}`}
          description={
            customer.balanceType === "PAYABLE" ? "Payable" : "Receivable"
          }
        />

        <SummaryCard
          icon={<CreditCard size={21} />}
          title="Credit Limit"
          value={`₹${Number(customer.creditLimit || 0).toFixed(2)}`}
          description="Customer credit limit"
        />

        <SummaryCard
          icon={<Building2 size={21} />}
          title="Business Profile"
          value={businessName || "—"}
          description="Linked business"
        />
      </div>

      {/* Basic Information */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <SectionTitle
          icon={<UserRound size={19} />}
          title="Basic Information"
        />

        <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:mt-5 lg:grid-cols-3 sm:gap-5">
          <Info label="Customer Name" value={customer.customerName} />
          <Info label="Business Name" value={customer.businessName} />
          <Info label="Customer Type" value={customer.customerType} />
          <Info label="GSTIN" value={customer.gstin} />
          <Info label="Customer ID" value={customer._id} />
          <Info label="Created Date" value={createdDate} />
        </div>
      </section>

      {/* Contact Information */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <SectionTitle icon={<Phone size={19} />} title="Contact Information" />

        <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:mt-5 lg:grid-cols-3 sm:gap-5">
          <Info
            label="Mobile Number"
            value={customer.phone}
            icon={<Phone size={15} />}
          />
          <Info
            label="Alternate Mobile"
            value={customer.alternatePhone}
            icon={<Phone size={15} />}
          />
          <Info
            label="Email Address"
            value={customer.email}
            icon={<Mail size={15} />}
          />
        </div>
      </section>

      {/* Addresses */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 sm:gap-5">
        <AddressCard
          title="Billing Address"
          address={billing}
          formatAddress={formatAddress}
        />

        <AddressCard
          title="Shipping Address"
          address={shipping}
          formatAddress={formatAddress}
          sameAsBilling={customer.sameAsBilling}
        />
      </div>

      {/* Account Details */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <SectionTitle icon={<FileText size={19} />} title="Account Details" />

        <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:mt-5 lg:grid-cols-3 sm:gap-5">
          <Info
            label="Opening Balance"
            value={`₹${Number(customer.openingBalance || 0).toFixed(2)}`}
          />
          <Info
            label="Balance Type"
            value={customer.balanceType || "RECEIVABLE"}
          />
          <Info
            label="Credit Limit"
            value={`₹${Number(customer.creditLimit || 0).toFixed(2)}`}
          />
        </div>

        {customer.notes && (
          <div className="mt-6 rounded-xl bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase text-slate-500">Notes</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
              {customer.notes}
            </p>
          </div>
        )}
      </section>

      {/* Footer */}
      <div className="flex flex-col-reverse gap-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between sm:gap-3">
        <Link
          href="/admin/distributor/billing-customers"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 min-[420px]:w-auto min-[420px]:px-5"
        >
          <ArrowLeft size={16} />
          Back to Customers
        </Link>

        <Link
          href={`/admin/distributor/billing-customers/${customer._id}/edit`}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-700 min-[420px]:w-auto min-[420px]:px-5"
        >
          <Pencil size={16} />
          Edit
        </Link>
      </div>
    </main>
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
    <div className="flex min-w-0 items-center gap-2 border-b border-slate-100 pb-3 sm:pb-4">
      <span className="text-blue-600">{icon}</span>
      <h2 className="min-w-0 break-words font-bold text-slate-900">{title}</h2>
    </div>
  );
}

function Info({
  label,
  value,
  icon,
}: {
  label: string;
  value?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <div className="mt-1 flex min-w-0 items-start gap-2 text-sm font-semibold text-slate-800">
        {icon && <span className="shrink-0 text-slate-400">{icon}</span>}
        <span className="break-all">{value || "—"}</span>
      </div>
    </div>
  );
}

function SummaryCard({
  icon,
  title,
  value,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  description: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 break-words text-sm text-slate-500">{title}</p>
        <span className="text-blue-600">{icon}</span>
      </div>
      <p className="mt-3 break-words text-lg font-bold text-slate-900 sm:text-xl">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-400">{description}</p>
    </div>
  );
}

function AddressCard({
  title,
  address,
  formatAddress,
  sameAsBilling,
}: {
  title: string;
  address: Address;
  formatAddress: (address: Address) => string;
  sameAsBilling?: boolean;
}) {
  const fullAddress = formatAddress(address);

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <SectionTitle icon={<MapPin size={19} />} title={title} />

      {sameAsBilling && (
        <p className="mt-4 text-xs font-semibold text-blue-600">
          Same as billing address
        </p>
      )}

      <p className="mt-4 break-words whitespace-pre-wrap text-sm leading-7 text-slate-700">
        {fullAddress || "Address not provided"}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 min-[380px]:grid-cols-2 sm:gap-4">
        <Info label="State Code" value={address.stateCode} />
        <Info label="Pincode" value={address.pincode} />
      </div>
    </section>
  );
}
