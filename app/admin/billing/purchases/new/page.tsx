"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  RefreshCw,
  Save,
  ShoppingCart,
  AlertCircle,
  Truck,
  Search,
  Check,
  ChevronDown,
  X,
  CalendarDays,
  Building2,
  Package,
  Calculator,
  RotateCcw,
  FileText,
  Hash,
  IndianRupee,
} from "lucide-react";

type Business = {
  _id: string;
  businessName?: string;
  legalName?: string;
  tradeName?: string;
  name?: string;
  gstin?: string;
  state?: string;
  stateCode?: string | number;
  isActive?: boolean;
};

type Supplier = {
  _id: string;
  supplierName: string;
  companyName?: string;
  gstin?: string;
  state?: string;
  stateCode?: string | number;
  isActive?: boolean;
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  hsnSacCode?: string;
  unit?: string;
  purchasePrice?: number;
  gstRate: number;
  taxType: "INCLUSIVE" | "EXCLUSIVE";
  productType?: string;
  isActive?: boolean;
};

type Line = {
  id: string;
  productId: string;
  quantity: string;
  rate: string;
  discount: string;
};

type PurchaseDraft = {
  version: 1;
  savedAt: string;
  businessProfileId: string;
  supplierId: string;
  supplierInvoiceNumber: string;
  purchaseDate: string;
  dueDate: string;
  otherCharges: string;
  notes: string;
  lines: Line[];
  selectedProducts: Product[];
};

type ApiListResponse<T> = {
  success?: boolean;
  message?: string;
  data?: T[] | Record<string, unknown>;
  [key: string]: unknown;
};

const DRAFT_STORAGE_KEY = "khiramart:admin:draft:purchase-create:v1";
const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

const createLineId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const newLine = (): Line => ({
  id: createLineId(),
  productId: "",
  quantity: "1",
  rate: "",
  discount: "0",
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function getList<T>(json: ApiListResponse<unknown>, keys: string[]): T[] {
  if (Array.isArray(json.data)) return json.data as T[];

  const data = isRecord(json.data) ? json.data : undefined;
  for (const key of keys) {
    if (data && Array.isArray(data[key])) return data[key] as T[];
    if (Array.isArray(json[key])) return json[key] as T[];
  }

  return [];
}

function parsePurchaseDraft(raw: string | null): PurchaseDraft | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== 1) return null;
    if (typeof value.savedAt !== "string") return null;
    const savedAt = new Date(value.savedAt).getTime();
    if (!Number.isFinite(savedAt) || Date.now() - savedAt > DRAFT_MAX_AGE_MS) {
      return null;
    }
    if (
      typeof value.businessProfileId !== "string" ||
      typeof value.supplierId !== "string" ||
      typeof value.supplierInvoiceNumber !== "string" ||
      typeof value.purchaseDate !== "string" ||
      typeof value.dueDate !== "string" ||
      typeof value.otherCharges !== "string" ||
      typeof value.notes !== "string" ||
      !Array.isArray(value.lines)
    ) {
      return null;
    }

    const lines = value.lines
      .filter(
        (line): line is Record<string, unknown> =>
          isRecord(line) &&
          typeof line.id === "string" &&
          typeof line.productId === "string" &&
          typeof line.quantity === "string" &&
          typeof line.rate === "string" &&
          typeof line.discount === "string"
      )
      .map((line) => ({
        id: line.id as string,
        productId: line.productId as string,
        quantity: line.quantity as string,
        rate: line.rate as string,
        discount: line.discount as string,
      }));

    if (!lines.length) return null;

    const selectedProducts = Array.isArray(value.selectedProducts)
      ? value.selectedProducts.filter(
          (product): product is Product =>
            isRecord(product) &&
            typeof product._id === "string" &&
            typeof product.name === "string" &&
            typeof product.gstRate === "number" &&
            (product.taxType === "INCLUSIVE" || product.taxType === "EXCLUSIVE")
        )
      : [];

    return {
      version: 1,
      savedAt: value.savedAt,
      businessProfileId: value.businessProfileId,
      supplierId: value.supplierId,
      supplierInvoiceNumber: value.supplierInvoiceNumber,
      purchaseDate: value.purchaseDate,
      dueDate: value.dueDate,
      otherCharges: value.otherCharges,
      notes: value.notes,
      lines,
      selectedProducts,
    };
  } catch {
    return null;
  }
}

