"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  ShieldCheck,
  Check,
  X,
  Pencil,
  Mail,
  Lock,
  Building2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Tags,
  UserCheck,
  UserX,
  Archive,
  RotateCcw,
} from "lucide-react";
// Client-safe brand normalization. Do not import server-side Mongoose helpers here.
function normalizeBrandKey(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en-IN");
}
// ============================================================
// TYPES
// ============================================================

type Salesman = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  assignedBrands: string[];
  createdAt: string;
  isArchived?: boolean;
  archivedAt?: string | null;
};

type BusinessProfile = {
  id: string;
  legalName: string;
  tradeName: string;
};

type ApiResponse = {
  success: boolean;
  message: string;
  availableBrands?: string[];
  salesmen?: Salesman[];
  businessProfile?: BusinessProfile;
  archivedSalesmen?: Salesman[];
};

type FormState = {
  name: string;
  email: string;
  password: string;
  assignedBrands: string[];
};

const INITIAL_FORM: FormState = {
  name: "",
  email: "",
  password: "",
  assignedBrands: [],
};

// ============================================================
// HELPERS
// ============================================================

function formatDate(value: string) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function SalesmenPage() {
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [archivedSalesmen, setArchivedSalesmen] = useState<Salesman[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [businessProfile, setBusinessProfile] =
    useState<BusinessProfile | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);

  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"active" | "archived">("active");

  const [form, setForm] = useState<FormState>(INITIAL_FORM);

  const [editingSalesman, setEditingSalesman] = useState<Salesman | null>(null);

  const [editingBrands, setEditingBrands] = useState<string[]>([]);

  const [editingDetailsSalesman, setEditingDetailsSalesman] =
    useState<Salesman | null>(null);
  const [editDetails, setEditDetails] = useState({ name: "", email: "" });

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  //

  const normalizedAvailableBrands = useMemo(() => {
    const uniqueBrands = new Map<string, string>();

    for (const brand of availableBrands) {
      const normalized = brand.normalize("NFKC").trim().replace(/\s+/g, " ");

      const key = normalizeBrandKey(normalized);

      if (key && !uniqueBrands.has(key)) {
        uniqueBrands.set(key, normalized);
      }
    }

    return Array.from(uniqueBrands.values());
  }, [availableBrands]);

  // ==========================================================
  // FETCH ADMIN SALESMEN AND BRANDS
  // ==========================================================

  const fetchSalesmen = useCallback(async () => {
    try {
      setLoading(true);

      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to fetch salesman data.");
      }

      setSalesmen(data.salesmen || []);
      setArchivedSalesmen(data.archivedSalesmen || []);
      setAvailableBrands(data.availableBrands || []);
      setBusinessProfile(data.businessProfile || null);
    } catch (error) {
      setNotice({
        type: "error",
        message:
          error instanceof Error ? error.message : "Something went wrong.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSalesmen();
  }, [fetchSalesmen]);

  // ==========================================================
  // NOTIFICATION
  // ==========================================================

  function showNotice(type: "success" | "error", message: string) {
    setNotice({ type, message });
  }

  // ==========================================================
  // BRAND SELECTION — CREATE FORM
  // ==========================================================

  function toggleCreateBrand(brand: string) {
    setForm((previous) => ({
      ...previous,
      assignedBrands: previous.assignedBrands.some(
        (item) => normalizeBrandKey(item) === normalizeBrandKey(brand)
      )
        ? previous.assignedBrands.filter(
            (item) => normalizeBrandKey(item) !== normalizeBrandKey(brand)
          )
        : [...previous.assignedBrands, brand],
    }));
  }

  function selectAllCreateBrands() {
    setForm((previous) => ({
      ...previous,
      assignedBrands: [...normalizedAvailableBrands],
    }));
  }

  function clearCreateBrands() {
    setForm((previous) => ({
      ...previous,
      assignedBrands: [],
    }));
  }

  // ==========================================================
  // CREATE SALESMAN
  // ==========================================================

  async function handleCreateSalesman(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (form.assignedBrands.length === 0) {
      showNotice("error", "Please assign at least one brand to this salesman.");
      return;
    }

    try {
      setSaving(true);
      setNotice(null);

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
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to create salesman.");
      }

      setForm(INITIAL_FORM);
      setShowCreateForm(false);

      showNotice("success", data.message || "Salesman created successfully.");

      await fetchSalesmen();
    } catch (error) {
      showNotice(
        "error",
        error instanceof Error ? error.message : "Unable to create salesman."
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // OPEN BRAND EDITOR
  // ==========================================================

  function openBrandEditor(salesman: Salesman) {
    setEditingSalesman(salesman);
    setEditingBrands(
      normalizedAvailableBrands.filter((brand) =>
        salesman.assignedBrands.some(
          (assigned) => normalizeBrandKey(assigned) === normalizeBrandKey(brand)
        )
      )
    );
  }

  function closeBrandEditor() {
    if (saving) return;

    setEditingSalesman(null);
    setEditingBrands([]);
  }

  function toggleEditingBrand(brand: string) {
    const key = normalizeBrandKey(brand);

    setEditingBrands((previous) => {
      const alreadySelected = previous.some(
        (item) => normalizeBrandKey(item) === key
      );

      if (alreadySelected) {
        return previous.filter((item) => normalizeBrandKey(item) !== key);
      }

      const canonicalBrand = normalizedAvailableBrands.find(
        (item) => normalizeBrandKey(item) === key
      );

      return canonicalBrand ? [...previous, canonicalBrand] : previous;
    });
  }

  // ==========================================================
  // SAVE BRAND ASSIGNMENT
  // ==========================================================

  async function saveBrandAssignment() {
    if (!editingSalesman) return;

    try {
      setSaving(true);
      setNotice(null);

      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          salesmanId: editingSalesman.id,
          assignedBrands: editingBrands,
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update brand assignment.");
      }

      setEditingSalesman(null);
      setEditingBrands([]);

      showNotice(
        "success",
        data.message || "Brand assignment updated successfully."
      );

      await fetchSalesmen();
    } catch (error) {
      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Unable to update brand assignment."
      );
    } finally {
      setSaving(false);
    }
  }

  function openDetailsEditor(salesman: Salesman) {
    setEditingDetailsSalesman(salesman);
    setEditDetails({
      name: salesman.name,
      email: salesman.email,
    });
  }

  function closeDetailsEditor() {
    if (saving) return;

    setEditingDetailsSalesman(null);
    setEditDetails({ name: "", email: "" });
  }

  async function handleUpdateSalesman(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDetailsSalesman) return;

    const name = editDetails.name.trim();
    const email = editDetails.email.trim().toLowerCase();

    if (name.length < 2) {
      showNotice("error", "Name must contain at least 2 characters.");
      return;
    }

    try {
      setSaving(true);
      setNotice(null);

      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          salesmanId: editingDetailsSalesman.id,
          name,
          email,
        }),
      });

      const data: ApiResponse = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update salesman details.");
      }

      setEditingDetailsSalesman(null);
      setEditDetails({ name: "", email: "" });
      showNotice(
        "success",
        data.message || "Salesman details updated successfully."
      );
      await fetchSalesmen();
    } catch (error) {
      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : "Unable to update salesman details."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleSalesmanStatus(salesman: Salesman) {
    const nextStatus = !salesman.isActive;
    const actionText = nextStatus ? "activate" : "deactivate";

    if (
      !window.confirm(
        `Are you sure you want to ${actionText} ${salesman.name}?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setNotice(null);

      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "status",
          salesmanId: salesman.id,
          isActive: nextStatus,
        }),
      });

      const data: ApiResponse = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Unable to ${actionText} salesman.`);
      }

      showNotice(
        "success",
        data.message ||
          `Salesman ${nextStatus ? "activated" : "deactivated"} successfully.`
      );
      await fetchSalesmen();
    } catch (error) {
      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : `Unable to ${actionText} salesman.`
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================

  async function handleArchiveRestoreSalesman(
    salesman: Salesman,
    action: "archive" | "restore"
  ) {
    const isArchive = action === "archive";
    const actionText = isArchive ? "archive" : "restore";

    const confirmMessage = isArchive
      ? `Are you sure you want to archive ${salesman.name}? They will no longer be able to access their account.`
      : `Are you sure you want to restore ${salesman.name}? Their account will remain inactive until you activate it.`;

    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      setSaving(true);
      setNotice(null);

      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          salesmanId: salesman.id,
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || `Unable to ${actionText} salesman.`);
      }

      showNotice(
        "success",
        data.message ||
          `Salesman ${isArchive ? "archived" : "restored"} successfully.`
      );

      await fetchSalesmen();
    } catch (error) {
      showNotice(
        "error",
        error instanceof Error
          ? error.message
          : `Unable to ${actionText} salesman.`
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // SEARCH
  // ==========================================================

  const filteredSalesmen = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return salesmen;

    return salesmen.filter((salesman) => {
      return (
        salesman.name.toLowerCase().includes(query) ||
        salesman.email.toLowerCase().includes(query) ||
        salesman.assignedBrands.some((brand) =>
          brand.toLowerCase().includes(query)
        )
      );
    });
  }, [salesmen, search]);

  const filteredArchivedSalesmen = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return archivedSalesmen;

    return archivedSalesmen.filter((salesman) => {
      return (
        salesman.name.toLowerCase().includes(query) ||
        salesman.email.toLowerCase().includes(query) ||
        salesman.assignedBrands.some((brand) =>
          brand.toLowerCase().includes(query)
        )
      );
    });
  }, [archivedSalesmen, search]);

  const activeCount = salesmen.filter((salesman) => salesman.isActive).length;

  const assignedCount = salesmen.filter(
    (salesman) => salesman.assignedBrands.length > 0
  ).length;

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-10">
      {/* PAGE HEADER */}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-600">
            <ShieldCheck size={16} />
            Admin Management
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Salesman Management
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage salesman accounts and control brand-wise stock access.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void fetchSalesmen()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCreateForm((previous) => !previous);
              setNotice(null);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            {showCreateForm ? <X size={17} /> : <UserPlus size={17} />}
            {showCreateForm ? "Close Form" : "Add Salesman"}
          </button>
        </div>
      </div>

      {/* NOTICE */}

      {notice && (
        <div
          role="alert"
          aria-live="assertive"
          className={`fixed right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-md items-start gap-3 rounded-xl border p-4 shadow-2xl ${
            notice.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
          ) : (
            <AlertCircle size={20} className="mt-0.5 shrink-0" />
          )}

          <p className="flex-1 text-sm font-medium">{notice.message}</p>

          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* BUSINESS PROFILE */}

      {businessProfile && (
        <div className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <Building2 size={21} />
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-blue-600">
              Active Business Profile
            </p>

            <p className="truncate text-sm font-bold text-slate-900">
              {businessProfile.tradeName || businessProfile.legalName}
            </p>
          </div>
        </div>
      )}

      {/* STATISTICS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Total Salesmen
              </p>

              <p className="mt-2 text-3xl font-bold text-slate-900">
                {salesmen.length + archivedSalesmen.length}
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Users size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Active Salesmen
              </p>

              <p className="mt-2 text-3xl font-bold text-emerald-600">
                {activeCount}
              </p>
            </div>

            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
              <UserCheck size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">
                Brand Assigned
              </p>

              <p className="mt-2 text-3xl font-bold text-violet-600">
                {assignedCount}
              </p>
            </div>

            <div className="rounded-xl bg-violet-50 p-3 text-violet-600">
              <Tags size={23} />
            </div>
          </div>
        </div>
      </div>

      {/* CREATE SALESMAN FORM */}

      {showCreateForm && (
        <form
          onSubmit={handleCreateSalesman}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6">
            <h2 className="text-lg font-bold text-slate-900">
              Create New Salesman
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Create an account and assign permitted product brands.
            </p>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            {/* BASIC DETAILS */}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label
                  htmlFor="salesman-name"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Full Name
                </label>

                <div className="relative">
                  <Users
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    id="salesman-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    value={form.name}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Enter salesman name"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="salesman-email"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Email Address
                </label>

                <div className="relative">
                  <Mail
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    id="salesman-email"
                    type="email"
                    required
                    maxLength={254}
                    autoComplete="email"
                    value={form.email}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        email: event.target.value,
                      }))
                    }
                    placeholder="salesman@example.com"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="salesman-password"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Initial Password
                </label>

                <div className="relative">
                  <Lock
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    id="salesman-password"
                    type="password"
                    required
                    minLength={12}
                    maxLength={72}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        password: event.target.value,
                      }))
                    }
                    placeholder="Minimum 12 characters"
                    className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                  />
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  Password must include uppercase, lowercase, number and special
                  character.
                </p>
              </div>
            </div>

            {/* BRAND ASSIGNMENT */}

            <div className="border-t border-slate-100 pt-5">
              <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Tags size={17} className="text-blue-600" />
                    Assign Product Brands
                    <span className="text-red-500">*</span>
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    Salesman can only view stock from selected brands.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={selectAllCreateBrands}
                    disabled={normalizedAvailableBrands.length === 0}
                    className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                  >
                    Select All
                  </button>

                  <button
                    type="button"
                    onClick={clearCreateBrands}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {availableBrands.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  No active product brands are available. Add a branded Billing
                  Product first.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {normalizedAvailableBrands.map((brand) => {
                    const selected = form.assignedBrands.some(
                      (item) =>
                        normalizeBrandKey(item) === normalizeBrandKey(brand)
                    );

                    return (
                      <label
                        key={brand}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${
                          selected
                            ? "border-blue-400 bg-blue-50"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleCreateBrand(brand)}
                          className="h-4 w-4 accent-blue-600"
                        />

                        <span className="flex-1 text-sm font-semibold text-slate-800">
                          {brand}
                        </span>

                        {selected && (
                          <Check size={17} className="text-blue-600" />
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              <p className="mt-3 text-xs font-medium text-slate-500">
                {form.assignedBrands.length} of{" "}
                {normalizedAvailableBrands.length} brands selected
              </p>
            </div>

            {/* SUBMIT */}

            <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-100 pt-5 sm:flex-row">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowCreateForm(false);
                  setForm(INITIAL_FORM);
                }}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={
                  saving ||
                  normalizedAvailableBrands.length === 0 ||
                  form.assignedBrands.length === 0
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <UserPlus size={17} />
                )}

                {saving ? "Creating..." : "Create Salesman"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* SALESMAN LIST */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Salesman Accounts
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Manage active accounts and restore archived salesmen.
              </p>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, email or brand..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
              />
            </div>
          </div>

          <div
            className="mt-5 flex flex-wrap gap-2"
            role="tablist"
            aria-label="Salesman account status"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "active"}
              onClick={() => setActiveTab("active")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === "active"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Users size={16} />
              Active Salesmen
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  activeTab === "active"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {salesmen.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "archived"}
              onClick={() => setActiveTab("archived")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === "archived"
                  ? "bg-slate-800 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Archive size={16} />
              Archived Salesmen
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  activeTab === "archived"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {archivedSalesmen.length}
              </span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3">
            <Loader2 size={30} className="animate-spin text-blue-600" />
            <p className="text-sm text-slate-500">
              Loading salesman records...
            </p>
          </div>
        ) : activeTab === "active" ? (
          filteredSalesmen.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
              <div className="mb-4 rounded-2xl bg-slate-100 p-4 text-slate-400">
                <Users size={32} />
              </div>
              <h3 className="font-bold text-slate-800">
                {salesmen.length === 0
                  ? "No Salesmen Found"
                  : "No Matching Salesmen"}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {salesmen.length === 0
                  ? "Create your first salesman account to manage brand-wise stock access."
                  : "Try another search term."}
              </p>
              {salesmen.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreateForm(true)}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <UserPlus size={16} />
                  Add First Salesman
                </button>
              )}
            </div>
          ) : (
            <>
              {/* ACTIVE SALESMEN DESKTOP TABLE */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] text-left">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-6 py-4 font-semibold">Salesman</th>
                      <th className="px-6 py-4 font-semibold">
                        Assigned Brands
                      </th>
                      <th className="px-6 py-4 font-semibold">Status</th>
                      <th className="px-6 py-4 font-semibold">Created</th>
                      <th className="px-6 py-4 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSalesmen.map((salesman) => (
                      <tr
                        key={salesman.id}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 font-bold text-blue-700">
                              {salesman.name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">
                                {salesman.name}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {salesman.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="max-w-xs px-6 py-5">
                          {salesman.assignedBrands.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {salesman.assignedBrands.map((brand) => (
                                <span
                                  key={brand}
                                  className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                                >
                                  {brand}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-amber-600">
                              No brands assigned
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-5">
                          {salesman.isActive ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 size={13} /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
                              <UserX size={13} /> Inactive
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-5 text-sm text-slate-500">
                          {formatDate(salesman.createdAt)}
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openDetailsEditor(salesman)}
                              disabled={saving}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openBrandEditor(salesman)}
                              disabled={saving}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
                            >
                              <Tags size={14} /> Brands
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleSalesmanStatus(salesman)
                              }
                              disabled={saving}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${salesman.isActive ? "border-red-200 text-red-700 hover:bg-red-50" : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`}
                            >
                              {salesman.isActive ? (
                                <UserX size={14} />
                              ) : (
                                <UserCheck size={14} />
                              )}
                              {salesman.isActive ? "Deactivate" : "Activate"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleArchiveRestoreSalesman(
                                  salesman,
                                  "archive"
                                )
                              }
                              disabled={saving}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 disabled:opacity-50"
                            >
                              <Archive size={14} /> Archive
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ACTIVE SALESMEN MOBILE CARDS */}
              <div className="space-y-3 p-4 md:hidden">
                {filteredSalesmen.map((salesman) => (
                  <div
                    key={salesman.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 font-bold text-blue-700">
                          {salesman.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {salesman.name}
                          </p>
                          <p className="break-all text-xs text-slate-500">
                            {salesman.email}
                          </p>
                        </div>
                      </div>
                      {salesman.isActive ? (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                          Active
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                          Inactive
                        </span>
                      )}
                    </div>
                    <div className="mt-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Assigned Brands
                      </p>
                      {salesman.assignedBrands.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {salesman.assignedBrands.map((brand) => (
                            <span
                              key={brand}
                              className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                            >
                              {brand}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs font-medium text-amber-600">
                          No brands assigned
                        </p>
                      )}
                    </div>
                    <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3">
                      <span className="text-xs text-slate-400">
                        Created: {formatDate(salesman.createdAt)}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openDetailsEditor(salesman)}
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openBrandEditor(salesman)}
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 disabled:opacity-50"
                        >
                          <Tags size={14} /> Brands
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleSalesmanStatus(salesman)
                          }
                          disabled={saving}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${salesman.isActive ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}
                        >
                          {salesman.isActive ? (
                            <UserX size={14} />
                          ) : (
                            <UserCheck size={14} />
                          )}
                          {salesman.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleArchiveRestoreSalesman(
                              salesman,
                              "archive"
                            )
                          }
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 disabled:opacity-50"
                        >
                          <Archive size={14} /> Archive
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )
        ) : filteredArchivedSalesmen.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
            <div className="mb-4 rounded-2xl bg-slate-100 p-4 text-slate-400">
              <Archive size={32} />
            </div>
            <h3 className="font-bold text-slate-800">
              {archivedSalesmen.length === 0
                ? "No Archived Salesmen"
                : "No Matching Archived Salesmen"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {archivedSalesmen.length === 0
                ? "Salesmen you archive will appear here. You can restore them anytime."
                : "Try another search term."}
            </p>
          </div>
        ) : (
          <>
            {/* ARCHIVED SALESMEN DESKTOP TABLE */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[650px] text-left">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Salesman</th>
                    <th className="px-6 py-4 font-semibold">Archive Date</th>
                    <th className="px-6 py-4 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredArchivedSalesmen.map((salesman) => (
                    <tr
                      key={salesman.id}
                      className="transition hover:bg-slate-50/70"
                    >
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-600">
                            {salesman.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">
                              {salesman.name}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {salesman.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5 text-sm text-slate-500">
                        {formatDate(salesman.archivedAt || "")}
                      </td>
                      <td className="px-6 py-5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void handleArchiveRestoreSalesman(
                              salesman,
                              "restore"
                            )
                          }
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
                        >
                          <RotateCcw size={14} /> Restore
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ARCHIVED SALESMEN MOBILE CARDS */}
            <div className="space-y-3 p-4 md:hidden">
              {filteredArchivedSalesmen.map((salesman) => (
                <div
                  key={salesman.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-600">
                      {salesman.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {salesman.name}
                      </p>
                      <p className="break-all text-xs text-slate-500">
                        {salesman.email}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3">
                    <span className="text-xs text-slate-500">
                      Archived: {formatDate(salesman.archivedAt || "")}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleArchiveRestoreSalesman(salesman, "restore")
                      }
                      disabled={saving}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-700 disabled:opacity-50"
                    >
                      <RotateCcw size={15} /> Restore Salesman
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* EDIT SALESMAN DETAILS MODAL */}

      {editingDetailsSalesman && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetailsEditor();
          }}
        >
          <form
            onSubmit={handleUpdateSalesman}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-salesman-title"
            className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-5 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="edit-salesman-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Edit Salesman Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Update name and email address.
                </p>
              </div>
              <button
                type="button"
                onClick={closeDetailsEditor}
                disabled={saving}
                aria-label="Close edit details"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <div>
              <label
                htmlFor="edit-salesman-name"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Full Name
              </label>
              <input
                id="edit-salesman-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                autoComplete="name"
                value={editDetails.name}
                onChange={(event) =>
                  setEditDetails((previous) => ({
                    ...previous,
                    name: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
              />
            </div>

            <div>
              <label
                htmlFor="edit-salesman-email"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Email Address
              </label>
              <input
                id="edit-salesman-email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={editDetails.email}
                onChange={(event) =>
                  setEditDetails((previous) => ({
                    ...previous,
                    email: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
              />
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeDetailsEditor}
                disabled={saving}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  saving ||
                  editDetails.name.trim().length < 2 ||
                  !editDetails.email.trim()
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Check size={16} />
                )}
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT BRAND ASSIGNMENT MODAL */}

      {editingSalesman && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeBrandEditor();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-brand-title"
            className="my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-100 p-5">
              <div>
                <h2
                  id="edit-brand-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Edit Brand Assignment
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {editingSalesman.name}
                </p>
              </div>

              <button
                type="button"
                onClick={closeBrandEditor}
                disabled={saving}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 space-y-5 overflow-y-auto p-5">
              <div className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                Only selected brands will be visible to this salesman in the
                stock portal.
              </div>

              <div className="flex justify-between gap-2">
                <span className="text-sm font-semibold text-slate-700">
                  Available Brands
                </span>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingBrands([...normalizedAvailableBrands])
                    }
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Select All
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditingBrands([])}
                    className="text-xs font-semibold text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="max-h-64 space-y-2 overflow-y-auto">
                {normalizedAvailableBrands.map((brand) => {
                  const selected = editingBrands.some(
                    (item) =>
                      normalizeBrandKey(item) === normalizeBrandKey(brand)
                  );

                  return (
                    <label
                      key={brand}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                        selected
                          ? "border-blue-400 bg-blue-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleEditingBrand(brand)}
                        className="h-4 w-4 accent-blue-600"
                      />

                      <span className="flex-1 text-sm font-semibold text-slate-800">
                        {brand}
                      </span>

                      {selected && (
                        <Check size={17} className="text-blue-600" />
                      )}
                    </label>
                  );
                })}
              </div>

              <p className="text-xs text-slate-500">
                {editingBrands.length} of {normalizedAvailableBrands.length}{" "}
                brands selected
              </p>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeBrandEditor}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={saveBrandAssignment}
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Check size={16} />
                  )}

                  {saving ? "Saving..." : "Save Assignment"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

