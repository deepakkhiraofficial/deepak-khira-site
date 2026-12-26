"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  UserRound,
  Building2,
  Phone,
  Mail,
  MapPin,
  BriefcaseBusiness,
  CalendarDays,
  ShieldCheck,
  Camera,
  Save,
  X,
  Loader2,
  RefreshCw,
  Hash,
  FileText,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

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
  role: string;
  profile: Profile;
  assignedBrandCount: number;
};

type BusinessProfile = {
  id: string;
  legalName: string;
  tradeName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
};

type ApiResponse = {
  success?: boolean;
  message?: string;
  user?: Salesman;
  businessProfile?: BusinessProfile;
  photo?: string;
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

async function readJson(response: Response): Promise<ApiResponse> {
  try {
    return (await response.json()) as ApiResponse;
  } catch {
    return {
      success: false,
      message: "Invalid server response.",
    };
  }
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  icon: Icon,
  maxLength,
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  type?: string;
  icon?: typeof UserRound;
  maxLength?: number;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-sm font-semibold text-slate-700">
        {label}
      </span>

      <div className="relative">
        {Icon && (
          <Icon
            size={17}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
        )}

        <input
          type={type}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          readOnly={!onChange}
          className={`w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 ${
            Icon ? "pl-11" : ""
          } ${
            !onChange ? "cursor-not-allowed bg-slate-50 text-slate-600" : ""
          }`}
        />
      </div>
    </label>
  );
}

