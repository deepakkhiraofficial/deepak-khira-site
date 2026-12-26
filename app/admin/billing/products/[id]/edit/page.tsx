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
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Barcode,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  Globe2,
  Info,
  IndianRupee,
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

type ProductForm = {
  name: string;
  brand: string;
  sku: string;
  barcode: string;
  size: string;
  manufacturer: string;
  countryOfOrigin: string;
  description: string;
  productType: "GOODS" | "SERVICE";
  hsnSacCode: string;
  category: string;
  unit: string;
  gstRate: string;
  mrp: string;
  purchasePrice: string;
  sellingPrice: string;
  taxType: "INCLUSIVE" | "EXCLUSIVE";
  openingStock: string;
  minimumStockLevel: string;
  lowStockAlertEnabled: string;
  tags: string;
};

type ProductApiData = Partial<Record<keyof ProductForm, unknown>> & {
  _id?: string;
  businessProfileId?: string | { _id?: string };
};

type ApiResponse<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

type ProductFilterResponse = {
  filters?: { brands?: unknown[] };
};

const initialForm: ProductForm = {
  name: "",
  brand: "",
  sku: "",
  barcode: "",
  size: "",
  manufacturer: "",
  countryOfOrigin: "India",
  description: "",
  productType: "GOODS",
  hsnSacCode: "",
  category: "",
  unit: "PCS",
  gstRate: "18",
  mrp: "0",
  purchasePrice: "0",
  sellingPrice: "0",
  taxType: "EXCLUSIVE",
  openingStock: "0",
  minimumStockLevel: "0",
  lowStockAlertEnabled: "true",
  tags: "",
};

const fieldClass =
  "mt-1.5 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";
const labelClass = "text-sm font-semibold text-slate-700";
const PRODUCT_SYNC_CHANNEL = "khiramart:billing-products";
const PRODUCT_SYNC_STORAGE_KEY = "khiramart:billing-products:updated";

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

function getProfileId(value: ProductApiData["businessProfileId"]): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && typeof value._id === "string") {
    return value._id;
  }
  return "";
}

function asText(value: unknown, fallback = ""): string {
  return value === null || value === undefined ? fallback : String(value);
}

