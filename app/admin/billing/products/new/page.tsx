"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Barcode,
  Boxes,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Globe2,
  IndianRupee,
  Info,
  Loader2,
  Package,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Tag,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  gstin: string;
  isDefault?: boolean;
  isActive?: boolean;
};

type ProductFilterResponse = {
  filters?: {
    brands?: unknown[];
  };
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

const initialForm = {
  businessProfileId: "",
  name: "",
  brand: "",
  sku: "",
  barcode: "",
  description: "",
  productType: "GOODS",
  hsnSacCode: "",
  category: "",
  size: "",
  unit: "PCS",
  manufacturer: "",
  countryOfOrigin: "India",
  gstRate: "18",
  mrp: "",
  purchasePrice: "",
  sellingPrice: "",
  taxType: "EXCLUSIVE",
  openingStock: "0",
  minimumStockLevel: "0",
  lowStockAlertEnabled: "true",
  tags: "",
};

type ProductForm = typeof initialForm;

type ProductFormDraft = {
  version: 1;
  savedAt: number;
  form: ProductForm;
};

const PRODUCT_FORM_DRAFT_KEY =
  "khiramart:admin:draft:billing-product-create:v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readProductFormDraft(): ProductFormDraft | null {
  try {
    const raw = window.localStorage.getItem(PRODUCT_FORM_DRAFT_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.form)) {
      window.localStorage.removeItem(PRODUCT_FORM_DRAFT_KEY);
      return null;
    }

    const savedAt = Number(parsed.savedAt);
    if (!Number.isFinite(savedAt) || savedAt <= 0) {
      window.localStorage.removeItem(PRODUCT_FORM_DRAFT_KEY);
      return null;
    }

    const restoredForm: ProductForm = { ...initialForm };
    for (const key of Object.keys(initialForm) as Array<keyof ProductForm>) {
      const value = parsed.form[key];
      if (typeof value === "string") {
        restoredForm[key] = value;
      }
    }

    return { version: 1, savedAt, form: restoredForm };
  } catch {
    // Storage may be blocked or contain malformed data. Never block the form.
    return null;
  }
}

function hasProductDraftData(form: ProductForm): boolean {
  return (Object.keys(initialForm) as Array<keyof ProductForm>).some(
    (key) => key !== "businessProfileId" && form[key] !== initialForm[key]
  );
}

function writeProductFormDraft(form: ProductForm): number | null {
  if (!hasProductDraftData(form)) return null;

  const savedAt = Date.now();
  const draft: ProductFormDraft = { version: 1, savedAt, form };
  window.localStorage.setItem(PRODUCT_FORM_DRAFT_KEY, JSON.stringify(draft));
  return savedAt;
}

function removeProductFormDraft(): void {
  try {
    window.localStorage.removeItem(PRODUCT_FORM_DRAFT_KEY);
  } catch {
    // Ignore restricted storage contexts; the product form remains usable.
  }
}

const fieldClass =
  "mt-1.5 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";

const labelClass = "text-sm font-semibold text-slate-700";

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-start gap-3 border-b border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Icon size={19} />
        </div>
        <div className="min-w-0">
          <h2 className="font-bold text-slate-900">{title}</h2>
          <p className="mt-0.5 text-xs leading-5 text-slate-500 sm:text-sm">
            {description}
          </p>
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:gap-5 sm:p-6">
        {children}
      </div>
    </section>
  );
}