function SectionTitle({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof UserRound;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
        <Icon size={19} />
      </div>

      <div className="min-w-0">
        <h2 className="font-bold text-slate-900">{title}</h2>
        <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function InfoItem({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: string;
  icon: typeof UserRound;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5">
      <div className="mt-0.5 text-slate-400">
        <Icon size={17} />
      </div>

      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="mt-1 break-words text-sm font-semibold text-slate-800">
          {value?.trim() || "Not available"}
        </p>
      </div>
    </div>
  );
}

export default function SalesmanProfilePage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<Salesman | null>(null);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);

  const [form, setForm] = useState({
    name: "",
    ...EMPTY_PROFILE,
  });

  const [originalForm, setOriginalForm] = useState({
    name: "",
    ...EMPTY_PROFILE,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/salesman/profile", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });

      const data = await readJson(response);

      if (!response.ok || !data.success || !data.user) {
        throw new Error(data.message || "Unable to load profile.");
      }

      const loadedForm = {
        name: data.user.name || "",
        ...EMPTY_PROFILE,
        ...(data.user.profile || {}),
      };

      setUser(data.user);
      setBusiness(data.businessProfile || null);
      setForm(loadedForm);
      setOriginalForm(loadedForm);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const updateField = (key: string, value: string) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSuccess("");
    setError("");
  };

  const cancelEditing = () => {
    setForm(originalForm);
    setEditing(false);
    setError("");
    setSuccess("");
  };

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/salesman/profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: form.name,
          mobile: form.mobile,
          address: form.address,
          city: form.city,
          state: form.state,
          pinCode: form.pinCode,
          joiningDate: form.joiningDate,
          employeeId: form.employeeId,
          emergencyContact: form.emergencyContact,
          remarks: form.remarks,
        }),
      });

      const data = await readJson(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save profile.");
      }

      await loadProfile();
      setEditing(false);
      setSuccess("Your profile has been updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    // Allow selecting the same image again.
    event.target.value = "";

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Only JPG, PNG and WEBP images are allowed.");
      return;
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError("Profile photo must be smaller than 5 MB.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    setUploading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/salesman/profile-photo", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });

      const data = await readJson(response);

      if (!response.ok || !data.success || !data.photo) {
        throw new Error(data.message || "Photo upload failed.");
      }

      setForm((previous) => ({
        ...previous,
        photo: data.photo || "",
      }));

      setOriginalForm((previous) => ({
        ...previous,
        photo: data.photo || "",
      }));

      setUser((previous) =>
        previous
          ? {
              ...previous,
              profile: {
                ...previous.profile,
                photo: data.photo || "",
              },
            }
          : previous
      );

      setSuccess("Profile photo updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto animate-spin text-blue-600" size={34} />
          <p className="mt-3 text-sm font-medium text-slate-500">
            Loading your profile...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl p-5 sm:p-8">
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6">
          <AlertCircle className="mb-3 text-red-600" size={28} />
          <h2 className="font-bold text-red-900">Unable to load profile</h2>
          <p className="mt-2 text-sm text-red-700">
            {error || "Please try again."}
          </p>

          <button
            type="button"
            onClick={() => void loadProfile()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
          >
            <RefreshCw size={16} />
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const initials = form.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <main className="min-h-screen bg-slate-50/80 px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Page heading */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600">
              <UserRound size={14} />
              Salesman Portal
            </div>

            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              My Profile
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage your personal and employment information.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
            <ShieldCheck size={15} />
            Verified Account
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <p>{success}</p>
          </div>
        )}

        {/* Profile hero */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="h-24 bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 sm:h-32" />

          <div className="px-4 pb-5 sm:px-7">
            <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex min-w-0 items-end gap-4">
                <div className="relative shrink-0">
                  <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-blue-100 text-2xl font-extrabold text-blue-700 shadow-sm sm:h-28 sm:w-28">
                    {form.photo ? (
                      <img
                        src={form.photo}
                        alt="Salesman profile"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials || <UserRound size={38} />
                    )}
                  </div>

                  <button
                    type="button"
                    title="Change profile photo"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-md transition hover:bg-blue-700 disabled:opacity-60"
                  >
                    {uploading ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Camera size={16} />
                    )}
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadPhoto}
                    className="hidden"
                  />
                </div>

                <div className="min-w-0 pb-1">
                  <h2 className="break-words text-lg font-extrabold text-slate-900 sm:text-xl">
                    {user.name}
                  </h2>

                  <p className="mt-1 break-all text-xs text-slate-500 sm:text-sm">
                    {user.email}
                  </p>

                  <span className="mt-2 inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    Salesman
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 sm:pb-1">
                {!editing ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(true);
                      setError("");
                      setSuccess("");
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 sm:w-auto"
                  >
                    <UserRound size={16} />
                    Edit Profile
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={cancelEditing}
                      disabled={saving}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:flex-none"
                    >
                      <X size={16} />
                      Cancel
                    </button>

                    <button
                      type="submit"
                      form="salesman-profile-form"
                      disabled={saving || uploading}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
                    >
                      {saving ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Save size={16} />
                      )}
                      {saving ? "Saving..." : "Save Changes"}
                    </button>
                  </>
                )}
              </div>
            </div>

            <p className="mt-5 text-xs text-slate-400">
              JPG, PNG or WEBP · Maximum 5 MB · Select the camera icon to change
              your photo.
            </p>
          </div>
        </section>

        <form
          id="salesman-profile-form"
          onSubmit={saveProfile}
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3"
        >
          {/* Personal and employment information */}
          <div className="space-y-6 lg:col-span-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <SectionTitle
                icon={UserRound}
                title="Personal Information"
                description="Your basic contact and personal details."
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  label="Full Name"
                  value={form.name}
                  onChange={
                    editing ? (value) => updateField("name", value) : undefined
                  }
                  placeholder="Enter your full name"
                  icon={UserRound}
                  maxLength={80}
                />

                <InputField
                  label="Email Address"
                  value={user.email}
                  icon={Mail}
                />

                <InputField
                  label="Mobile Number"
                  value={form.mobile}
                  onChange={
                    editing
                      ? (value) => updateField("mobile", value)
                      : undefined
                  }
                  placeholder="Enter mobile number"
                  icon={Phone}
                  maxLength={20}
                />

                <InputField
                  label="Emergency Contact"
                  value={form.emergencyContact}
                  onChange={
                    editing
                      ? (value) => updateField("emergencyContact", value)
                      : undefined
                  }
                  placeholder="Emergency phone number"
                  icon={Phone}
                  maxLength={20}
                />

                <div className="sm:col-span-2">
                  <InputField
                    label="Address"
                    value={form.address}
                    onChange={
                      editing
                        ? (value) => updateField("address", value)
                        : undefined
                    }
                    placeholder="House number, street and locality"
                    icon={MapPin}
                    maxLength={250}
                  />
                </div>

                <InputField
                  label="City"
                  value={form.city}
                  onChange={
                    editing ? (value) => updateField("city", value) : undefined
                  }
                  placeholder="Enter city"
                  maxLength={80}
                />

                <InputField
                  label="State"
                  value={form.state}
                  onChange={
                    editing ? (value) => updateField("state", value) : undefined
                  }
                  placeholder="Enter state"
                  maxLength={80}
                />

                <InputField
                  label="PIN Code"
                  value={form.pinCode}
                  onChange={
                    editing
                      ? (value) => updateField("pinCode", value)
                      : undefined
                  }
                  placeholder="6-digit PIN code"
                  icon={Hash}
                  maxLength={6}
                />
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <SectionTitle
                icon={BriefcaseBusiness}
                title="Employment Information"
                description="Your employee and joining information."
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InputField
                  label="Employee ID"
                  value={form.employeeId}
                  onChange={
                    editing
                      ? (value) => updateField("employeeId", value)
                      : undefined
                  }
                  placeholder="Employee ID"
                  icon={Hash}
                  maxLength={40}
                />

                <InputField
                  label="Joining Date"
                  value={form.joiningDate}
                  onChange={
                    editing
                      ? (value) => updateField("joiningDate", value)
                      : undefined
                  }
                  type="date"
                  icon={CalendarDays}
                />

                <div className="sm:col-span-2">
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700">
                      Additional Remarks
                    </span>

                    <textarea
                      value={form.remarks}
                      onChange={(event) =>
                        updateField("remarks", event.target.value)
                      }
                      readOnly={!editing}
                      maxLength={500}
                      rows={4}
                      placeholder="Additional information..."
                      className={`w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 ${
                        !editing ? "cursor-not-allowed bg-slate-50" : "bg-white"
                      }`}
                    />

                    <span className="mt-1 block text-right text-xs text-slate-400">
                      {form.remarks.length}/500
                    </span>
                  </label>
                </div>
              </div>
            </section>

            {editing && (
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Discard Changes
                </button>

                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <Save size={17} />
                  )}
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            )}
          </div>

          {/* Read-only business details */}
          <aside className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 size={19} className="text-blue-600" />
                  <h2 className="font-bold text-slate-900">Business Details</h2>
                </div>

                <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Read only
                </span>
              </div>

              {business ? (
                <div className="space-y-3">
                  <InfoItem
                    label="Legal / Firm Name"
                    value={business.legalName}
                    icon={Building2}
                  />

                  <InfoItem
                    label="Trade Name"
                    value={business.tradeName}
                    icon={BriefcaseBusiness}
                  />

                  <InfoItem
                    label="Business Phone"
                    value={business.phone}
                    icon={Phone}
                  />

                  <InfoItem
                    label="Business Email"
                    value={business.email}
                    icon={Mail}
                  />

                  <InfoItem
                    label="Address"
                    value={[
                      business.address,
                      business.city,
                      business.district,
                      business.state,
                      business.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    icon={MapPin}
                  />
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Business details are unavailable.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <SectionTitle
                icon={ShieldCheck}
                title="Account Information"
                description="Your assigned account details."
              />

              <div className="space-y-3">
                <InfoItem
                  label="Account Role"
                  value="Salesman"
                  icon={UserRound}
                />

                <InfoItem
                  label="Assigned Brands"
                  value={`${user.assignedBrandCount} assigned ${
                    user.assignedBrandCount === 1 ? "brand" : "brands"
                  }`}
                  icon={BriefcaseBusiness}
                />

                <InfoItem label="Account ID" value={user.id} icon={Hash} />
              </div>

              <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3">
                <div className="flex items-start gap-2">
                  <ShieldCheck
                    size={17}
                    className="mt-0.5 shrink-0 text-blue-600"
                  />
                  <p className="text-xs leading-5 text-blue-800">
                    Your business assignment and brand permissions are managed
                    by your administrator. You cannot change them here.
                  </p>
                </div>
              </div>
            </section>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-slate-700">
                <FileText size={17} />
                <h3 className="text-sm font-bold">Profile Tip</h3>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Keep your mobile number and emergency contact updated so your
                administrator can reach you when needed.
              </p>
            </div>
          </aside>
        </form>

        <div className="pb-5 text-center text-xs text-slate-400">
          Salesman Portal · Profile Management
        </div>
      </div>
    </main>
  );
}
