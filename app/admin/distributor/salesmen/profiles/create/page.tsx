"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  UserPlus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Building2,
} from "lucide-react";
import ImageUploader from "@/components/admin/ImageUploader";

type FormState = {
  name: string;
  email: string;
  password: string;
  mobile: string;
  photo: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  employeeId: string;
  joiningDate: string;
  emergencyContact: string;
  remarks: string;
  assignedBrands: string[];
};

const INITIAL_FORM: FormState = {
  name: "",
  email: "",
  password: "",
  mobile: "",
  photo: "",
  address: "",
  city: "",
  state: "",
  pinCode: "",
  employeeId: "",
  joiningDate: "",
  emergencyContact: "",
  remarks: "",
  assignedBrands: [],
};

export default function CreateSalesmanProfilePage() {
  const router = useRouter();

  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [brands, setBrands] = useState<string[]>([]);
  const [loadingBrands, setLoadingBrands] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadBrands() {
      try {
        const response = await fetch("/api/admin/distributor/salesmen", {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load brands.");
        }

        setBrands(
          Array.isArray(result.availableBrands) ? result.availableBrands : []
        );
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(err instanceof Error ? err.message : "Unable to load brands.");
      } finally {
        if (!controller.signal.aborted) setLoadingBrands(false);
      }
    }

    void loadBrands();

    return () => controller.abort();
  }, []);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function toggleBrand(brand: string) {
    setForm((previous) => ({
      ...previous,
      assignedBrands: previous.assignedBrands.includes(brand)
        ? previous.assignedBrands.filter((item) => item !== brand)
        : [...previous.assignedBrands, brand],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (form.assignedBrands.length === 0) {
      setError("Please assign at least one brand.");
      return;
    }

    const mobile = form.mobile.trim();

    if (!mobile || !/^[0-9+\-\s()]{7,20}$/.test(mobile)) {
      setError("Please enter a valid mobile number.");
      return;
    }

    if (form.pinCode && !/^[0-9]{6}$/.test(form.pinCode)) {
      setError("PIN Code must contain exactly 6 digits.");
      return;
    }

    if (
      form.emergencyContact &&
      !/^[0-9+\-\s()]{7,20}$/.test(form.emergencyContact)
    ) {
      setError("Please enter a valid emergency contact.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          assignedBrands: form.assignedBrands,
          profile: {
            mobile,
            photo: form.photo,
            address: form.address,
            city: form.city,
            state: form.state,
            pinCode: form.pinCode,
            employeeId: form.employeeId,
            joiningDate: form.joiningDate,
            emergencyContact: form.emergencyContact,
            remarks: form.remarks,
          },
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create salesman.");
      }

      setSuccess("Salesman account and profile created successfully.");
      setForm(INITIAL_FORM);

      setTimeout(() => {
        router.push("/admin/distributor/salesmen/profiles");
      }, 800);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "mb-1.5 block text-sm font-medium text-slate-700";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6 pb-10">
        <div>
          <Link
            href="/admin/distributor/salesmen/profiles"
            className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            <ArrowLeft size={16} />
            Back to Profiles
          </Link>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Create Salesman Profile
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create a new salesman account with complete employee details.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Account Details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 font-semibold text-slate-900">
              <UserPlus size={19} className="text-blue-600" />
              Login Account Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Full Name *</label>
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="Enter full name"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Email Address *</label>
                <input
                  required
                  type="email"
                  maxLength={254}
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="employee@example.com"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Login Password *</label>
                <input
                  required
                  type="password"
                  minLength={12}
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  placeholder="Minimum 12 characters"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-slate-400">
                  Must include uppercase, lowercase, number and special
                  character.
                </p>
              </div>
            </div>
          </section>

          {/* Personal Details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-5 font-semibold text-slate-900">
              Personal & Contact Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Mobile Number *</label>
                <input
                  required
                  type="tel"
                  maxLength={20}
                  value={form.mobile}
                  onChange={(e) => updateField("mobile", e.target.value)}
                  placeholder="Mobile number"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <ImageUploader
                  label="Salesman Profile Photo"
                  value={form.photo}
                  onChange={(url) => updateField("photo", url)}
                  disabled={saving}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Address</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  placeholder="Complete residential address"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>City</label>
                <input
                  maxLength={100}
                  value={form.city}
                  onChange={(e) => updateField("city", e.target.value)}
                  placeholder="City"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>State</label>
                <input
                  maxLength={100}
                  value={form.state}
                  onChange={(e) => updateField("state", e.target.value)}
                  placeholder="State"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>PIN Code</label>
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={form.pinCode}
                  onChange={(e) => updateField("pinCode", e.target.value)}
                  placeholder="6-digit PIN"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Emergency Contact</label>
                <input
                  type="tel"
                  maxLength={20}
                  value={form.emergencyContact}
                  onChange={(e) =>
                    updateField("emergencyContact", e.target.value)
                  }
                  placeholder="Emergency contact number"
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* Employment Details */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 font-semibold text-slate-900">
              <Building2 size={19} className="text-blue-600" />
              Employment Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Employee ID</label>
                <input
                  maxLength={50}
                  value={form.employeeId}
                  onChange={(e) => updateField("employeeId", e.target.value)}
                  placeholder="e.g. EMP-001"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Joining Date</label>
                <input
                  type="date"
                  value={form.joiningDate}
                  onChange={(e) => updateField("joiningDate", e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Remarks / Notes</label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={form.remarks}
                  onChange={(e) => updateField("remarks", e.target.value)}
                  placeholder="Additional employee information..."
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* Brand Assignment */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">
                  Assigned Brands *
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Select the brands this salesman can access.
                </p>
              </div>

              <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                {form.assignedBrands.length} Selected
              </span>
            </div>

            {loadingBrands ? (
              <p className="text-sm text-slate-500">Loading brands...</p>
            ) : brands.length === 0 ? (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                No active product brands found.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {brands.map((brand) => {
                  const selected = form.assignedBrands.includes(brand);

                  return (
                    <label
                      key={brand}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${
                        selected
                          ? "border-blue-300 bg-blue-50 text-blue-800"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleBrand(brand)}
                        className="h-4 w-4 accent-blue-600"
                      />
                      <span className="font-medium">{brand}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </section>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link
              href="/admin/distributor/salesmen/profiles"
              className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={saving || loadingBrands || brands.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <UserPlus size={17} />
                  Create Salesman Profile
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