function SearchableSelect<T extends { _id: string }>({
  label,
  placeholder,
  options,
  value,
  onChange,
  getLabel,
  getDescription,
  disabled = false,
  required = false,
  emptyMessage = "No matching results",
}: {
  label: string;
  placeholder: string;
  options: T[];
  value: string;
  onChange: (id: string) => void;
  getLabel: (option: T) => string;
  getDescription?: (option: T) => string;
  disabled?: boolean;
  required?: boolean;
  emptyMessage?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selected = options.find((option) => option._id === value);
  const selectedLabel = selected ? getLabel(selected) : "";
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = options.filter((option) => {
    const haystack =
      `${getLabel(option)} ${getDescription?.(option) || ""}`.toLowerCase();
    return !normalizedQuery || haystack.includes(normalizedQuery);
  });

  useEffect(() => {
    if (!open) setQuery(selectedLabel);
  }, [selectedLabel, open]);

  const choose = (option: T) => {
    onChange(option._id);
    setQuery(getLabel(option));
    setOpen(false);
    setActiveIndex(0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) =>
        Math.min(index + 1, Math.max(filtered.length - 1, 0))
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && open && filtered[activeIndex]) {
      event.preventDefault();
      choose(filtered[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery(selectedLabel);
    }
  };

  return (
    <div className="relative min-w-0">
      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
        {label}
        {required ? " *" : ""}
      </label>
      <div
        className={`flex min-h-11 items-center rounded-xl border bg-white transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100 ${open ? "border-blue-400" : "border-slate-300"} ${disabled ? "bg-slate-100 opacity-70" : ""}`}
      >
        <Search className="ml-3 shrink-0 text-slate-400" size={17} />
        <input
          value={open ? query : selectedLabel}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(0);
            if (value) onChange("");
          }}
          onFocus={() => {
            if (!disabled) {
              setQuery("");
              setOpen(true);
            }
          }}
          onBlur={() => {
            window.setTimeout(() => {
              setOpen(false);
              setQuery(selectedLabel);
            }, 120);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className="h-11 min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
        {value && !disabled && (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onChange("");
              setQuery("");
              setOpen(true);
            }}
            aria-label={`Clear ${label}`}
            className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={15} />
          </button>
        )}
        <ChevronDown className="mr-3 shrink-0 text-slate-400" size={16} />
      </div>
      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {filtered.length ? (
            filtered.map((option, index) => (
              <button
                key={option._id}
                type="button"
                role="option"
                aria-selected={option._id === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                onMouseEnter={() => setActiveIndex(index)}
                className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition ${activeIndex === index ? "bg-blue-50" : "hover:bg-slate-50"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-800">
                    {getLabel(option)}
                  </span>
                  {getDescription?.(option) && (
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {getDescription(option)}
                    </span>
                  )}
                </span>
                {option._id === value && (
                  <Check size={16} className="mt-0.5 shrink-0 text-blue-600" />
                )}
              </button>
            ))
          ) : (
            <p className="px-3 py-5 text-center text-sm text-slate-500">
              {emptyMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function ProductPicker({
  selectedId,
  selectedProduct,
  onSelect,
  initialProducts,
}: {
  selectedId: string;
  selectedProduct?: Product;
  onSelect: (product: Product | null) => void;
  initialProducts: Product[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const requestSequence = useRef(0);
  const selectedLabel = selectedProduct?.name || "";

  const fetchPage = useCallback(
    async (
      searchText: string,
      pageNumber: number,
      append: boolean,
      signal?: AbortSignal
    ) => {
      const requestId = ++requestSequence.current;
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({
          search: searchText.trim(),
          page: String(pageNumber),
          limit: "30",
        });
        const response = await fetch(
          `/api/admin/billing/products?${params.toString()}`,
          {
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );
        const result = await response.json();
        if (!response.ok || !result.success)
          throw new Error(result.message || "Unable to search products.");
        const nextProducts: Product[] = (
          Array.isArray(result.data?.products) ? result.data.products : []
        ).filter(
          (product: Product) =>
            product.isActive !== false &&
            (!product.productType || product.productType === "GOODS")
        );
        if (signal?.aborted || requestId !== requestSequence.current) return;
        setResults((previous) => {
          if (!append) return nextProducts;
          const map = new Map(
            previous.map((product) => [product._id, product])
          );
          nextProducts.forEach((product) => map.set(product._id, product));
          return Array.from(map.values());
        });
        setPage(Number(result.data?.page || pageNumber));
        setTotalPages(Math.max(1, Number(result.data?.totalPages || 1)));
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError")
          return;
        if (!signal?.aborted)
          setError(
            fetchError instanceof Error
              ? fetchError.message
              : "Product search failed."
          );
      } finally {
        if (!signal?.aborted && requestId === requestSequence.current)
          setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        void fetchPage(query, 1, false, controller.signal);
      },
      query.trim() ? 250 : 80
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, fetchPage]);

  const choose = (product: Product) => {
    onSelect(product);
    setQuery("");
    setOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) =>
        Math.min(index + 1, Math.max(results.length - 1, 0))
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && open && results[activeIndex]) {
      event.preventDefault();
      choose(results[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  };

  return (
    <div className="relative min-w-0">
      <label className="mb-1.5 block text-sm font-semibold text-slate-700">
        Product *
      </label>
      <div
        className={`flex min-h-11 items-center rounded-xl border bg-white transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100 ${open ? "border-blue-400" : "border-slate-300"}`}
      >
        <Search size={17} className="ml-3 shrink-0 text-slate-400" />
        <input
          value={open ? query : selectedLabel}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActiveIndex(0);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            if (!open) setOpen(true);
          }}
          onBlur={() => window.setTimeout(() => setOpen(false), 140)}
          onKeyDown={handleKeyDown}
          placeholder="Search product name, SKU or HSN..."
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          className="h-11 min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
        {selectedId && !open && (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onSelect(null)}
            aria-label="Clear selected product"
            className="mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={15} />
          </button>
        )}
        <ChevronDown size={16} className="mr-3 shrink-0 text-slate-400" />
      </div>
      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
          {loading && (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-slate-500">
              <RefreshCw size={14} className="animate-spin" /> Searching
              catalogue...
            </div>
          )}
          {error && <p className="px-3 py-3 text-xs text-red-600">{error}</p>}
          {!loading && !error && results.length === 0 && (
            <p className="px-3 py-5 text-center text-sm text-slate-500">
              No matching products found.
            </p>
          )}
          {results.map((product, index) => (
            <button
              key={product._id}
              type="button"
              role="option"
              aria-selected={product._id === selectedId}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(product)}
              onMouseEnter={() => setActiveIndex(index)}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left ${activeIndex === index ? "bg-blue-50" : "hover:bg-slate-50"}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-800">
                  {product.name}
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {product.sku ? `SKU: ${product.sku}` : "No SKU"} · HSN:{" "}
                  {product.hsnSacCode || "—"} · GST{" "}
                  {Number(product.gstRate) || 0}%
                </span>
              </span>
              <span className="shrink-0 text-right text-xs font-semibold text-slate-700">
                {money(Number(product.purchasePrice) || 0)}
                <span className="block font-normal text-slate-400">
                  Purchase rate
                </span>
              </span>
            </button>
          ))}
          {page < totalPages && (
            <button
              type="button"
              disabled={loading}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void fetchPage(query, page + 1, true)}
              className="mt-1 w-full rounded-lg border-t border-slate-100 px-3 py-3 text-center text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              Load more products
            </button>
          )}
        </div>
      )}
      {selectedProduct && (
        <p className="mt-1.5 text-xs text-slate-500">
          {selectedProduct.sku || "No SKU"} · {selectedProduct.taxType} · GST{" "}
          {selectedProduct.gstRate}%
        </p>
      )}
      {initialProducts.length === 0 && !selectedProduct && (
        <p className="mt-1 text-xs text-amber-700">
          Catalogue list is empty. Search will still check the product API.
        </p>
      )}
    </div>
  );
}

export default function NewPurchasePage() {
  const router = useRouter();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [businessProfileId, setBusinessProfileId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState(today());
  const [dueDate, setDueDate] = useState("");
  const [otherCharges, setOtherCharges] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [quantityErrors, setQuantityErrors] = useState<Record<string, string>>(
    {}
  );
  const [draftReady, setDraftReady] = useState(false);
  const [draftStatus, setDraftStatus] = useState("Preparing draft...");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [draftWasRestored, setDraftWasRestored] = useState(false);
  const [showDiscardDraft, setShowDiscardDraft] = useState(false);
  const [selectedProductCache, setSelectedProductCache] = useState<
    Record<string, Product>
  >({});
  const submitSucceededRef = useRef(false);
  const initialLoadHandledRef = useRef(false);

  const selectedBusiness = businesses.find(
    (business) => business._id === businessProfileId
  );
  const selectedSupplier = suppliers.find(
    (supplier) => supplier._id === supplierId
  );

  const intraState =
    !!selectedBusiness?.stateCode &&
    !!selectedSupplier?.stateCode &&
    String(selectedBusiness.stateCode).padStart(2, "0") ===
      String(selectedSupplier.stateCode).padStart(2, "0");

  const loadOptions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const responses = await Promise.all([
        fetch("/api/admin/billing/business-profile", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/billing/suppliers?limit=100&page=1", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/billing/products?limit=100&page=1", {
          credentials: "include",
          cache: "no-store",
        }),
      ]);
      const results: ApiListResponse<unknown>[] = await Promise.all(
        responses.map((response) => response.json())
      );
      const names = ["Business profiles", "Suppliers", "Products"];
      for (let index = 0; index < results.length; index += 1) {
        if (!responses[index].ok || !results[index].success) {
          throw new Error(
            results[index].message || `${names[index]} could not be loaded.`
          );
        }
      }

      const businessList = getList<Business>(results[0], [
        "businesses",
        "profiles",
      ]);
      const supplierList = getList<Supplier>(results[1], ["suppliers"]);
      const productList = getList<Product>(results[2], ["products"]);
      const activeBusinesses = businessList.filter(
        (item) => item.isActive !== false
      );
      const activeSuppliers = supplierList.filter(
        (item) => item.isActive !== false
      );
      const activeProducts = productList.filter(
        (item) =>
          item.isActive !== false &&
          (!item.productType || item.productType === "GOODS")
      );

      setBusinesses(activeBusinesses);
      setSuppliers(activeSuppliers);
      setProducts(activeProducts);

      // Restore a saved draft only during the first successful option load.
      // Clicking Reload Data later must never overwrite the user's current form.
      if (!initialLoadHandledRef.current) {
        let restored = false;
        try {
          const parsed = parsePurchaseDraft(
            window.localStorage.getItem(DRAFT_STORAGE_KEY)
          );
          const validBusiness =
            parsed &&
            activeBusinesses.some(
              (business) => business._id === parsed.businessProfileId
            );
          let restoredSupplier = parsed?.supplierId
            ? activeSuppliers.find(
                (supplier) => supplier._id === parsed.supplierId
              )
            : undefined;

          // A supplier selected in a previous draft may no longer be in the
          // first 100-row list. Resolve it by the existing supplier detail API.
          if (parsed?.supplierId && !restoredSupplier) {
            try {
              const supplierResponse = await fetch(
                `/api/admin/billing/suppliers/${encodeURIComponent(parsed.supplierId)}`,
                {
                  credentials: "include",
                  cache: "no-store",
                }
              );
              const supplierResult: { success?: boolean; data?: unknown } =
                await supplierResponse.json();
              const responseData =
                isRecord(supplierResult.data) &&
                isRecord(supplierResult.data.supplier)
                  ? supplierResult.data.supplier
                  : supplierResult.data;
              if (
                supplierResponse.ok &&
                supplierResult.success &&
                isRecord(responseData) &&
                typeof responseData._id === "string" &&
                typeof responseData.supplierName === "string"
              ) {
                restoredSupplier = responseData as unknown as Supplier;
                setSuppliers((current) =>
                  current.some(
                    (supplier) => supplier._id === restoredSupplier?._id
                  )
                    ? current
                    : [...current, restoredSupplier as Supplier]
                );
              }
            } catch {
              // A supplier that cannot be resolved is not safe to restore.
            }
          }

          const validSupplier =
            parsed && (!parsed.supplierId || Boolean(restoredSupplier));
          if (parsed && validBusiness && validSupplier) {
            setBusinessProfileId(parsed.businessProfileId);
            setSupplierId(parsed.supplierId);
            setSupplierInvoiceNumber(parsed.supplierInvoiceNumber);
            setPurchaseDate(parsed.purchaseDate || today());
            setDueDate(parsed.dueDate);
            setOtherCharges(parsed.otherCharges);
            setNotes(parsed.notes);
            setLines(parsed.lines);
            // Older drafts may contain decimal quantities. Keep the draft intact,
            // but flag those rows until the user enters a whole-number quantity.
            setQuantityErrors(
              Object.fromEntries(
                parsed.lines
                  .filter(
                    (line) =>
                      !/^\d+$/.test(line.quantity) ||
                      !Number.isSafeInteger(Number(line.quantity)) ||
                      Number(line.quantity) <= 0
                  )
                  .map((line) => [
                    line.id,
                    "Enter a positive whole number. Decimal quantities are not allowed.",
                  ])
              )
            );
            const snapshotMap = new Map<string, Product>();
            [...activeProducts, ...parsed.selectedProducts].forEach((product) =>
              snapshotMap.set(product._id, product)
            );
            setProducts(Array.from(snapshotMap.values()));
            setSelectedProductCache(
              Object.fromEntries(
                parsed.selectedProducts.map((product) => [product._id, product])
              )
            );
            setDraftWasRestored(true);
            setDraftStatus("Draft restored");
            setLastSavedAt(parsed.savedAt);
            restored = true;
          }
        } catch {
          // Storage can be unavailable in restricted browser contexts.
        }

        if (!restored) {
          try {
            const rawDraft = window.localStorage.getItem(DRAFT_STORAGE_KEY);
            if (rawDraft) window.localStorage.removeItem(DRAFT_STORAGE_KEY);
          } catch {
            // Ignore storage failures.
          }
          setBusinessProfileId(activeBusinesses[0]?._id || "");
          setDraftStatus("No saved draft");
        }
        initialLoadHandledRef.current = true;
        setDraftReady(true);
      }
    } catch (loadError) {
      // Keep draft restoration disabled until option loading succeeds. This
      // prevents an offline/auth error from overwriting a previously saved draft.
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load purchase data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((product) => map.set(product._id, product));
    Object.values(selectedProductCache).forEach((product) =>
      map.set(product._id, product)
    );
    return map;
  }, [products, selectedProductCache]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxableTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    const rows = lines.map((line) => {
      const product = productById.get(line.productId);
      const quantity = Math.max(0, Number(line.quantity) || 0);
      const rate = Math.max(0, Number(line.rate) || 0);
      const gross = quantity * rate;
      const discount = Math.min(Math.max(0, Number(line.discount) || 0), gross);
      const afterDiscount = gross - discount;
      const gstRate = Number(product?.gstRate) || 0;
      const taxable =
        product?.taxType === "INCLUSIVE"
          ? afterDiscount / (1 + gstRate / 100)
          : afterDiscount;
      const tax = (taxable * gstRate) / 100;
      const cgst = intraState ? tax / 2 : 0;
      const sgst = intraState ? tax - cgst : 0;
      const igst = intraState ? 0 : tax;
      const lineTotal =
        product?.taxType === "INCLUSIVE" ? afterDiscount : taxable + tax;

      subtotal += gross;
      discountTotal += discount;
      taxableTotal += taxable;
      cgstTotal += cgst;
      sgstTotal += sgst;
      igstTotal += igst;

      return {
        id: line.id,
        product,
        quantity,
        rate,
        discount,
        taxable,
        gstRate,
        tax,
        cgst,
        sgst,
        igst,
        lineTotal,
      };
    });

    const other = Math.max(0, Number(otherCharges) || 0);
    const totalTax = cgstTotal + sgstTotal + igstTotal;
    // Preserve the current purchase API's total formula: other charges are added directly without separate GST.
    const grandTotal = taxableTotal + totalTax + other;

    return {
      rows,
      subtotal,
      discountTotal,
      taxableTotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalTax,
      other,
      grandTotal,
    };
  }, [lines, productById, intraState, otherCharges]);

  const updateLine = (id: string, patch: Partial<Line>) => {
    setLines((current) =>
      current.map((line) => {
        if (line.id !== id) return line;
        const updated = { ...line, ...patch };
        if (patch.productId) {
          const product = productById.get(patch.productId);
          updated.rate = String(product?.purchasePrice ?? patch.rate ?? 0);
        }
        return updated;
      })
    );
  };

  const handleProductSelect = (lineId: string, product: Product | null) => {
    if (!product) {
      updateLine(lineId, { productId: "", rate: "" });
      return;
    }
    setSelectedProductCache((previous) => ({
      ...previous,
      [product._id]: product,
    }));
    setProducts((previous) =>
      previous.some((item) => item._id === product._id)
        ? previous
        : [...previous, product]
    );
    updateLine(lineId, {
      productId: product._id,
      rate: String(product.purchasePrice ?? 0),
    });
  };

  const addLine = () => setLines((current) => [...current, newLine()]);
  const removeLine = (id: string) =>
    setLines((current) =>
      current.length === 1 ? current : current.filter((line) => line.id !== id)
    );

  const draftData = useMemo<PurchaseDraft>(
    () => ({
      version: 1,
      savedAt: new Date().toISOString(),
      businessProfileId,
      supplierId,
      supplierInvoiceNumber,
      purchaseDate,
      dueDate,
      otherCharges,
      notes,
      lines,
      selectedProducts: Array.from(
        new Set(lines.map((line) => line.productId).filter(Boolean))
      )
        .map((id) => productById.get(id))
        .filter((product): product is Product => Boolean(product)),
    }),
    [
      businessProfileId,
      supplierId,
      supplierInvoiceNumber,
      purchaseDate,
      dueDate,
      otherCharges,
      notes,
      lines,
      productById,
    ]
  );

  const draftRef = useRef(draftData);
  useEffect(() => {
    draftRef.current = draftData;
  }, [draftData]);

  const persistDraft = useCallback((draft: PurchaseDraft) => {
    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ ...draft, savedAt: new Date().toISOString() })
      );
      const savedAt = new Date().toISOString();
      setLastSavedAt(savedAt);
      setDraftStatus("Draft saved");
    } catch {
      setDraftStatus("Browser storage unavailable");
    }
  }, []);

  useEffect(() => {
    if (!draftReady || saving || submitSucceededRef.current) return;
    setDraftStatus("Saving draft...");
    const timer = window.setTimeout(() => persistDraft(draftRef.current), 500);
    return () => window.clearTimeout(timer);
  }, [draftReady, saving, draftData, persistDraft]);

  useEffect(() => {
    if (!draftReady) return;
    const flush = () => {
      if (!submitSucceededRef.current && !saving)
        persistDraft(draftRef.current);
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [draftReady, saving, persistDraft]);

  const discardDraft = () => {
    if (
      !window.confirm(
        "Discard the saved purchase draft and clear all entered details?"
      )
    )
      return;
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Continue clearing the in-memory form even if storage is unavailable.
    }
    const firstBusiness = businesses[0]?._id || "";
    setBusinessProfileId(firstBusiness);
    setSupplierId("");
    setSupplierInvoiceNumber("");
    setPurchaseDate(today());
    setDueDate("");
    setOtherCharges("0");
    setNotes("");
    setLines([newLine()]);
    setQuantityErrors({});
    setSelectedProductCache({});
    setDraftWasRestored(false);
    setLastSavedAt(null);
    setDraftStatus("Draft discarded");
    setShowDiscardDraft(false);
  };

  const validateForm = () => {
    if (!businessProfileId) return "Please select a business profile.";
    if (!supplierId) return "Please select a supplier.";
    if (!supplierInvoiceNumber.trim())
      return "Supplier invoice number is required.";
    if (!purchaseDate) return "Purchase date is required.";
    if (dueDate && dueDate < purchaseDate)
      return "Due date cannot be earlier than purchase date.";
    if (lines.some((line) => !line.productId))
      return "Please select a product in every row.";
    if (
      lines.some(
        (line) =>
          !/^\d+$/.test(line.quantity) ||
          !Number.isSafeInteger(Number(line.quantity)) ||
          Number(line.quantity) <= 0
      )
    ) {
      return "Quantity must be a positive whole number. Decimal values such as 2.3 are not allowed.";
    }
    if (
      lines.some(
        (line) =>
          !Number.isFinite(Number(line.rate)) ||
          Number(line.rate) < 0 ||
          !Number.isFinite(Number(line.discount)) ||
          Number(line.discount) < 0
      )
    )
      return "Please check rate and discount. They must be valid non-negative amounts.";
    if (
      lines.some(
        (line) =>
          Number(line.discount) > Number(line.quantity) * Number(line.rate)
      )
    )
      return "Discount cannot exceed the item amount.";
    if (!Number.isFinite(Number(otherCharges)) || Number(otherCharges) < 0)
      return "Other charges must be a valid non-negative amount.";
    return "";
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const validationMessage = validateForm();
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/billing/purchases", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessProfileId,
          supplierId,
          supplierInvoiceNumber: supplierInvoiceNumber.trim(),
          purchaseDate,
          dueDate: dueDate || undefined,
          items: lines.map((line) => ({
            productId: line.productId,
            quantity: Number(line.quantity),
            rate: Number(line.rate),
            discount: Number(line.discount || 0),
          })),
          otherCharges: Number(otherCharges || 0),
          notes: notes.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success)
        throw new Error(result.message || "Purchase creation failed.");

      submitSucceededRef.current = true;
      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Purchase is already created; ignore local storage cleanup errors.
      }
      setDraftStatus("Purchase created");
      const created = result.data?.purchase || result.data;
      if (created?._id)
        router.push(`/admin/distributor/purchases/${created._id}`);
      else router.push("/admin/distributor/purchases");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to create purchase."
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedLineCount = lines.filter((line) =>
    Boolean(line.productId)
  ).length;
  const quantityTotal = totals.rows.reduce((sum, row) => sum + row.quantity, 0);

  if (loading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center gap-3 rounded-2xl bg-slate-50 text-sm font-medium text-slate-600">
        <RefreshCw size={22} className="animate-spin text-blue-600" /> Loading
        purchase workspace...
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50/90 px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5 sm:space-y-6">
        <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0">
            <Link
              href="/admin/distributor/purchases"
              className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-blue-700"
            >
              <ArrowLeft size={16} /> Back to Purchases
            </Link>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-blue-600 p-3 text-white shadow-lg shadow-blue-600/20">
                <ShoppingCart size={23} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
                  KhiraMart · Purchase Management
                </p>
                <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                  Create Purchase Bill
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Record supplier invoice, products, GST and purchase value.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <div className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600">
              {draftStatus.includes("Saving") ? (
                <RefreshCw size={14} className="animate-spin text-blue-600" />
              ) : (
                <Check size={14} className="text-emerald-600" />
              )}
              <span>
                {draftStatus}
                {lastSavedAt && !draftStatus.includes("Saving")
                  ? ` · ${new Date(lastSavedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                  : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowDiscardDraft(true)}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <RotateCcw size={15} /> Discard Draft
            </button>
            <button
              type="button"
              onClick={() => void loadOptions()}
              disabled={loading}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />{" "}
              Reload Data
            </button>
          </div>
        </header>

        {draftWasRestored && (
          <div className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-medium">
              Your previous purchase draft has been restored on this browser.
            </span>
            <span className="text-xs text-blue-700">
              Review the supplier invoice number and dates before saving.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-sm"
          >
            <AlertCircle size={19} className="mt-0.5 shrink-0 text-red-600" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Please check the following</p>
              <p className="mt-0.5">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="rounded-lg p-1 text-red-500 hover:bg-red-100"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {!businesses.length && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            No active business profile found. Please activate a profile in
            Billing Settings.
          </div>
        )}
        {!suppliers.length && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            No active suppliers found.{" "}
            <Link
              href="/admin/distributor/suppliers/new"
              className="font-bold underline"
            >
              Add Supplier
            </Link>
          </div>
        )}
        {!products.length && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            No products found in the initial catalogue load. You can still
            search the product catalogue from each row.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
                <Truck size={20} />
              </div>
              <div>
                <h2 className="font-bold text-slate-900">
                  Supplier & Invoice Details
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Select the business and supplier, then enter the supplier's
                  invoice details.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <SearchableSelect
                label="Business Profile"
                placeholder="Search business profile..."
                options={businesses}
                value={businessProfileId}
                onChange={setBusinessProfileId}
                required
                getLabel={(business) =>
                  business.businessName ||
                  business.tradeName ||
                  business.legalName ||
                  business.name ||
                  business._id
                }
                getDescription={(business) =>
                  [
                    business.state,
                    business.gstin ? `GSTIN ${business.gstin}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                }
                emptyMessage="No business profile found"
              />
              <SearchableSelect
                label="Supplier"
                placeholder="Search supplier name, company or GSTIN..."
                options={suppliers}
                value={supplierId}
                onChange={setSupplierId}
                required
                getLabel={(supplier) =>
                  supplier.supplierName || supplier.companyName || supplier._id
                }
                getDescription={(supplier) =>
                  [
                    supplier.companyName,
                    supplier.gstin || "Unregistered",
                    supplier.state,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                }
                emptyMessage="No supplier found"
              />
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Supplier Invoice Number *
                </label>
                <div className="relative">
                  <Hash
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    required
                    value={supplierInvoiceNumber}
                    onChange={(event) =>
                      setSupplierInvoiceNumber(event.target.value)
                    }
                    placeholder="e.g. SUP-INV-1001"
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Purchase Date *
                </label>
                <div className="relative">
                  <CalendarDays
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="date"
                    required
                    value={purchaseDate}
                    onChange={(event) => setPurchaseDate(event.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Due Date
                </label>
                <div className="relative">
                  <CalendarDays
                    size={16}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="date"
                    min={purchaseDate}
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  GST Supply Type
                </label>
                <div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700">
                  <Building2 size={16} className="shrink-0 text-blue-600" />
                  {selectedBusiness && selectedSupplier
                    ? intraState
                      ? "Intra-State · CGST + SGST"
                      : "Inter-State · IGST"
                    : "Select business and supplier"}
                </div>
                {selectedSupplier && (
                  <p className="mt-1 text-xs text-slate-500">
                    Supplier GSTIN: {selectedSupplier.gstin || "Unregistered"}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 rounded-t-2xl border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700">
                  <Package size={20} />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900">Purchase Items</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Search the catalogue independently in each row. Selected
                    items remain intact.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
              >
                <Plus size={17} /> Add Product
              </button>
            </div>

            <div className="space-y-4 p-3 sm:p-5">
              {lines.map((line, index) => {
                const calc = totals.rows.find((row) => row.id === line.id);
                const product = calc?.product;
                return (
                  <article
                    key={line.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-blue-200 sm:p-4"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xs font-extrabold text-blue-700">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-800">
                            Item {index + 1}
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            {product
                              ? `${product.name}${product.sku ? ` · ${product.sku}` : ""}`
                              : "Choose a product from your catalogue"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        disabled={lines.length === 1}
                        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-red-100 px-2.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                      <div className="sm:col-span-2 xl:col-span-2">
                        <ProductPicker
                          selectedId={line.productId}
                          selectedProduct={product}
                          initialProducts={products}
                          onSelect={(selected) =>
                            handleProductSelect(line.id, selected)
                          }
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`purchase-quantity-${line.id}`}
                          className="mb-1.5 block text-sm font-semibold text-slate-700"
                        >
                          Quantity *
                        </label>
                        <input
                          id={`purchase-quantity-${line.id}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          autoComplete="off"
                          required
                          value={line.quantity}
                          aria-invalid={Boolean(quantityErrors[line.id])}
                          aria-describedby={
                            quantityErrors[line.id]
                              ? `purchase-quantity-error-${line.id}`
                              : undefined
                          }
                          onChange={(event) => {
                            const nextValue = event.target.value;
                            if (nextValue === "" || /^\d+$/.test(nextValue)) {
                              updateLine(line.id, { quantity: nextValue });
                              setQuantityErrors((current) => {
                                if (!(line.id in current)) return current;
                                const next = { ...current };
                                delete next[line.id];
                                return next;
                              });
                            } else {
                              setQuantityErrors((current) => ({
                                ...current,
                                [line.id]:
                                  "Whole numbers only. Decimal quantities are not allowed.",
                              }));
                            }
                          }}
                          className={`h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 outline-none focus:ring-4 ${quantityErrors[line.id] ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-slate-300 focus:border-blue-500 focus:ring-blue-100"}`}
                          placeholder="e.g. 2"
                        />
                        {quantityErrors[line.id] && (
                          <p
                            id={`purchase-quantity-error-${line.id}`}
                            role="alert"
                            className="mt-1 text-[11px] font-medium text-red-600"
                          >
                            {quantityErrors[line.id]}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-slate-400">
                          Whole numbers only (1, 2, 3...).
                        </p>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                          Rate (₹) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={line.rate}
                          onChange={(event) =>
                            updateLine(line.id, { rate: event.target.value })
                          }
                          className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                        <p className="mt-1 text-[11px] text-slate-400">
                          Auto-filled from purchase price; editable.
                        </p>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                          Discount (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.discount}
                          onChange={(event) =>
                            updateLine(line.id, {
                              discount: event.target.value,
                            })
                          }
                          className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                    </div>
                    {product && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600">
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                          HSN: {product.hsnSacCode || "—"}
                        </span>
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                          GST: {calc?.gstRate || 0}%
                        </span>
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                          {product.taxType}
                        </span>
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                          Unit: {product.unit || "—"}
                        </span>
                      </div>
                    )}
                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
                      <div>
                        <span className="text-[11px] font-medium text-slate-500">
                          Taxable Value
                        </span>
                        <p className="mt-1 text-sm font-bold tabular-nums text-slate-800">
                          {money(calc?.taxable || 0)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-slate-500">
                          {intraState ? "CGST + SGST" : "IGST"}
                        </span>
                        <p className="mt-1 text-sm font-bold tabular-nums text-slate-800">
                          {money(calc?.tax || 0)}
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-slate-500">
                          GST Rate
                        </span>
                        <p className="mt-1 text-sm font-bold text-slate-800">
                          {calc?.gstRate || 0}%
                        </p>
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-slate-500">
                          Line Total
                        </span>
                        <p className="mt-1 text-sm font-extrabold tabular-nums text-blue-700">
                          {money(calc?.lineTotal || 0)}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
              <button
                type="button"
                onClick={addLine}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-4 text-sm font-bold text-blue-700 transition hover:border-blue-500 hover:bg-blue-50"
              >
                <Plus size={16} /> Add another product row
              </button>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,0.9fr)]">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <FileText size={19} className="text-blue-600" />
                <h2 className="font-bold text-slate-900">Additional Details</h2>
              </div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Other Charges (₹)
              </label>
              <div className="relative">
                <IndianRupee
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={otherCharges}
                  onChange={(event) => setOtherCharges(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
              <p className="mt-1.5 text-xs text-amber-700">
                Other charges are added directly by the current API; no separate
                GST is calculated on them.
              </p>
              <div className="mt-4">
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Notes (Optional)
                </label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Enter purchase remarks, delivery details or internal notes..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-center gap-2">
                <Calculator size={19} className="text-blue-600" />
                <h2 className="font-bold text-slate-900">Purchase Summary</h2>
              </div>
              <div className="mb-4 grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-blue-50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-blue-700">
                    Items
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-blue-950">
                    {selectedLineCount}/{lines.length}
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                    Quantity
                  </p>
                  <p className="mt-1 text-lg font-extrabold text-indigo-950">
                    {quantityTotal.toLocaleString("en-IN", {
                      maximumFractionDigits: 0,
                    })}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                    GST Type
                  </p>
                  <p className="mt-1 truncate text-sm font-extrabold text-emerald-950">
                    {selectedBusiness && selectedSupplier
                      ? intraState
                        ? "CGST/SGST"
                        : "IGST"
                      : "—"}
                  </p>
                </div>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-semibold tabular-nums text-slate-800">
                    {money(totals.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Discount</span>
                  <span className="font-semibold tabular-nums text-slate-800">
                    − {money(totals.discountTotal)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Taxable Value</span>
                  <span className="font-semibold tabular-nums text-slate-800">
                    {money(totals.taxableTotal)}
                  </span>
                </div>
                {intraState ? (
                  <>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">CGST</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {money(totals.cgstTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-slate-500">SGST</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {money(totals.sgstTotal)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">IGST</span>
                    <span className="font-semibold tabular-nums text-slate-800">
                      {money(totals.igstTotal)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Total GST</span>
                  <span className="font-semibold tabular-nums text-slate-800">
                    {money(totals.totalTax)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Other Charges</span>
                  <span className="font-semibold tabular-nums text-slate-800">
                    {money(totals.other)}
                  </span>
                </div>
                <div className="mt-4 border-t border-slate-200 pt-4">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Grand Total
                      </p>
                      <p className="mt-1 text-2xl font-extrabold tracking-tight text-blue-700 tabular-nums">
                        {money(totals.grandTotal)}
                      </p>
                    </div>
                    <span className="rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                      INR
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="sticky bottom-0 z-30 -mx-3 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
            <div className="mx-auto flex max-w-7xl flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <p className="hidden text-xs text-slate-500 sm:block">
                Your draft is saved automatically in this browser.
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Link
                  href="/admin/distributor/purchases"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </Link>
                <button
                  type="submit"
                  disabled={saving || !businesses.length || !suppliers.length}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw size={17} className="animate-spin" />
                  ) : (
                    <Save size={17} />
                  )}
                  {saving ? "Creating Purchase..." : "Save Purchase Draft"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      {showDiscardDraft && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-purchase-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <RotateCcw size={20} />
            </div>
            <h2
              id="discard-purchase-title"
              className="text-lg font-extrabold text-slate-900"
            >
              Discard purchase draft?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This clears all entered supplier, invoice and product details
              saved in this browser. This does not delete any purchase already
              created.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowDiscardDraft(false)}
                className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep Draft
              </button>
              <button
                type="button"
                onClick={discardDraft}
                className="min-h-10 rounded-xl bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700"
              >
                Discard Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