export default function EditBillingProductPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const productId = params?.id;

  const [form, setForm] = useState<ProductForm>(initialForm);
  const [businessProfileId, setBusinessProfileId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [brandOptions, setBrandOptions] = useState<string[]>([]);
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false);
  const [activeBrandIndex, setActiveBrandIndex] = useState(0);
  const [stockInputError, setStockInputError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const brandContainerRef = useRef<HTMLDivElement>(null);
  const productRequestRef = useRef<AbortController | null>(null);
  const brandRequestRef = useRef<AbortController | null>(null);
  const redirectTimerRef = useRef<number | null>(null);

  const mergedBrandOptions = useMemo(() => {
    const values = [...brandOptions];
    const current = form.brand.trim();
    if (
      current &&
      !values.some(
        (brand) =>
          brand.toLocaleLowerCase("en-IN") ===
          current.toLocaleLowerCase("en-IN")
      )
    ) {
      values.push(current);
    }
    return values;
  }, [brandOptions, form.brand]);

  const filteredBrands = useMemo(() => {
    const query = form.brand.trim().toLocaleLowerCase("en-IN");
    return mergedBrandOptions
      .filter((brand) =>
        query ? brand.toLocaleLowerCase("en-IN").includes(query) : true
      )
      .slice(0, 12);
  }, [mergedBrandOptions, form.brand]);

  const canUseCustomBrand = useMemo(() => {
    const query = form.brand.trim();
    return Boolean(
      query &&
      !brandOptions.some(
        (brand) =>
          brand.toLocaleLowerCase("en-IN") === query.toLocaleLowerCase("en-IN")
      )
    );
  }, [brandOptions, form.brand]);

  const updateField = useCallback((field: keyof ProductForm, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  }, []);

  // Load the selected product without allowing stale requests to update the form.
  useEffect(() => {
    if (!productId) {
      setError("Invalid product identifier.");
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    productRequestRef.current = controller;

    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError("");
        const response = await fetch(
          `/api/admin/billing/products/${productId}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }
        );
        const result = (await response.json()) as ApiResponse<ProductApiData>;

        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.message || "Unable to load product details.");
        }

        const product = result.data;
        if (controller.signal.aborted) return;

        setForm({
          name: asText(product.name),
          brand: asText(product.brand),
          sku: asText(product.sku),
          barcode: asText(product.barcode),
          size: asText(product.size),
          manufacturer: asText(product.manufacturer),
          countryOfOrigin: asText(product.countryOfOrigin, "India"),
          description: asText(product.description),
          productType: product.productType === "SERVICE" ? "SERVICE" : "GOODS",
          hsnSacCode: asText(product.hsnSacCode),
          category: asText(product.category),
          unit: asText(product.unit, "PCS"),
          gstRate: asText(product.gstRate, "18"),
          mrp: asText(product.mrp, "0"),
          purchasePrice: asText(product.purchasePrice, "0"),
          sellingPrice: asText(product.sellingPrice, "0"),
          taxType: product.taxType === "INCLUSIVE" ? "INCLUSIVE" : "EXCLUSIVE",
          openingStock: asText(product.openingStock, "0"),
          minimumStockLevel: asText(product.minimumStockLevel, "0"),
          lowStockAlertEnabled: String(product.lowStockAlertEnabled ?? true),
          tags: Array.isArray(product.tags)
            ? product.tags.map((tag) => String(tag)).join(", ")
            : "",
        });
        setBusinessProfileId(getProfileId(product.businessProfileId));
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError")
          return;
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : "Unable to load product details."
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void fetchProduct();
    return () => {
      controller.abort();
      if (productRequestRef.current === controller)
        productRequestRef.current = null;
    };
  }, [productId]);

  // Load searchable brand suggestions from the same active business profile.
  useEffect(() => {
    brandRequestRef.current?.abort();
    setBrandOptions([]);
    if (!businessProfileId) return;

    const controller = new AbortController();
    brandRequestRef.current = controller;

    const fetchBrands = async () => {
      try {
        setBrandsLoading(true);
        const query = new URLSearchParams({
          businessProfileId,
          includeFilterOptions: "true",
          page: "1",
          limit: "1",
        });
        const response = await fetch(
          `/api/admin/billing/products?${query.toString()}`,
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
          throw new Error(result.message || "Unable to load saved brands.");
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
  }, [businessProfileId]);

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

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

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
      "Stock must be a whole number. Decimal values such as 5.6 are not allowed."
    );
  };

  const handleProductTypeChange = (productType: "GOODS" | "SERVICE") => {
    setForm((previous) => ({
      ...previous,
      productType,
      hsnSacCode: "",
      unit: productType === "SERVICE" ? "SERVICE" : "PCS",
      openingStock: productType === "SERVICE" ? "0" : previous.openingStock,
      minimumStockLevel:
        productType === "SERVICE" ? "0" : previous.minimumStockLevel,
    }));
    setStockInputError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!productId) {
      setError("Invalid product identifier.");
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
      form.productType === "GOODS" &&
      (!/^\d+$/.test(form.openingStock || "0") ||
        !/^\d+$/.test(form.minimumStockLevel || "0"))
    ) {
      setError(
        "Opening stock and minimum stock level must be whole numbers. Decimal values are not allowed."
      );
      return;
    }

    const openingStock = Number(form.openingStock || 0);
    const minimumStockLevel = Number(form.minimumStockLevel || 0);
    if (
      form.productType === "GOODS" &&
      (!Number.isSafeInteger(openingStock) ||
        !Number.isSafeInteger(minimumStockLevel))
    ) {
      setError("Stock values are too large. Enter a valid whole number.");
      return;
    }

    const priceValues = [form.mrp, form.purchasePrice, form.sellingPrice];
    if (
      priceValues.some(
        (value) =>
          value.trim() === "" ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0
      )
    ) {
      setError("MRP and prices must be valid non-negative numbers.");
      return;
    }

    setSaving(true);
    let redirectScheduled = false;
    try {
      const response = await fetch(`/api/admin/billing/products/${productId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          brand: form.brand.trim(),
          sku: form.sku.trim(),
          barcode: form.barcode.trim(),
          size: form.size.trim(),
          manufacturer: form.manufacturer.trim(),
          countryOfOrigin: form.countryOfOrigin.trim(),
          gstRate: Number(form.gstRate),
          mrp: Number(form.mrp),
          purchasePrice: Number(form.purchasePrice),
          sellingPrice: Number(form.sellingPrice),
          openingStock: form.productType === "GOODS" ? openingStock : 0,
          minimumStockLevel:
            form.productType === "GOODS" ? minimumStockLevel : 0,
          lowStockAlertEnabled:
            form.productType === "GOODS" &&
            form.lowStockAlertEnabled === "true",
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
        throw new Error(result.message || "Unable to update product.");
      }

      // Notify open catalogue tabs to refresh the updated product.
      const message = { type: "PRODUCTS_CHANGED", at: Date.now() };
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const channel = new BroadcastChannel(PRODUCT_SYNC_CHANNEL);
          channel.postMessage(message);
          channel.close();
        }
      } catch {
        // Background polling remains available if BroadcastChannel is blocked.
      }
      try {
        window.localStorage.setItem(
          PRODUCT_SYNC_STORAGE_KEY,
          JSON.stringify(message)
        );
      } catch {
        // Storage may be unavailable in restricted browser contexts.
      }

      setSuccess(
        "Product updated successfully. Redirecting to product catalogue..."
      );
      redirectScheduled = true;
      redirectTimerRef.current = window.setTimeout(() => {
        router.push("/admin/distributor/products");
        router.refresh();
      }, 650);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Something went wrong while updating the product."
      );
    } finally {
      // Keep the submit action locked while navigation is pending.
      if (!redirectScheduled) setSaving(false);
    }
  };

  const inputId = (name: string) => `edit-product-${name}`;

  if (loading) {
    return (
      <main className="flex min-h-[55vh] items-center justify-center bg-slate-50 px-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-8 py-9 text-center shadow-sm">
          <Loader2 size={27} className="mx-auto animate-spin text-blue-600" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            Loading product details
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Preparing the edit workspace...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50/80 px-3 py-5 sm:px-5 sm:py-7 lg:px-8">
      <div className="mx-auto w-full max-w-6xl space-y-5 sm:space-y-6">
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
                  <ShieldCheck size={13} /> Validated product editor
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                Edit Product
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                Update product identity, brand, HSN/SAC, GST, pricing and
                opening inventory.
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm sm:flex">
            <Info size={15} className="text-blue-600" />
            <span>Changes are validated before saving</span>
          </div>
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

        <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
          <SectionCard
            icon={Package}
            title="Product Identity & Details"
            description="Manage product naming, searchable identifiers, brand and classification."
          >
            <div>
              <label htmlFor={inputId("name")} className={labelClass}>
                Product Name <span className="text-red-500">*</span>
              </label>
              <input
                id={inputId("name")}
                className={fieldClass}
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="e.g. Herbal Shampoo 200 ml"
                maxLength={200}
                required
              />
            </div>

            <div ref={brandContainerRef} className="relative min-w-0">
              <label htmlFor={inputId("brand")} className={labelClass}>
                Brand Name
              </label>
              <div className="relative mt-1.5">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id={inputId("brand")}
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={brandDropdownOpen}
                  aria-controls="edit-billing-brand-options"
                  aria-activedescendant={
                    brandDropdownOpen &&
                    activeBrandIndex < filteredBrands.length
                      ? `edit-billing-brand-option-${activeBrandIndex}`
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
                    id="edit-billing-brand-options"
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
                          id={`edit-billing-brand-option-${index}`}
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
                          Use “{form.brand.trim()}” as a brand
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <FieldHint>
                {brandsLoading
                  ? "Loading brands from this product's business profile..."
                  : "Search an existing brand or type a new one. Suggestions are scoped to this product's business profile."}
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
                onChange={(event) => updateField("sku", event.target.value)}
                placeholder="e.g. KHIRA-SHAMPOO-200"
                maxLength={100}
              />
            </div>
            <div>
              <label htmlFor={inputId("barcode")} className={labelClass}>
                Barcode / EAN
              </label>
              <div className="relative">
                <Barcode
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id={inputId("barcode")}
                  className={`${fieldClass} pl-10`}
                  value={form.barcode}
                  onChange={(event) =>
                    updateField("barcode", event.target.value.slice(0, 100))
                  }
                  placeholder="Enter product barcode"
                  maxLength={100}
                />
              </div>
            </div>
            <div>
              <label htmlFor={inputId("size")} className={labelClass}>
                Size / Variant
              </label>
              <input
                id={inputId("size")}
                className={fieldClass}
                value={form.size}
                onChange={(event) =>
                  updateField("size", event.target.value.slice(0, 100))
                }
                placeholder="e.g. 100 ml, 500 g, Large"
                maxLength={100}
              />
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
                  updateField("manufacturer", event.target.value.slice(0, 150))
                }
                placeholder="Manufacturer name"
                maxLength={150}
              />
            </div>
            <div>
              <label htmlFor={inputId("country")} className={labelClass}>
                Country of Origin
              </label>
              <div className="relative">
                <Globe2
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id={inputId("country")}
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
            <div>
              <label htmlFor={inputId("product-type")} className={labelClass}>
                Product Type <span className="text-red-500">*</span>
              </label>
              <select
                id={inputId("product-type")}
                className={fieldClass}
                value={form.productType}
                onChange={(event) =>
                  handleProductTypeChange(
                    event.target.value === "SERVICE" ? "SERVICE" : "GOODS"
                  )
                }
              >
                <option value="GOODS">Goods</option>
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
                    ? "6 digit SAC code"
                    : "4 to 8 digit HSN code"
                }
                inputMode="numeric"
                required
              />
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
              <label htmlFor={inputId("unit")} className={labelClass}>
                Unit <span className="text-red-500">*</span>
              </label>
              <select
                id={inputId("unit")}
                className={fieldClass}
                value={form.unit}
                onChange={(event) => updateField("unit", event.target.value)}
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
                  updateField("description", event.target.value)
                }
                placeholder="Add product details, specifications or notes..."
                maxLength={2000}
              />
            </div>
          </SectionCard>

          <SectionCard
            icon={IndianRupee}
            title="GST & Pricing"
            description="Maintain MRP, purchase cost, selling price and tax configuration."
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
                Printed maximum retail price. It remains separate from selling
                price.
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
                onChange={(event) => updateField("gstRate", event.target.value)}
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
              <label htmlFor={inputId("purchase-price")} className={labelClass}>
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
              <FieldHint>Purchase cost per selected unit.</FieldHint>
            </div>
            <div>
              <label htmlFor={inputId("selling-price")} className={labelClass}>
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
              <FieldHint>Actual price charged to customers.</FieldHint>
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
                  updateField(
                    "taxType",
                    event.target.value as ProductForm["taxType"]
                  )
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
            description="Edit stock thresholds using whole numbers only. Decimal quantities are not accepted."
          >
            <div>
              <label htmlFor={inputId("opening-stock")} className={labelClass}>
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
                autoComplete="off"
              />
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                Whole units only: 5, 10, 250. Values such as 5.6 are blocked.
              </p>
            </div>
            <div>
              <label htmlFor={inputId("minimum-stock")} className={labelClass}>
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
                Alert when available stock reaches this whole-number threshold.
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
                <option value="true">Enabled — notify when stock is low</option>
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
            description="Keep product keywords consistent to improve internal catalogue discovery."
          >
            <div className="sm:col-span-2">
              <label htmlFor={inputId("tags")} className={labelClass}>
                Product Tags
              </label>
              <input
                id={inputId("tags")}
                className={fieldClass}
                value={form.tags}
                onChange={(event) => updateField("tags", event.target.value)}
                placeholder="Cosmetics, Face Wash, Herbal"
              />
              <FieldHint>
                Separate multiple tags with commas. Duplicate tags are removed
                when saving.
              </FieldHint>
            </div>
          </SectionCard>

          <div className="sticky bottom-0 z-20 -mx-3 flex flex-col-reverse gap-3 border-t border-slate-200 bg-white/95 px-3 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:justify-end sm:rounded-2xl sm:border sm:bg-white sm:px-5 sm:py-4 sm:shadow-sm">
            <Link
              href="/admin/distributor/products"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Save size={17} />
              )}
              {saving ? "Saving Changes..." : "Save Product Changes"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
