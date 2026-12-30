"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MapPin,
  Clock,
  UserRound,
  Search,
  Play,
  Square,
  RefreshCw,
  Phone,
  CheckCircle2,
  AlertCircle,
  Navigation,
  X,
} from "lucide-react";

type Customer = {
  id: string;
  customerName: string;
  businessName?: string;
  phone: string;
  alternatePhone?: string;
  address?: string;
};

type Visit = {
  _id: string;
  customerId: Customer | string;
  visitDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  purpose?: string;
  notes?: string;
  outcome?: string;
  status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  location?: { latitude?: number; longitude?: number; address?: string };
};

type LocationData = { latitude: number; longitude: number; address?: string };

type ApiResult = {
  success?: boolean;
  message?: string;
  customers?: Customer[];
  visits?: Visit[];
  data?: { customers?: Customer[]; visits?: Visit[] } | Customer[] | Visit[];
};

const OUTCOMES = [
  { value: "ORDER_RECEIVED", label: "Order Received" },
  { value: "PAYMENT_COLLECTED", label: "Payment Collected" },
  { value: "FOLLOW_UP", label: "Follow Up Required" },
  { value: "NO_ORDER", label: "No Order" },
  { value: "CUSTOMER_UNAVAILABLE", label: "Customer Unavailable" },
  { value: "OTHER", label: "Other" },
];

async function readApiResponse(response: Response): Promise<ApiResult> {
  const text = await response.text();
  if (!text.trim()) {
    throw new Error(
      `Server returned an empty response (HTTP ${response.status}). Check the API route.`
    );
  }
  try {
    return JSON.parse(text) as ApiResult;
  } catch {
    throw new Error(
      `Server returned an invalid response (HTTP ${response.status}).`
    );
  }
}

function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getCustomerName(customer: Visit["customerId"]) {
  return typeof customer === "object" && customer
    ? customer.customerName || "Customer"
    : "Customer";
}