function FieldHint({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 text-xs leading-5 text-slate-500">{children}</p>;
}

export default function NewBillingProductPage() {
  const router = useRouter();
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [brandOptions, setBrandOptions] = useState<string[]>([]);
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false);
  const [activeBrandIndex, setActiveBrandIndex] = useState(0);
  const [stockInputError, setStockInputError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [draftInitialized, setDraftInitialized] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftStatus, setDraftStatus] = useState("Preparing auto-save...");
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const brandContainerRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<ProductForm>(form);
  const draftSubmissionSucceededRef = useRef(false);
  formRef.current = form;
  const profileRequestRef = useRef<AbortController | null>(null);
  const brandRequestRef = useRef<AbortController | null>(null);

  const persistDraft = useCallback((nextForm: ProductForm) => {
    try {
      const savedAt = writeProductFormDraft(nextForm);
      if (savedAt) {
        setDraftSavedAt(savedAt);
        setDraftStatus("Draft saved on this device");
      } else {
        removeProductFormDraft();
        setDraftSavedAt(null);
        setDraftStatus("Auto-save is ready");
      }
    } catch {
      setDraftStatus(
        "Browser storage unavailable — keep this page open until saved"
      );
    }
  }, []);

  // Debounced background save covers every form update, including selects.
  useEffect(() => {
    if (!draftInitialized || profilesLoading || loading) return;

    if (!hasProductDraftData(form)) {
      removeProductFormDraft();
      setDraftSavedAt(null);
      return;
    }

    setDraftStatus("Saving draft...");
    const timeoutId = window.setTimeout(() => persistDraft(form), 350);
    return () => window.clearTimeout(timeoutId);
  }, [form, draftInitialized, profilesLoading, loading, persistDraft]);

  // Flush the latest form synchronously when the tab is hidden or closed.
  useEffect(() => {
    if (!draftInitialized) return;

    const flushDraft = () => {
      if (draftSubmissionSucceededRef.current) return;
      persistDraft(formRef.current);
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") flushDraft();
    };

    window.addEventListener("pagehide", flushDraft);
    window.addEventListener("beforeunload", flushDraft);
    document.addEventListener("visibilitychange", flushWhenHidden);

    return () => {
      window.removeEventListener("pagehide", flushDraft);
      window.removeEventListener("beforeunload", flushDraft);
      document.removeEventListener("visibilitychange", flushWhenHidden);
    };
  }, [draftInitialized, persistDraft]);

  const selectedProfile = useMemo(
    () => profiles.find((profile) => profile._id === form.businessProfileId),
    [profiles, form.businessProfileId]
  );

  const filteredBrands = useMemo(() => {
    const query = form.brand.trim().toLocaleLowerCase("en-IN");
    return brandOptions
      .filter((brand) =>
        query ? brand.toLocaleLowerCase("en-IN").includes(query) : true
      )
      .slice(0, 12);
  }, [brandOptions, form.brand]);

  const canUseCustomBrand = useMemo(() => {
    const query = form.brand.trim();
    if (!query) return false;
    return !brandOptions.some(
      (brand) =>
        brand.toLocaleLowerCase("en-IN") === query.toLocaleLowerCase("en-IN")
    );
  }, [brandOptions, form.brand]);

  const updateField = useCallback(
    (field: keyof typeof initialForm, value: string) => {
      const nextForm: ProductForm = { ...formRef.current, [field]: value };
      formRef.current = nextForm;
      setForm(nextForm);
      if (draftInitialized) persistDraft(nextForm);
    },
    [draftInitialized, persistDraft]
  );

  // Load active business profiles and select the default profile when available.
  useEffect(() => {
    const controller = new AbortController();
    profileRequestRef.current = controller;

    const fetchProfiles = async () => {
      try {
        setProfilesLoading(true);
        const response = await fetch("/api/admin/billing/business-profile", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });
        const result = (await response.json()) as ApiResponse<
          BusinessProfile[] | { profiles?: BusinessProfile[] }
        >;

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load business profiles."
          );
        }

        const data = result.data;
        const list = Array.isArray(data)
          ? data
          : data && typeof data === "object" && Array.isArray(data.profiles)
            ? data.profiles
            : [];
        const activeProfiles = list.filter(
          (profile) => profile.isActive !== false
        );

        if (!controller.signal.aborted) {
          setProfiles(activeProfiles);
          const defaultProfile =
            activeProfiles.find((profile) => profile.isDefault) ||
            activeProfiles[0];

          const storedDraft = readProductFormDraft();
          const draftProfile = storedDraft
            ? activeProfiles.find(
                (profile) => profile._id === storedDraft.form.businessProfileId
              )
            : undefined;

          if (storedDraft && draftProfile) {
            const restoredForm: ProductForm = {
              ...storedDraft.form,
              businessProfileId: draftProfile._id,
            };
            formRef.current = restoredForm;
            setForm(restoredForm);
            setDraftRestored(true);
            setDraftSavedAt(storedDraft.savedAt);
            setDraftStatus("Previous draft restored");
          } else {
            if (storedDraft) removeProductFormDraft();
            const freshForm: ProductForm = {
              ...initialForm,
              businessProfileId: defaultProfile?._id || "",
            };
            formRef.current = freshForm;
            setForm(freshForm);
            setDraftRestored(false);
            setDraftSavedAt(null);
            setDraftStatus("Auto-save is ready");
          }

          setDraftInitialized(true);
        }
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError")
          return;
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Unable to load business profiles."
        );
        setDraftStatus(
          "Auto-save will start after business profile verification"
        );
      } finally {
        if (!controller.signal.aborted) setProfilesLoading(false);
      }
    };

    void fetchProfiles();
    return () => {
      controller.abort();
      if (profileRequestRef.current === controller)
        profileRequestRef.current = null;
    };
  }, []);

  // Fetch distinct brand names scoped to the selected business profile.
  useEffect(() => {
    brandRequestRef.current?.abort();
    setBrandOptions([]);
    setBrandsLoading(false);

    if (!form.businessProfileId) return;

    const controller = new AbortController();
    brandRequestRef.current = controller;

    const fetchBrands = async () => {
      try {
        setBrandsLoading(true);
        const params = new URLSearchParams({
          businessProfileId: form.businessProfileId,
          includeFilterOptions: "true",
          page: "1",
          limit: "1",
        });
        const response = await fetch(
          `/api/admin/billing/products?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }
        );
        const result =
          (await response.json()) as ApiResponse<ProductFilterResponse>;

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load existing brands.");
        }

        const brands = Array.isArray(result.data?.filters?.brands)
          ? result.data.filters.brands
              .map((brand) => String(brand ?? "").trim())
              .filter(Boolean)
          : [];

        if (!controller.signal.aborted) {
          const uniqueBrands = Array.from(
            new Map(
              brands.map((brand) => [brand.toLocaleLowerCase("en-IN"), brand])
            ).values()
          ).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
          setBrandOptions(uniqueBrands);
        }
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError")
          return;
        if (!controller.signal.aborted) setBrandOptions([]);
      } finally {
        if (!controller.signal.aborted) setBrandsLoading(false);
      }
    };

    void fetchBrands();
    return () => {
      controller.abort();
      if (brandRequestRef.current === controller)
        brandRequestRef.current = null;
    };
  }, [form.businessProfileId]);

  // Close the autocomplete when the user clicks outside it.
  useEffect(() => {
    if (!brandDropdownOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !brandContainerRef.current?.contains(event.target)
      ) {
        setBrandDropdownOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [brandDropdownOpen]);

  const selectBrand = (brand: string) => {
    updateField("brand", brand.slice(0, 100));
    setBrandDropdownOpen(false);
    setActiveBrandIndex(0);
  };

  const handleBrandKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const optionCount = filteredBrands.length + (canUseCustomBrand ? 1 : 0);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setBrandDropdownOpen(true);
      setActiveBrandIndex((current) =>
        optionCount ? (brandDropdownOpen ? (current + 1) % optionCount : 0) : 0
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setBrandDropdownOpen(true);
      setActiveBrandIndex((current) =>
        optionCount ? (current - 1 + optionCount) % optionCount : 0
      );
    } else if (event.key === "Enter" && brandDropdownOpen && optionCount > 0) {
      event.preventDefault();
      if (activeBrandIndex < filteredBrands.length) {
        selectBrand(filteredBrands[activeBrandIndex]);
      } else {
        selectBrand(form.brand.trim());
      }
    } else if (event.key === "Escape") {
      setBrandDropdownOpen(false);
    }
  };

  const updateStockField = (
    field: "openingStock" | "minimumStockLevel",
    value: string
  ) => {
    if (value === "" || /^\d{0,9}$/.test(value)) {
      updateField(field, value);
      setStockInputError("");
      return;
    }
    setStockInputError(
      "Stock quantity must be a whole number. Decimal values such as 5.6 are not allowed."
    );
  };

  const handleProductTypeChange = (productType: string) => {
    const previous = formRef.current;
    const nextForm: ProductForm = {
      ...previous,
      productType,
      hsnSacCode: "",
      unit: productType === "SERVICE" ? "SERVICE" : "PCS",
      openingStock: productType === "SERVICE" ? "0" : previous.openingStock,
      minimumStockLevel:
        productType === "SERVICE" ? "0" : previous.minimumStockLevel,
    };
    formRef.current = nextForm;
    setForm(nextForm);
    if (draftInitialized) persistDraft(nextForm);
    setStockInputError("");
  };

  const handleDiscardDraft = () => {
    const shouldDiscard = window.confirm(
      "Discard the saved product draft and clear all entered details?"
    );
    if (!shouldDiscard) return;

    removeProductFormDraft();
    const resetForm: ProductForm = {
      ...initialForm,
      businessProfileId: formRef.current.businessProfileId,
    };
    formRef.current = resetForm;
    setForm(resetForm);
    setDraftRestored(false);
    setDraftSavedAt(null);
    setDraftStatus("Draft discarded");
    setStockInputError("");
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    let redirectScheduled = false;
    setError("");
    setSuccess("");

    if (!form.businessProfileId) {
      setError("Please select a Business Profile.");
      return;
    }
    if (!form.name.trim()) {
      setError("Product name is required.");
      return;
    }
    if (form.brand.trim().length > 100) {
      setError("Brand name cannot exceed 100 characters.");
      return;
    }
    if (!/^\d{4,8}$/.test(form.hsnSacCode)) {
      setError("HSN/SAC code must contain 4 to 8 digits.");
      return;
    }
    if (form.productType === "SERVICE" && !/^\d{6}$/.test(form.hsnSacCode)) {
      setError("For services, enter a 6-digit SAC code.");
      return;
    }
    if (
      !/^\d+$/.test(form.openingStock || "0") ||
      !/^\d+$/.test(form.minimumStockLevel || "0")
    ) {
      setError(
        "Opening stock and minimum stock level must be whole numbers. Decimals are not allowed."
      );
      return;
    }

    const openingStock = Number(form.openingStock || 0);
    const minimumStockLevel = Number(form.minimumStockLevel || 0);
    if (
      !Number.isSafeInteger(openingStock) ||
      !Number.isSafeInteger(minimumStockLevel)
    ) {
      setError(
        "Stock values are too large. Please enter a valid whole number."
      );
      return;
    }

    const prices = [form.mrp, form.purchasePrice, form.sellingPrice]
      .filter((value) => value.trim() !== "")
      .map(Number);
    if (prices.some((price) => !Number.isFinite(price) || price < 0)) {
      setError("Please enter valid non-negative prices.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/admin/billing/products", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          brand: form.brand.trim(),
          sku: form.sku.trim(),
          gstRate: Number(form.gstRate),
          mrp: Number(form.mrp || 0),
          purchasePrice: Number(form.purchasePrice || 0),
          sellingPrice: Number(form.sellingPrice || 0),
          openingStock: form.productType === "GOODS" ? openingStock : 0,
          minimumStockLevel:
            form.productType === "GOODS" ? minimumStockLevel : 0,
          lowStockAlertEnabled: form.lowStockAlertEnabled === "true",
          tags: Array.from(
            new Set(
              form.tags
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean)
            )
          ),
        }),
      });

      const result = (await response.json()) as ApiResponse<unknown>;
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to save product.");
      }

      draftSubmissionSucceededRef.current = true;
      removeProductFormDraft();
      setDraftRestored(false);
      setDraftSavedAt(null);
      setDraftStatus("Product saved successfully — draft cleared");
      setSuccess(
        "Product created successfully. Redirecting to product catalogue..."
      );
      redirectScheduled = true;
      window.setTimeout(() => {
        router.push("/admin/distributor/products");
        router.refresh();
      }, 650);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Something went wrong while saving the product."
      );
    } finally {
      // Keep the submit action locked until navigation completes after success.
      if (!redirectScheduled) setLoading(false);
    }
  };

  const inputId = (name: string) => `product-${name}`;

  return (
    <main className="min-h-screen bg-slate-50/80 px-3 py-5 sm:px-5 sm:py-7 lg:px-8">
      <div className="mx-auto w-full max-w-6xl space-y-5 sm:space-y-6">
        {/* Page heading */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Link
              href="/admin/distributor/products"
              aria-label="Back to products"
              className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-500/10"
            >
              <ArrowLeft size={18} />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-blue-700">
                  GST Billing / Inventory
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck size={13} /> Validated product entry
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                Add New Product
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                Create a billing product with its brand, HSN/SAC, GST, pricing
                and opening inventory details.
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm sm:flex">
            <Info size={15} className="text-blue-600" />
            <span>Fields marked * are required</span>
          </div>
        </div>

        <div
          className="flex flex-col gap-2 rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          aria-live="polite"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <Save size={17} className="mt-0.5 shrink-0 text-blue-700" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                {draftRestored
                  ? "Unsaved draft restored"
                  : "Automatic draft saving"}
              </p>
              <p className="mt-0.5 text-xs leading-5 text-slate-600">
                {draftRestored
                  ? "Your previous product details have been recovered. Continue editing or discard this draft."
                  : "Your entered details are saved in this browser and can be recovered after a refresh or browser restart."}
              </p>
              <p className="mt-1 text-[11px] font-medium text-blue-700">
                {draftStatus}
                {draftSavedAt
                  ? ` · ${new Date(draftSavedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                  : ""}
              </p>
            </div>
          </div>
          {(draftRestored || draftSavedAt !== null) && (
            <button
              type="button"
              onClick={handleDiscardDraft}
              disabled={loading}
              className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-800 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Discard Draft
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800 shadow-sm"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p className="min-w-0 leading-6">{error}</p>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="ml-auto rounded-lg p-1 text-red-600 hover:bg-red-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800 shadow-sm"
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <p className="leading-6">{success}</p>
          </div>
        )}

        {profilesLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <Loader2
              className="mx-auto mb-3 animate-spin text-blue-600"
              size={25}
            />
            <p className="text-sm font-semibold text-slate-800">
              Loading business profiles
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Preparing your product workspace...
            </p>
          </div>
        ) : profiles.length === 0 ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-7 text-center shadow-sm sm:p-10">
            <Building2 className="mx-auto mb-3 text-amber-600" size={30} />
            <h2 className="font-bold text-slate-900">
              No active business profile found
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Create or activate a business profile before adding products.
            </p>
            <Link
              href="/admin/gst/business-profiles"
              className="mt-4 inline-flex min-h-10 items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Manage Business Profiles
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
            <SectionCard
              icon={Building2}
              title="Business & Product Identity"
              description="Choose the business account and define the product's basic identity."
            >
              <div className="sm:col-span-2">
                <label
                  htmlFor={inputId("business-profile")}
                  className={labelClass}
                >
                  Business Profile <span className="text-red-500">*</span>
                </label>
                <select
                  id={inputId("business-profile")}
                  className={fieldClass}
                  value={form.businessProfileId}
                  onChange={(event) => {
                    const nextForm: ProductForm = {
                      ...formRef.current,
                      businessProfileId: event.target.value,
                      brand: "",
                    };
                    formRef.current = nextForm;
                    setForm(nextForm);
                    if (draftInitialized) persistDraft(nextForm);
                    setBrandDropdownOpen(false);
                  }}
                  required
                >
                  <option value="">Select business profile</option>
                  {profiles.map((profile) => (
                    <option key={profile._id} value={profile._id}>
                      {profile.tradeName || profile.legalName}
                      {profile.gstin ? ` — ${profile.gstin}` : ""}
                    </option>
                  ))}
                </select>
                {selectedProfile && (
                  <FieldHint>
                    Products will be created under{" "}
                    {selectedProfile.tradeName || selectedProfile.legalName}.
                  </FieldHint>
                )}
              </div>

              <div>
                <label htmlFor={inputId("name")} className={labelClass}>
                  Product Name <span className="text-red-500">*</span>
                </label>
                <input
                  id={inputId("name")}
                  className={fieldClass}
                  value={form.name}
                  onChange={(event) =>
                    updateField("name", event.target.value.slice(0, 200))
                  }
                  placeholder="e.g. Herbal Shampoo 200 ml"
                  maxLength={200}
                  autoComplete="off"
                  required
                />
                <FieldHint>
                  Use a clear name that identifies the product and pack size.
                </FieldHint>
              </div>

              <div ref={brandContainerRef} className="relative min-w-0">
                <label htmlFor={inputId("brand")} className={labelClass}>
                  Brand Name
                </label>
                <div className="relative mt-1.5">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id={inputId("brand")}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={brandDropdownOpen}
                    aria-controls="billing-brand-options"
                    aria-activedescendant={
                      brandDropdownOpen &&
                      activeBrandIndex < filteredBrands.length
                        ? `billing-brand-option-${activeBrandIndex}`
                        : undefined
                    }
                    className="min-h-12 w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-11 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                    value={form.brand}
                    onFocus={() => setBrandDropdownOpen(true)}
                    onClick={() => setBrandDropdownOpen(true)}
                    onChange={(event) => {
                      updateField("brand", event.target.value.slice(0, 100));
                      setBrandDropdownOpen(true);
                      setActiveBrandIndex(0);
                    }}
                    onKeyDown={handleBrandKeyDown}
                    placeholder={
                      brandsLoading
                        ? "Loading saved brands..."
                        : "Search or enter a brand name"
                    }
                    maxLength={100}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    aria-label={
                      brandDropdownOpen
                        ? "Close brand suggestions"
                        : "Open brand suggestions"
                    }
                    onClick={() => setBrandDropdownOpen((open) => !open)}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <ChevronDown
                      size={17}
                      className={
                        brandDropdownOpen
                          ? "rotate-180 transition-transform"
                          : "transition-transform"
                      }
                    />
                  </button>
                </div>

                {brandDropdownOpen && (
                  <div className="absolute z-30 mt-2 max-h-72 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
                    <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        Brand suggestions
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {filteredBrands.length} found
                      </span>
                    </div>
                    <ul
                      id="billing-brand-options"
                      role="listbox"
                      aria-label="Available brands"
                      className="max-h-52 overflow-y-auto p-1.5"
                    >
                      {brandsLoading && (
                        <li className="flex items-center gap-2 px-3 py-3 text-xs text-slate-500">
                          <Loader2 size={14} className="animate-spin" /> Loading
                          brands...
                        </li>
                      )}
                      {!brandsLoading &&
                        filteredBrands.map((brand, index) => (
                          <li
                            key={brand}
                            id={`billing-brand-option-${index}`}
                            role="option"
                            aria-selected={
                              form.brand.toLocaleLowerCase("en-IN") ===
                              brand.toLocaleLowerCase("en-IN")
                            }
                          >
                            <button
                              type="button"
                              onClick={() => selectBrand(brand)}
                              className={`flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${activeBrandIndex === index ? "bg-blue-50 text-blue-800" : "text-slate-700 hover:bg-slate-50"}`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <Tag
                                  size={14}
                                  className="shrink-0 text-slate-400"
                                />
                                <span className="truncate">{brand}</span>
                              </span>
                              {form.brand.toLocaleLowerCase("en-IN") ===
                                brand.toLocaleLowerCase("en-IN") && (
                                <Check
                                  size={15}
                                  className="shrink-0 text-blue-600"
                                />
                              )}
                            </button>
                          </li>
                        ))}
                      {!brandsLoading && filteredBrands.length === 0 && (
                        <li className="px-3 py-3 text-xs text-slate-500">
                          No saved brand matches this search.
                        </li>
                      )}
                    </ul>
                    {canUseCustomBrand && (
                      <div className="border-t border-slate-100 p-1.5">
                        <button
                          type="button"
                          onClick={() => selectBrand(form.brand.trim())}
                          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
                        >
                          <Plus size={16} />
                          <span className="min-w-0 truncate">
                            Use “{form.brand.trim()}” as a new brand
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
                <FieldHint>
                  {brandsLoading
                    ? "Loading brands from the selected business profile..."
                    : "Search existing brands or type a new brand. Suggestions are profile-specific; salesman visibility continues to follow the existing assigned-brand rules."}
                </FieldHint>
              </div>

              <div>
                <label htmlFor={inputId("sku")} className={labelClass}>
                  SKU / Product Code
                </label>
                <input
                  id={inputId("sku")}
                  className={fieldClass}
                  value={form.sku}
                  onChange={(event) =>
                    updateField("sku", event.target.value.slice(0, 100))
                  }
                  placeholder="e.g. KHIRA-SHAMPOO-200"
                  maxLength={100}
                  autoComplete="off"
                />
                <FieldHint>
                  Use a unique internal code to identify stock quickly.
                </FieldHint>
              </div>

              <div>
                <label htmlFor={inputId("barcode")} className={labelClass}>
                  Barcode
                </label>
                <div className="relative">
                  <Barcode
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id={inputId("barcode")}
                    className={`${fieldClass} pl-10`}
                    value={form.barcode}
                    onChange={(event) =>
                      updateField("barcode", event.target.value.slice(0, 100))
                    }
                    placeholder="Scan or enter barcode"
                    maxLength={100}
                    autoComplete="off"
                  />
                </div>
              </div>
            </SectionCard>

            <SectionCard
              icon={Package}
              title="Product Classification & Details"
              description="Set the product type, tax classification, pack information and origin."
            >
              <div>
                <label htmlFor={inputId("product-type")} className={labelClass}>
                  Product Type <span className="text-red-500">*</span>
                </label>
                <select
                  id={inputId("product-type")}
                  className={fieldClass}
                  value={form.productType}
                  onChange={(event) =>
                    handleProductTypeChange(event.target.value)
                  }
                >
                  <option value="GOODS">Goods / Physical Product</option>
                  <option value="SERVICE">Services</option>
                </select>
              </div>

              <div>
                <label htmlFor={inputId("hsn")} className={labelClass}>
                  {form.productType === "SERVICE" ? "SAC Code" : "HSN Code"}{" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  id={inputId("hsn")}
                  className={fieldClass}
                  value={form.hsnSacCode}
                  onChange={(event) =>
                    updateField(
                      "hsnSacCode",
                      event.target.value.replace(/\D/g, "").slice(0, 8)
                    )
                  }
                  placeholder={
                    form.productType === "SERVICE"
                      ? "Enter 6-digit SAC code"
                      : "Enter 4 to 8 digit HSN code"
                  }
                  inputMode="numeric"
                  maxLength={8}
                  required
                />
                <FieldHint>
                  {form.productType === "SERVICE"
                    ? "SAC must contain exactly 6 digits."
                    : "HSN must contain 4 to 8 digits."}
                </FieldHint>
              </div>

              <div>
                <label htmlFor={inputId("category")} className={labelClass}>
                  Category
                </label>
                <input
                  id={inputId("category")}
                  className={fieldClass}
                  value={form.category}
                  onChange={(event) =>
                    updateField("category", event.target.value.slice(0, 100))
                  }
                  placeholder="e.g. Cosmetics, Electronics"
                  maxLength={100}
                />
              </div>

              <div>
                <label htmlFor={inputId("size")} className={labelClass}>
                  Product Size / Pack Size
                </label>
                <input
                  id={inputId("size")}
                  className={fieldClass}
                  value={form.size}
                  onChange={(event) =>
                    updateField("size", event.target.value.slice(0, 100))
                  }
                  placeholder="e.g. 100 ml, 200 g, 1 L"
                  maxLength={100}
                />
              </div>

              <div>
                <label htmlFor={inputId("unit")} className={labelClass}>
                  Stock Unit <span className="text-red-500">*</span>
                </label>
                <select
                  id={inputId("unit")}
                  className={fieldClass}
                  value={form.unit}
                  onChange={(event) => updateField("unit", event.target.value)}
                  disabled={form.productType === "SERVICE"}
                >
                  <option value="PCS">Pieces (PCS)</option>
                  <option value="BOX">Box</option>
                  <option value="KG">Kilogram (KG)</option>
                  <option value="GM">Gram (GM)</option>
                  <option value="LTR">Litre (LTR)</option>
                  <option value="ML">Millilitre (ML)</option>
                  <option value="MTR">Metre (MTR)</option>
                  <option value="SET">Set</option>
                  <option value="SERVICE">Service</option>
                </select>
              </div>

              <div>
                <label htmlFor={inputId("manufacturer")} className={labelClass}>
                  Manufacturer
                </label>
                <input
                  id={inputId("manufacturer")}
                  className={fieldClass}
                  value={form.manufacturer}
                  onChange={(event) =>
                    updateField(
                      "manufacturer",
                      event.target.value.slice(0, 150)
                    )
                  }
                  placeholder="Manufacturer / company name"
                  maxLength={150}
                />
              </div>

              <div>
                <label htmlFor={inputId("origin")} className={labelClass}>
                  Country of Origin
                </label>
                <div className="relative">
                  <Globe2
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id={inputId("origin")}
                    className={`${fieldClass} pl-10`}
                    value={form.countryOfOrigin}
                    onChange={(event) =>
                      updateField(
                        "countryOfOrigin",
                        event.target.value.slice(0, 100)
                      )
                    }
                    placeholder="India"
                    maxLength={100}
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor={inputId("description")} className={labelClass}>
                  Product Description
                </label>
                <textarea
                  id={inputId("description")}
                  className={`${fieldClass} min-h-24 resize-y`}
                  rows={3}
                  value={form.description}
                  onChange={(event) =>
                    updateField(
                      "description",
                      event.target.value.slice(0, 2000)
                    )
                  }
                  placeholder="Add useful product details for internal identification..."
                  maxLength={2000}
                />
              </div>
            </SectionCard>

            <SectionCard
              icon={IndianRupee}
              title="GST & Pricing"
              description="Maintain printed MRP, purchase cost, selling price and tax treatment separately."
            >
              <div>
                <label htmlFor={inputId("mrp")} className={labelClass}>
                  MRP (₹)
                </label>
                <input
                  id={inputId("mrp")}
                  className={fieldClass}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.mrp}
                  onChange={(event) => updateField("mrp", event.target.value)}
                  placeholder="0.00"
                />
                <FieldHint>
                  Printed maximum retail price. This does not automatically
                  change selling price.
                </FieldHint>
              </div>

              <div>
                <label htmlFor={inputId("gst-rate")} className={labelClass}>
                  GST Rate <span className="text-red-500">*</span>
                </label>
                <select
                  id={inputId("gst-rate")}
                  className={fieldClass}
                  value={form.gstRate}
                  onChange={(event) =>
                    updateField("gstRate", event.target.value)
                  }
                >
                  <option value="0">0%</option>
                  <option value="0.1">0.1%</option>
                  <option value="0.25">0.25%</option>
                  <option value="3">3%</option>
                  <option value="5">5%</option>
                  <option value="12">12%</option>
                  <option value="18">18%</option>
                  <option value="28">28%</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={inputId("purchase-price")}
                  className={labelClass}
                >
                  Purchase Price (₹)
                </label>
                <input
                  id={inputId("purchase-price")}
                  className={fieldClass}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.purchasePrice}
                  onChange={(event) =>
                    updateField("purchasePrice", event.target.value)
                  }
                  placeholder="0.00"
                />
                <FieldHint>Your purchase cost per selected unit.</FieldHint>
              </div>

              <div>
                <label
                  htmlFor={inputId("selling-price")}
                  className={labelClass}
                >
                  Selling Price (₹) <span className="text-red-500">*</span>
                </label>
                <input
                  id={inputId("selling-price")}
                  className={`${fieldClass} border-emerald-200 bg-emerald-50/40 focus:border-emerald-500 focus:ring-emerald-500/10`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.sellingPrice}
                  onChange={(event) =>
                    updateField("sellingPrice", event.target.value)
                  }
                  placeholder="0.00"
                  required
                />
                <FieldHint>
                  Enter the actual price charged to customers.
                </FieldHint>
              </div>

              <div>
                <label htmlFor={inputId("tax-type")} className={labelClass}>
                  Tax Type <span className="text-red-500">*</span>
                </label>
                <select
                  id={inputId("tax-type")}
                  className={fieldClass}
                  value={form.taxType}
                  onChange={(event) =>
                    updateField("taxType", event.target.value)
                  }
                >
                  <option value="EXCLUSIVE">Tax Exclusive</option>
                  <option value="INCLUSIVE">Tax Inclusive</option>
                </select>
              </div>
            </SectionCard>

            <SectionCard
              icon={Boxes}
              title="Opening Inventory & Stock Alerts"
              description="Enter stock as whole units only. Decimal quantities are blocked in the form and by the API."
            >
              <div>
                <label
                  htmlFor={inputId("opening-stock")}
                  className={labelClass}
                >
                  Opening Stock ({form.unit || "PCS"})
                </label>
                <input
                  id={inputId("opening-stock")}
                  className={fieldClass}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={form.openingStock}
                  onChange={(event) =>
                    updateStockField("openingStock", event.target.value)
                  }
                  placeholder="e.g. 5"
                  disabled={form.productType === "SERVICE"}
                  aria-describedby={inputId("stock-help")}
                  autoComplete="off"
                />
                <p
                  id={inputId("stock-help")}
                  className="mt-1.5 text-xs leading-5 text-slate-500"
                >
                  Whole numbers only: 5, 10, 250. Values such as 5.6 are not
                  accepted.
                </p>
              </div>

              <div>
                <label
                  htmlFor={inputId("minimum-stock")}
                  className={labelClass}
                >
                  Minimum Stock Alert Level ({form.unit || "PCS"})
                </label>
                <input
                  id={inputId("minimum-stock")}
                  className={fieldClass}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={form.minimumStockLevel}
                  onChange={(event) =>
                    updateStockField("minimumStockLevel", event.target.value)
                  }
                  placeholder="e.g. 10"
                  disabled={form.productType === "SERVICE"}
                  autoComplete="off"
                />
                <FieldHint>
                  Alert when available stock reaches this whole-number
                  threshold.
                </FieldHint>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor={inputId("low-stock-alert")}
                  className={labelClass}
                >
                  Low Stock Notification
                </label>
                <select
                  id={inputId("low-stock-alert")}
                  className={fieldClass}
                  value={form.lowStockAlertEnabled}
                  onChange={(event) =>
                    updateField("lowStockAlertEnabled", event.target.value)
                  }
                  disabled={form.productType === "SERVICE"}
                >
                  <option value="true">
                    Enabled — notify when stock is low
                  </option>
                  <option value="false">Disabled</option>
                </select>
                {form.productType === "SERVICE" && (
                  <FieldHint>
                    Inventory tracking is not applicable to service products.
                  </FieldHint>
                )}
              </div>

              {stockInputError && (
                <div
                  className="sm:col-span-2 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium leading-5 text-amber-800"
                  role="alert"
                >
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{stockInputError}</span>
                </div>
              )}
            </SectionCard>

            <SectionCard
              icon={Tag}
              title="Search Tags & Product Notes"
              description="Add searchable keywords to make this product easier to find in your catalogue."
            >
              <div className="sm:col-span-2">
                <label htmlFor={inputId("tags")} className={labelClass}>
                  Product Tags
                </label>
                <input
                  id={inputId("tags")}
                  className={fieldClass}
                  value={form.tags}
                  onChange={(event) =>
                    updateField("tags", event.target.value.slice(0, 1500))
                  }
                  placeholder="Cosmetics, Personal Care, Hair Care"
                  maxLength={1500}
                />
                <FieldHint>
                  Separate multiple tags with commas. Duplicate tags are removed
                  when saving.
                </FieldHint>
              </div>
            </SectionCard>

            {/* Responsive action footer */}
            <div className="flex flex-col-reverse gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
              <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
                <ShieldCheck size={16} className="text-emerald-600" />
                <span>
                  Product ownership and business profile validation are enforced
                  by the server.
                </span>
              </div>
              <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
                <Link
                  href="/admin/distributor/products"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={loading || Boolean(stockInputError)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <Save size={17} />
                  )}
                  {loading ? "Saving Product..." : "Save Product"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
