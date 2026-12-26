"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Save,
  RefreshCw,
  UserRound,
  Mail,
  Phone,
  MapPin,
  CalendarDays,
  BriefcaseBusiness,
  ShieldCheck,
  ImagePlus,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Eye,
  X,
} from "lucide-react";

import ImageUploader from "@/components/admin/ImageUploader";

type Profile = {
  mobile: string;
  photo: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  joiningDate: string;
  employeeId: string;
  emergencyContact: string;
  remarks: string;
};

type Salesman = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isArchived?: boolean;
  assignedBrands: string[];
  profile?: Partial<Profile>;
};

type ApiResponse = {
  success: boolean;
  message: string;
  salesmen?: Salesman[];
  availableBrands?: string[];
  salesman?: Salesman;
};

const EMPTY_PROFILE: Profile = {
  mobile: "",
  photo: "",
  address: "",
  city: "",
  state: "",
  pinCode: "",
  joiningDate: "",
  employeeId: "",
  emergencyContact: "",
  remarks: "",
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const labelClass = "mb-2 block text-sm font-semibold text-slate-700";

function toDateInput(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export default function EditSalesmanProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const salesmanId = params.id;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [assignedBrands, setAssignedBrands] = useState<string[]>([]);

  const [imageError, setImageError] = useState(false);

  const [originalData, setOriginalData] = useState("");

  const fetchProfile = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setLoading(true);
        setError("");
        setSuccess("");

        const response = await fetch("/api/admin/distributor/salesmen", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          signal,
        });

        const result: ApiResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load salesman information."
          );
        }

        const salesman = result.salesmen?.find(
          (item) => item.id === salesmanId
        );

        if (!salesman || salesman.isArchived) {
          throw new Error(
            "Salesman not found or this account has been archived."
          );
        }

        const loadedProfile: Profile = {
          mobile: salesman.profile?.mobile || "",
          photo: salesman.profile?.photo || "",
          address: salesman.profile?.address || "",
          city: salesman.profile?.city || "",
          state: salesman.profile?.state || "",
          pinCode: salesman.profile?.pinCode || "",
          joiningDate: toDateInput(salesman.profile?.joiningDate),
          employeeId: salesman.profile?.employeeId || "",
          emergencyContact: salesman.profile?.emergencyContact || "",
          remarks: salesman.profile?.remarks || "",
        };

        const brands = Array.isArray(result.availableBrands)
          ? result.availableBrands
          : [];

        setName(salesman.name);
        setEmail(salesman.email);
        setProfile(loadedProfile);
        setAssignedBrands(salesman.assignedBrands || []);
        setAvailableBrands(brands);

        setOriginalData(
          JSON.stringify({
            name: salesman.name,
            email: salesman.email,
            profile: loadedProfile,
            assignedBrands: salesman.assignedBrands || [],
          })
        );
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [salesmanId]
  );

  useEffect(() => {
    const controller = new AbortController();

    void fetchProfile(controller.signal);

    return () => controller.abort();
  }, [fetchProfile]);

  const updateProfile = (key: keyof Profile, value: string) => {
    setProfile((current) => ({
      ...current,
      [key]: value,
    }));

    setSuccess("");
  };

  const toggleBrand = (brand: string) => {
    setAssignedBrands((current) =>
      current.includes(brand)
        ? current.filter((item) => item !== brand)
        : [...current, brand]
    );

    setSuccess("");
  };

  const completion = useMemo(() => {
    const checks = [
      name.trim(),
      email.trim(),
      profile.mobile.trim(),
      profile.employeeId.trim(),
      profile.address.trim(),
      profile.city.trim(),
      profile.state.trim(),
      profile.pinCode.trim(),
      profile.joiningDate.trim(),
      assignedBrands.length > 0 ? "yes" : "",
    ];

    const completed = checks.filter(Boolean).length;

    return Math.round((completed / checks.length) * 100);
  }, [name, email, profile, assignedBrands]);

  const isDirty = useMemo(() => {
    if (!originalData) return false;

    return (
      originalData !==
      JSON.stringify({
        name,
        email,
        profile,
        assignedBrands,
      })
    );
  }, [originalData, name, email, profile, assignedBrands]);

  const validateForm = () => {
    if (name.trim().length < 2 || name.trim().length > 100) {
      return "Name must be between 2 and 100 characters.";
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return "Please enter a valid email address.";
    }

    const mobile = profile.mobile.trim();

    if (!mobile || !/^[0-9+\-\s()]{7,20}$/.test(mobile)) {
      return "Please enter a valid mobile number.";
    }

    if (
      profile.emergencyContact &&
      !/^[0-9+\-\s()]{7,20}$/.test(profile.emergencyContact)
    ) {
      return "Please enter a valid emergency contact.";
    }

    if (profile.pinCode && !/^[0-9]{6}$/.test(profile.pinCode)) {
      return "PIN Code must contain exactly 6 digits.";
    }


    if (assignedBrands.length === 0) {
      return "Please assign at least one brand to this salesman.";
    }

    return "";
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSaving(true);

      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "profile-update",
          salesmanId,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          profile,
          assignedBrands,
        }),
      });

      const result: ApiResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to update salesman profile.");
      }

      setSuccess(result.message || "Salesman profile updated successfully.");

      setOriginalData(
        JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          profile,
          assignedBrands,
        })
      );

      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (
      isDirty &&
      !window.confirm(
        "You have unsaved changes. Are you sure you want to leave?"
      )
    ) {
      return;
    }

    router.push("/admin/distributor/salesmen/profiles");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 text-sm text-slate-500">
          <RefreshCw size={28} className="animate-spin text-blue-600" />
          Loading salesman profile...
        </div>
      </div>
    );
  }

  if (error && !originalData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
          <AlertCircle size={30} className="text-red-600" />

          <h2 className="mt-4 text-lg font-bold text-slate-900">
            Unable to load profile
          </h2>

          <p className="mt-2 text-sm text-red-600">{error}</p>

          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={() => void fetchProfile()}
              className="flex-1 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Try Again
            </button>

            <Link
              href="/admin/distributor/salesmen/profiles"
              className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-center text-sm font-semibold text-slate-700"
            >
              Go Back
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-3 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6 pb-12">
        {/* HEADER */}

        <div>
          <Link
            href="/admin/distributor/salesmen/profiles"
            className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-800"
          >
            <ArrowLeft size={16} />
            Back to Employee Directory
          </Link>

          <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="text-sm text-slate-500">
                Distributor Management / Salesman Profiles / Edit
              </div>

              <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
                Edit Salesman Profile
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                Update employee information and brand assignments.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                form="edit-salesman-form"
                disabled={saving || !isDirty}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <RefreshCw size={17} className="animate-spin" />
                ) : (
                  <Save size={17} />
                )}
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>

        {/* PROFILE SUMMARY */}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-blue-50 text-xl font-bold text-blue-700">
                {profile.photo && !imageError ? (
                  <img
                    src={profile.photo}
                    alt={name}
                    className="h-full w-full object-cover"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  getInitials(name || "S")
                )}
              </div>

              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-slate-900">
                  {name || "Salesman"}
                </h2>

                <p className="mt-1 truncate text-sm text-slate-500">{email}</p>

                <div className="mt-2 flex flex-wrap gap-2">
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {profile.employeeId || "Employee ID not assigned"}
                  </span>

                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    <ShieldCheck size={12} />
                    Account Profile
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full sm:max-w-xs">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-slate-600">
                  Profile Completion
                </span>

                <span className="font-bold text-blue-700">{completion}%</span>
              </div>

              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{ width: `${completion}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* NOTIFICATIONS */}

        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <XCircle size={19} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            <p>{success}</p>
          </div>
        )}

        {/* FORM */}

        <form
          id="edit-salesman-form"
          onSubmit={handleSubmit}
          className="space-y-6"
        >
          {/* ACCOUNT DETAILS */}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 p-5">
              <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
                <ShieldCheck size={21} />
              </div>

              <div>
                <h2 className="font-bold text-slate-900">
                  Login Account Details
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Basic account information
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Full Name *</label>

                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  required
                  className={inputClass}
                  placeholder="Enter full name"
                />
              </div>

              <div>
                <label className={labelClass}>Email Address *</label>

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  maxLength={254}
                  required
                  className={inputClass}
                  placeholder="employee@example.com"
                />

                <p className="mt-1 text-xs text-slate-400">
                  Updating email also updates the login email.
                </p>
              </div>
            </div>
          </section>

          {/* PERSONAL DETAILS */}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 p-5">
              <div className="rounded-xl bg-violet-50 p-2.5 text-violet-600">
                <UserRound size={21} />
              </div>

              <div>
                <h2 className="font-bold text-slate-900">
                  Personal & Contact Details
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Employee contact and personal information
                </p>
              </div>
            </div>

            <div className="space-y-5 p-5">
              <ImageUploader
                label="Salesman Profile Photo"
                value={profile.photo}
                onChange={(url) => {
                  updateProfile("photo", url);
                  setImageError(false);
                }}
                disabled={saving}
              />

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={profile.mobile}
                    onChange={(e) => updateProfile("mobile", e.target.value)}
                    placeholder="Enter mobile number"
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    Required contact number for the salesman.
                  </p>
                </div>

                <div>
                  <label className={labelClass}>Emergency Contact</label>
                  <input
                    type="tel"
                    maxLength={20}
                    value={profile.emergencyContact}
                    onChange={(e) =>
                      updateProfile("emergencyContact", e.target.value)
                    }
                    placeholder="Emergency contact number"
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>Address</label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={profile.address}
                    onChange={(e) => updateProfile("address", e.target.value)}
                    placeholder="Complete residential address"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>City</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={profile.city}
                    onChange={(e) => updateProfile("city", e.target.value)}
                    placeholder="Enter city"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>State</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={profile.state}
                    onChange={(e) => updateProfile("state", e.target.value)}
                    placeholder="Enter state"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>PIN Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={profile.pinCode}
                    onChange={(e) => updateProfile("pinCode", e.target.value)}
                    placeholder="6-digit PIN Code"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* EMPLOYMENT DETAILS */}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 p-5">
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
                <BriefcaseBusiness size={21} />
              </div>

              <div>
                <h2 className="font-bold text-slate-900">Employment Details</h2>

                <p className="mt-1 text-xs text-slate-500">
                  Employee identification and joining information
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Employee ID</label>

                <input
                  type="text"
                  value={profile.employeeId}
                  onChange={(e) => updateProfile("employeeId", e.target.value)}
                  maxLength={50}
                  className={inputClass}
                  placeholder="e.g. EMP-001"
                />
              </div>

              <div>
                <label className={labelClass}>Joining Date</label>

                <div className="relative">
                  <CalendarDays
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    type="date"
                    value={profile.joiningDate}
                    onChange={(e) =>
                      updateProfile("joiningDate", e.target.value)
                    }
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Remarks / Notes</label>

                <textarea
                  value={profile.remarks}
                  onChange={(e) => updateProfile("remarks", e.target.value)}
                  rows={4}
                  maxLength={1000}
                  className={inputClass}
                  placeholder="Additional employee information..."
                />

                <p className="mt-1 text-right text-xs text-slate-400">
                  {profile.remarks.length}/1000
                </p>
              </div>
            </div>
          </section>

          {/* BRAND ASSIGNMENTS */}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                  <BriefcaseBusiness size={21} />
                </div>

                <div>
                  <h2 className="font-bold text-slate-900">Assigned Brands</h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Select brands this salesman can handle.
                  </p>
                </div>
              </div>

              <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                {assignedBrands.length} Selected
              </span>
            </div>

            <div className="p-5">
              {availableBrands.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  No active product brands are available for assignment.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {availableBrands.map((brand) => {
                    const selected = assignedBrands.includes(brand);

                    return (
                      <label
                        key={brand}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${
                          selected
                            ? "border-blue-300 bg-blue-50"
                            : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleBrand(brand)}
                          className="h-4 w-4 accent-blue-600"
                        />

                        <span
                          className={`text-sm font-semibold ${
                            selected ? "text-blue-800" : "text-slate-700"
                          }`}
                        >
                          {brand}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {assignedBrands.some(
                (brand) => !availableBrands.includes(brand)
              ) && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  Some previously assigned brands are no longer available among
                  active products. Remove unavailable assignments or contact the
                  administrator.
                </div>
              )}
            </div>
          </section>

          {/* FORM ACTIONS */}

          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleCancel}
              disabled={saving}
              className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || !isDirty}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <RefreshCw size={17} className="animate-spin" />
              ) : (
                <Save size={17} />
              )}

              {saving ? "Saving Profile..." : "Save Changes"}
            </button>
          </div>
        </form>

        {/* SECURITY NOTE */}

        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs leading-5 text-slate-500">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600" />

          <p>
            Updating this profile does not change the salesman password, login
            security settings, archive status or account activation. Password
            management remains separate.
          </p>
        </div>
      </div>
    </div>
  );
}