export default function SalesmanVisitPanel() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null
  );
  const [customerSearch, setCustomerSearch] = useState("");
  const [purpose, setPurpose] = useState("Sales Visit");
  const [notes, setNotes] = useState("");
  const [outcome, setOutcome] = useState("FOLLOW_UP");
  const [activeVisit, setActiveVisit] = useState<Visit | null>(null);
  const [location, setLocation] = useState<LocationData | null>(null);
  const [gpsMessage, setGpsMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      // Both are read operations. Do not send PATCH for visit history.
      const [customerResponse, visitResponse] = await Promise.all([
        fetch("/api/salesman/customers", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        }),
        fetch("/api/salesman/visits", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        }),
      ]);

      const [customerData, visitData] = await Promise.all([
        readApiResponse(customerResponse),
        readApiResponse(visitResponse),
      ]);

      if (!customerResponse.ok || !customerData.success) {
        throw new Error(
          customerData.message ||
            `Unable to load customers (HTTP ${customerResponse.status}).`
        );
      }
      if (!visitResponse.ok || !visitData.success) {
        throw new Error(
          visitData.message ||
            `Unable to load visit history (HTTP ${visitResponse.status}).`
        );
      }

      const customerPayload =
        customerData.customers ??
        (Array.isArray(customerData.data)
          ? customerData.data
          : customerData.data?.customers);

      const visitPayload =
        visitData.visits ??
        (Array.isArray(visitData.data)
          ? visitData.data
          : visitData.data?.visits);
      const customerList = Array.isArray(customerPayload)
        ? (customerPayload as Customer[])
        : [];
      const visitList = Array.isArray(visitPayload)
        ? (visitPayload as Visit[])
        : [];

      setCustomers(customerList);
      setVisits(visitList);
      setActiveVisit(
        visitList.find((visit) => visit.status === "IN_PROGRESS") || null
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load visit data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return customers.slice(0, 20);
    return customers
      .filter((customer) =>
        [
          customer.customerName,
          customer.businessName,
          customer.phone,
          customer.alternatePhone,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query))
      )
      .slice(0, 20);
  }, [customers, customerSearch]);

  function captureLocation() {
    setGpsMessage("");
    if (!navigator.geolocation) {
      setGpsMessage(
        "This browser does not support GPS. You can still check in."
      );
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setGpsLoading(false);
        setGpsMessage("GPS location captured successfully.");
      },
      (geoError) => {
        setLocation(null);
        setGpsLoading(false);
        if (geoError.code === 1)
          setGpsMessage(
            "Location permission denied. You can continue without GPS."
          );
        else if (geoError.code === 2)
          setGpsMessage("Location unavailable. You can continue without GPS.");
        else if (geoError.code === 3)
          setGpsMessage("GPS timed out. Retry or continue without GPS.");
        else
          setGpsMessage(
            "Unable to get location. You can continue without GPS."
          );
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  }

  async function handleCheckIn() {
    if (!selectedCustomer) {
      setError("Please select a customer first.");
      return;
    }
    if (!purpose.trim()) {
      setError("Please select a visit purpose.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");
      // Keep this endpoint until POST/PATCH handlers are added to /api/salesman/visits.
      const response = await fetch("/api/admin/distributor/salesmen/visits", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          purpose: purpose.trim(),
          notes: notes.trim(),
          location, // null is valid: GPS is optional
        }),
      });
      const data = await readApiResponse(response);
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to check in.");

      setSuccess(data.message || "Visit check-in successful.");
      setSelectedCustomer(null);
      setCustomerSearch("");
      setPurpose("Sales Visit");
      setNotes("");
      setLocation(null);
      setGpsMessage("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check in.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCheckOut() {
    if (!activeVisit) return;
    try {
      setSaving(true);
      setError("");
      setSuccess("");
      const response = await fetch("/api/admin/distributor/salesmen/visits", {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          visitId: activeVisit._id,
          outcome,
          notes: notes.trim(),
        }),
      });
      const data = await readApiResponse(response);
      if (!response.ok || !data.success)
        throw new Error(data.message || "Unable to complete visit.");

      setSuccess(data.message || "Visit completed successfully.");
      setNotes("");
      setOutcome("FOLLOW_UP");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check out.");
    } finally {
      setSaving(false);
    }
  }

  const todayVisits = visits.filter((visit) => {
    const date = new Date(visit.visitDate);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toDateString() === new Date().toDateString()
    );
  });
  const completedVisits = todayVisits.filter(
    (visit) => visit.status === "COMPLETED"
  ).length;

  return (
    <section className="salesman-visit-panel w-full min-w-0 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-800">
            Field Operations
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            Customer Visits
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage daily customer visits, check-ins and follow-ups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />{" "}
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            Today&apos;s Visits
          </p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-950">
            {todayVisits.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Completed</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-600">
            {completedVisits}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">Visit Status</p>
          <p className="mt-2 text-lg font-extrabold text-blue-700">
            {activeVisit ? "In Progress" : "Ready"}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
            className="rounded-md p-1 hover:bg-red-100"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{success}</span>
          <button
            type="button"
            onClick={() => setSuccess("")}
            aria-label="Dismiss success"
            className="rounded-md p-1 hover:bg-emerald-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {activeVisit ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                VISIT IN PROGRESS
              </span>
              <h2 className="mt-3 text-lg font-extrabold text-slate-950">
                {getCustomerName(activeVisit.customerId)}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Check-in: {formatTime(activeVisit.checkInAt)}
              </p>
            </div>
            <Clock className="text-blue-600" size={28} />
          </div>
          <div className="mt-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="visit-outcome"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Visit Outcome
              </label>
              <select
                id="visit-outcome"
                value={outcome}
                onChange={(event) => setOutcome(event.target.value)}
                className="visit-form-control visit-form-select min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              >
                {OUTCOMES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="checkout-notes"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Visit Notes
              </label>
              <input
                id="checkout-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
                placeholder="Enter visit result or remarks..."
                className="visit-form-control min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base font-medium text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCheckOut()}
            disabled={saving}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50 sm:w-auto"
          >
            <Square size={17} />{" "}
            {saving ? "Saving..." : "Check-out & Complete Visit"}
          </button>
        </div>
      ) : (
        <div className="relative z-0 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex min-w-0 items-center gap-3">
            <div className="rounded-xl bg-blue-100 p-3 text-blue-700">
              <MapPin size={22} />
            </div>
            <div>
              <h2 className="font-extrabold text-slate-950">
                Start Customer Visit
              </h2>
              <p className="text-xs text-slate-500">
                Select a customer and check in.
              </p>
            </div>
          </div>

          <label
            htmlFor="customer-search"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Search Customer
          </label>
          <div className="relative z-20 min-w-0">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              id="customer-search"
              value={customerSearch}
              autoComplete="off"
              onChange={(event) => {
                setCustomerSearch(event.target.value);
                setSelectedCustomer(null);
              }}
              placeholder="Search by customer name, shop or mobile..."
              className="visit-form-control min-h-12 w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-base font-medium text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            />
          </div>

          {customerSearch.trim() && !selectedCustomer && (
            <div className="relative z-30 mt-2 max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl">
              {filteredCustomers.length ? (
                filteredCustomers.map((customer) => (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => {
                      setSelectedCustomer(customer);
                      setCustomerSearch(customer.customerName);
                    }}
                    className="flex min-h-14 w-full items-start gap-3 border-b border-slate-100 p-3 text-left last:border-0 hover:bg-blue-50"
                  >
                    <UserRound
                      size={18}
                      className="mt-1 shrink-0 text-slate-400"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-slate-900">
                        {customer.customerName}
                      </span>
                      <span className="mt-0.5 block break-words text-xs text-slate-500">
                        {customer.businessName || "Individual Customer"} ·{" "}
                        {customer.phone}
                      </span>
                    </span>
                  </button>
                ))
              ) : (
                <p className="p-4 text-sm text-slate-500">
                  No matching customers found.
                </p>
              )}
            </div>
          )}

          {selectedCustomer && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-extrabold text-slate-950">
                    {selectedCustomer.customerName}
                  </p>
                  {selectedCustomer.businessName && (
                    <p className="mt-1 break-words text-sm text-slate-600">
                      {selectedCustomer.businessName}
                    </p>
                  )}
                  <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                    <Phone size={14} className="shrink-0" />
                    {selectedCustomer.phone}
                  </p>
                  {selectedCustomer.address && (
                    <p className="mt-1 break-words text-xs leading-relaxed text-slate-500">
                      {selectedCustomer.address}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomer(null);
                    setCustomerSearch("");
                  }}
                  className="shrink-0 text-xs font-bold text-red-600"
                >
                  Change
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="visit-purpose"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Visit Purpose
              </label>
              <select
                id="visit-purpose"
                value={purpose}
                onChange={(event) => setPurpose(event.target.value)}
                className="visit-form-control visit-form-select min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base font-medium text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              >
                <option value="Sales Visit">Sales Visit</option>
                <option value="Order Collection">Order Collection</option>
                <option value="Payment Collection">Payment Collection</option>
                <option value="Product Promotion">Product Promotion</option>
                <option value="Follow Up">Follow Up</option>
                <option value="Complaint Resolution">
                  Complaint Resolution
                </option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="visit-notes"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Visit Notes
              </label>
              <input
                id="visit-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
                placeholder="Optional notes..."
                className="visit-form-control min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-base font-medium text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={captureLocation}
              disabled={gpsLoading}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Navigation size={17} />
              {gpsLoading
                ? "Capturing GPS..."
                : location
                  ? "GPS Captured"
                  : "Capture GPS Location"}
            </button>
            {location && (
              <button
                type="button"
                onClick={() => {
                  setLocation(null);
                  setGpsMessage(
                    "GPS removed. Check-in will continue without GPS."
                  );
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Remove GPS
              </button>
            )}
          </div>
          {gpsMessage && (
            <p
              className={`mt-2 text-xs ${location ? "text-emerald-700" : "text-amber-700"}`}
            >
              {gpsMessage}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleCheckIn()}
            disabled={saving || !selectedCustomer}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3.5 font-bold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <Play size={17} />
            {saving ? "Starting Visit..." : "Check-in & Start Visit"}
          </button>
          <p className="mt-2 text-xs text-slate-500">
            GPS is optional. You can start a visit even if location access is
            unavailable.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-slate-950">
              Recent Visit History
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Your latest customer visits.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {visits.length} Visits
          </span>
        </div>
        {loading ? (
          <div className="space-y-3 py-2">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-16 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : visits.length === 0 ? (
          <div className="py-8 text-center">
            <MapPin size={30} className="mx-auto text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-700">
              No visits recorded yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Your visits will appear here after check-in.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visits.slice(0, 10).map((visit) => (
              <article
                key={visit._id}
                className="flex flex-col gap-2 rounded-xl border border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-bold text-slate-900">
                    {getCustomerName(visit.customerId)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDate(visit.visitDate)} ·{" "}
                    {formatTime(visit.checkInAt)} –{" "}
                    {formatTime(visit.checkOutAt)}
                  </p>
                  {visit.purpose && (
                    <p className="mt-1 text-xs text-slate-500">
                      {visit.purpose}
                    </p>
                  )}
                </div>
                <span
                  className={`w-fit shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                    visit.status === "COMPLETED"
                      ? "bg-emerald-100 text-emerald-700"
                      : visit.status === "IN_PROGRESS"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {visit.status.replaceAll("_", " ")}
                </span>
              </article>
            ))}
          </div>
        )}
      </div>

      <style jsx global>{`
        .salesman-visit-panel {
          min-width: 0;
          color: #0f172a;
          color-scheme: light;
        }

        .salesman-visit-panel input,
        .salesman-visit-panel select,
        .salesman-visit-panel textarea {
          box-sizing: border-box;
          width: 100%;
          max-width: 100%;
          min-width: 0;
          background-color: #ffffff !important;
          color: #0f172a !important;
          border-color: #cbd5e1;
          font: inherit;
          font-size: 16px;
          line-height: 1.4;
          -webkit-text-fill-color: #0f172a;
          color-scheme: light;
        }

        .salesman-visit-panel input::placeholder,
        .salesman-visit-panel textarea::placeholder {
          color: #94a3b8 !important;
          opacity: 1;
          -webkit-text-fill-color: #94a3b8;
        }

        .salesman-visit-panel select {
          appearance: auto;
          cursor: pointer;
        }

        .salesman-visit-panel select option {
          background: #ffffff !important;
          color: #0f172a !important;
        }

        .salesman-visit-panel input:focus-visible,
        .salesman-visit-panel select:focus-visible,
        .salesman-visit-panel textarea:focus-visible,
        .salesman-visit-panel button:focus-visible {
          outline: 2px solid #2563eb;
          outline-offset: 2px;
        }

        .salesman-visit-panel input:disabled,
        .salesman-visit-panel select:disabled,
        .salesman-visit-panel textarea:disabled {
          background-color: #f1f5f9 !important;
          color: #64748b !important;
          cursor: not-allowed;
          opacity: 1;
        }

        @media (max-width: 639px) {
          .salesman-visit-panel input,
          .salesman-visit-panel select,
          .salesman-visit-panel textarea {
            min-height: 48px;
            font-size: 16px !important;
          }

          .salesman-visit-panel button {
            min-height: 44px;
            touch-action: manipulation;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .salesman-visit-panel *,
          .salesman-visit-panel *::before,
          .salesman-visit-panel *::after {
            scroll-behavior: auto !important;
            animation-duration: 0.01ms !important;
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>
    </section>
  );
}
