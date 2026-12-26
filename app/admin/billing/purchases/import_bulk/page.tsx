"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Filter,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  UploadCloud,
  X,
} from "lucide-react";

import {
  extractPdfText,
  type PdfTextExtractionResult,
} from "@/lib/pdf/extractText";

import {
  parsePurchaseTable,
  recalculatePurchaseReconciliation,
  type ParsedPurchaseItem,
  type PurchaseTableParseResult,
} from "@/lib/pdf/parsePurchaseTable";

const money = (value: number | null | undefined) =>
  value === null || value === undefined
    ? "—"
    : `₹${value.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

const numericFields = [
  "mrp",
  "caseQuantity",
  "pcsQuantity",
  "rateInclusiveTax",
  "rate",
  "gstRate",
  "discountPercent",
  "additionalDiscountPercent",
  "amount",
] as const;

type NumericField = (typeof numericFields)[number];

type BusinessProfile = {
  _id: string;
  legalName?: string;
  tradeName?: string;
  state?: string;
  stateCode?: string | number;
  isDefault?: boolean;
};

type Supplier = {
  _id: string;
  name?: string;
  supplierName?: string;
  gstin?: string;
  state?: string;
  stateCode?: string | number;
  isActive?: boolean;
};

type BillingProduct = {
  _id: string;
  name: string;
  sku?: string;
  hsnSacCode?: string;
  gstRate?: number;
  purchasePrice?: number;
  sellingPrice?: number;
  mrp?: number;
  taxType?: "EXCLUSIVE" | "INCLUSIVE";
  unit?: string;
  productType?: "GOODS" | "SERVICE";
  isActive?: boolean;
};

function getId(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  return String(record._id || record.id || "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getList<T>(payload: unknown, key: string): T[] {
  if (!isRecord(payload)) return [];

  const data = payload.data;
  if (Array.isArray(data)) return data as T[];
  if (isRecord(data) && Array.isArray(data[key])) {
    return data[key] as T[];
  }

  const rootList = payload[key];
  return Array.isArray(rootList) ? (rootList as T[]) : [];
}

function normalizeHsn(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

function normalizeUnit(value: unknown): string {
  const unit = String(value ?? "")
    .trim()
    .toUpperCase();
  if (["PC", "PCS", "PIECE", "PIECES"].includes(unit)) return "PCS";
  return unit;
}

function getProductMappingIssues(
  item: ParsedPurchaseItem,
  product: BillingProduct | undefined
): string[] {
  if (!product) return ["Billing product mapping is required."];

  const issues: string[] = [];
  if (normalizeHsn(item.hsnCode) !== normalizeHsn(product.hsnSacCode)) {
    issues.push("HSN does not match the selected billing product.");
  }
  if (Number(item.gstRate) !== Number(product.gstRate)) {
    issues.push("GST rate does not match the selected billing product.");
  }
  if (normalizeUnit(product.unit) !== "PCS") {
    issues.push(`Product unit is ${product.unit || "not set"}, not PCS.`);
  }
  if (product.productType && product.productType !== "GOODS") {
    issues.push("Only GOODS products can be mapped to purchase stock rows.");
  }
  return issues;
}

function normalizeProductName(value: string): string {
  return value
    .normalize("NFKD")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function isCompatibleBillingProduct(
  item: ParsedPurchaseItem,
  product: BillingProduct
): boolean {
  return (
    Boolean(normalizeHsn(item.hsnCode)) &&
    normalizeHsn(item.hsnCode) === normalizeHsn(product.hsnSacCode) &&
    item.gstRate !== null &&
    Number(item.gstRate) === Number(product.gstRate) &&
    normalizeUnit(product.unit) === "PCS" &&
    (!product.productType || product.productType === "GOODS")
  );
}

function getProductNameSimilarity(left: string, right: string): number {
  const a = normalizeProductName(left);
  const b = normalizeProductName(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    return Math.min(a.length, b.length) / Math.max(a.length, b.length);
  }

  const tokensA = new Set(left.toUpperCase().match(/[A-Z0-9]+/g) || []);
  const tokensB = new Set(right.toUpperCase().match(/[A-Z0-9]+/g) || []);
  if (!tokensA.size || !tokensB.size) return 0;
  const intersection = [...tokensA].filter((token) =>
    tokensB.has(token)
  ).length;
  const union = new Set([...tokensA, ...tokensB]).size;
  return union ? intersection / union : 0;
}

function findAutomaticProductMatch(
  item: ParsedPurchaseItem,
  products: BillingProduct[]
): BillingProduct | undefined {
  const normalizedName = normalizeProductName(item.description);
  if (!normalizedName) return undefined;

  const matches = products.filter(
    (product) =>
      isCompatibleBillingProduct(item, product) &&
      normalizeProductName(product.name) === normalizedName
  );

  // Auto-select only one unique exact name + HSN + GST + unit match.
  return matches.length === 1 ? matches[0] : undefined;
}

const MIN_PRODUCT_NAME_SIMILARITY = 0.35;

function getSuggestedProductMatches(
  item: ParsedPurchaseItem,
  products: BillingProduct[]
): Array<{ product: BillingProduct; score: number }> {
  if (!item.description.trim()) return [];

  return (
    products
      .filter((product) => isCompatibleBillingProduct(item, product))
      .map((product) => ({
        product,
        score: getProductNameSimilarity(item.description, product.name),
      }))
      // HSN/GST alone is not enough: hide unrelated products.
      .filter((match) => match.score >= MIN_PRODUCT_NAME_SIMILARITY)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
  );
}

function isEmptyPurchaseRow(item: ParsedPurchaseItem): boolean {
  return (
    !item.description.trim() &&
    !normalizeHsn(item.hsnCode) &&
    numericFields.every(
      (field) => item[field] === null || item[field] === undefined
    )
  );
}

function NumberInput({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <input
      type="number"
      step="any"
      value={value ?? ""}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === "") return onChange(null);

        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return onChange(null);

        onChange(parsed);
      }}
      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
    />
  );
}

type SearchOption = {
  value: string;
  label: string;
  description?: string;
  keywords?: string;
  status?: "match" | "check";
};

type PurchaseDraftResult = {
  purchaseNumber?: string;
  supplierInvoiceNumber?: string;
  grandTotal?: number | null;
  purchaseStatus?: string;
};

function SearchableSelect({
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  emptyMessage = "No matching options found.",
}: {
  value: string;
  options: SearchOption[];
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  emptyMessage?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listboxId = useId();
  const selected = options.find((option) => option.value === value);
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = options
    .filter((option) =>
      `${option.label} ${option.description || ""} ${option.keywords || ""}`
        .toLowerCase()
        .includes(normalizedQuery)
    )
    .slice(0, 50);

  const choose = (option: SearchOption) => {
    onChange(option.value);
    setQuery("");
    setOpen(false);
  };

  return (
    <div
      className="relative w-full"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          size={16}
        />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-haspopup="listbox"
          aria-autocomplete="list"
          value={open ? query : selected?.label || ""}
          disabled={disabled}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
            if (event.key === "Enter" && open && filtered[0]) {
              event.preventDefault();
              choose(filtered[0]);
            }
          }}
          className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-10 text-sm font-medium text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
        />
        <ChevronDown
          className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition ${open ? "rotate-180" : ""}`}
          size={16}
        />
        {value && !disabled && !open && (
          <button
            type="button"
            aria-label="Clear selection"
            onClick={() => onChange("")}
            className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div
        id={listboxId}
        role="listbox"
        aria-label="Billing product options"
        hidden={!open || disabled}
        className="absolute z-40 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10"
      >
        {filtered.length === 0 ? (
          <p className="px-3 py-5 text-center text-sm text-slate-500">
            {emptyMessage}
          </p>
        ) : (
          filtered.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
              className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-blue-50 ${option.value === value ? "bg-blue-50" : ""}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-800">
                  {option.label}
                </span>
                {option.description && (
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {option.description}
                  </span>
                )}
              </span>
              {option.status && (
                <span
                  className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold tracking-wide ${option.status === "match" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}
                >
                  {option.status === "match" ? "MATCH" : "CHECK"}
                </span>
              )}
            </button>
          ))
        )}
        {options.length > filtered.length && (
          <p className="px-3 py-2 text-center text-[11px] text-slate-400">
            Showing first {filtered.length} results. Refine your search for more
            precise results.
          </p>
        )}
      </div>
    </div>
  );
}

export default function PDFImportTestPage() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<PdfTextExtractionResult | null>(null);
  const [parsedResult, setParsedResult] =
    useState<PurchaseTableParseResult | null>(null);
  const [editableItems, setEditableItems] = useState<ParsedPurchaseItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showCoordinates, setShowCoordinates] = useState(false);
  const [showExtractedText, setShowExtractedText] = useState(false);

  const [progress, setProgress] = useState({
    pageNumber: 0,
    totalPages: 0,
    status: "",
  });

  const [businessProfiles, setBusinessProfiles] = useState<BusinessProfile[]>(
    []
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<BillingProduct[]>([]);
  const [businessProfileId, setBusinessProfileId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [otherCharges, setOtherCharges] = useState<number | null>(0);
  const [notes, setNotes] = useState("");
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [draftSuccess, setDraftSuccess] = useState<PurchaseDraftResult | null>(
    null
  );
  const [productMappings, setProductMappings] = useState<
    Record<number, string>
  >({});
  const [creatingProductRows, setCreatingProductRows] = useState<
    Record<number, boolean>
  >({});
  const [productCreateErrors, setProductCreateErrors] = useState<
    Record<number, string>
  >({});
  const [newProductSellingPrices, setNewProductSellingPrices] = useState<
    Record<number, string>
  >({});
  const [productCreateSuccess, setProductCreateSuccess] = useState<
    Record<number, string>
  >({});
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [rowSearch, setRowSearch] = useState("");
  const [mappingFilter, setMappingFilter] = useState<
    "ALL" | "MAPPED" | "UNMAPPED" | "ISSUES"
  >("ALL");

  // Resolve the selected entities from the currently loaded, profile-scoped lists.
  const selectedBusiness = useMemo(
    () =>
      businessProfiles.find((profile) => getId(profile) === businessProfileId),
    [businessProfiles, businessProfileId]
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((supplier) => getId(supplier) === supplierId),
    [suppliers, supplierId]
  );

  // null means state information is insufficient; do not incorrectly label it IGST.
  const intraState = useMemo<boolean | null>(() => {
    if (!selectedBusiness || !selectedSupplier) return null;

    const businessCode = String(selectedBusiness.stateCode ?? "").trim();
    const supplierCode = String(selectedSupplier.stateCode ?? "").trim();

    if (businessCode && supplierCode) {
      return businessCode.padStart(2, "0") === supplierCode.padStart(2, "0");
    }

    const normalizeState = (value?: string) =>
      String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
    const businessState = normalizeState(selectedBusiness.state);
    const supplierState = normalizeState(selectedSupplier.state);

    if (businessState && supplierState) return businessState === supplierState;
    return null;
  }, [selectedBusiness, selectedSupplier]);

  useEffect(() => {
    let active = true;

    async function loadBusinessProfiles() {
      setProfilesLoading(true);
      setOptionsError("");
      try {
        const response = await fetch("/api/admin/billing/business-profile");
        const payload = await response.json();
        if (!response.ok || payload?.success === false) {
          throw new Error(
            payload?.message || "Business profiles could not be loaded."
          );
        }

        const list = getList<BusinessProfile>(payload, "profiles");
        if (!active) return;

        setBusinessProfiles(list);
        const defaultProfile =
          list.find((profile) => profile.isDefault) ||
          (list.length === 1 ? list[0] : null);

        if (defaultProfile) setBusinessProfileId(getId(defaultProfile));
      } catch (err) {
        if (active) {
          setOptionsError(
            err instanceof Error
              ? err.message
              : "Business profiles load failed."
          );
        }
      } finally {
        if (active) setProfilesLoading(false);
      }
    }

    loadBusinessProfiles();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadBusinessOptions() {
      setSuppliers([]);
      setProducts([]);
      setSupplierId("");
      setProductMappings({});
      setCreatingProductRows({});
      setProductCreateErrors({});
      setProductCreateSuccess({});
      setOptionsError("");

      if (!businessProfileId) {
        setOptionsLoading(false);
        return;
      }

      setOptionsLoading(true);
      try {
        const query = `businessProfileId=${encodeURIComponent(businessProfileId)}&page=1&limit=100`;
        const [supplierResponse, productResponse] = await Promise.all([
          fetch(`/api/admin/billing/suppliers?${query}`),
          fetch(`/api/admin/billing/products?${query}`),
        ]);

        const [supplierPayload, productPayload] = await Promise.all([
          supplierResponse.json(),
          productResponse.json(),
        ]);

        if (!supplierResponse.ok || supplierPayload?.success === false) {
          throw new Error(
            supplierPayload?.message || "Suppliers could not be loaded."
          );
        }
        if (!productResponse.ok || productPayload?.success === false) {
          throw new Error(
            productPayload?.message || "Billing products could not be loaded."
          );
        }

        let supplierList = getList<Supplier>(supplierPayload, "suppliers");
        let productList = getList<BillingProduct>(productPayload, "products");

        const supplierPages = Math.max(
          1,
          Number(supplierPayload?.data?.totalPages || 1)
        );
        const productPages = Math.max(
          1,
          Number(productPayload?.data?.totalPages || 1)
        );

        if (supplierPages > 1 || productPages > 1) {
          const supplierRequests = Array.from(
            { length: supplierPages - 1 },
            (_, i) =>
              fetch(
                `/api/admin/billing/suppliers?${query.replace("page=1", `page=${i + 2}`)}`
              ).then((res) => res.json())
          );
          const productRequests = Array.from(
            { length: productPages - 1 },
            (_, i) =>
              fetch(
                `/api/admin/billing/products?${query.replace("page=1", `page=${i + 2}`)}`
              ).then(async (res) => {
                const payload = await res.json();
                if (!res.ok || payload?.success === false) {
                  throw new Error(
                    payload?.message || "Unable to load product page."
                  );
                }
                return payload;
              })
          );

          const [moreSuppliers, moreProducts] = await Promise.all([
            Promise.all(supplierRequests),
            Promise.all(productRequests),
          ]);

          supplierList = supplierList.concat(
            ...moreSuppliers.map((payload) =>
              getList<Supplier>(payload, "suppliers")
            )
          );
          productList = productList.concat(
            ...moreProducts.map((payload) =>
              getList<BillingProduct>(payload, "products")
            )
          );
        }

        if (!active) return;
        setSuppliers(supplierList.filter((item) => item.isActive !== false));
        setProducts(
          productList.filter(
            (item) =>
              item.isActive !== false &&
              (!item.productType || item.productType === "GOODS")
          )
        );
      } catch (err) {
        if (active) {
          setOptionsError(
            err instanceof Error
              ? err.message
              : "Supplier/product loading failed."
          );
        }
      } finally {
        if (active) setOptionsLoading(false);
      }
    }

    loadBusinessOptions();
    return () => {
      active = false;
    };
  }, [businessProfileId]);

  useEffect(() => {
    if (!products.length || !editableItems.length) return;

    setProductMappings((previous) => {
      const next = { ...previous };
      let changed = false;

      editableItems.forEach((item, index) => {
        // Never overwrite an existing manual selection.
        if (next[index]) return;

        const matchedProduct = findAutomaticProductMatch(item, products);

        if (matchedProduct) {
          next[index] = getId(matchedProduct);
          changed = true;
        }
      });

      return changed ? next : previous;
    });
  }, [editableItems, products]);

  const liveReconciliation = useMemo(() => {
    if (!parsedResult) return null;

    return recalculatePurchaseReconciliation(
      editableItems,
      parsedResult.reconciliation
    );
  }, [editableItems, parsedResult]);

  function clearResults() {
    setResult(null);
    setParsedResult(null);
    setEditableItems([]);
    setProductMappings({});
    setCreatingProductRows({});
    setProductCreateErrors({});
    setProductCreateSuccess({});
    setDraftError("");
    setDraftSuccess(null);
    setError("");
    setProgress({ pageNumber: 0, totalPages: 0, status: "" });
  }

  async function handleExtract() {
    if (!file) {
      setError("Please select a PDF file.");
      return;
    }

    try {
      setLoading(true);
      clearResults();

      const data = await extractPdfText(file, {
        onProgress: (value) => {
          setProgress({
            pageNumber: value.pageNumber,
            totalPages: value.totalPages,
            status: value.status,
          });
        },
        onOCRProgress: (value) => {
          setProgress((previous) => ({
            ...previous,
            status: `${value.status} (${Math.round(value.progress * 100)}%)`,
          }));
        },
      });

      const parsed = parsePurchaseTable(data.pages);
      const nonEmptyItems = parsed.items.filter(
        (item) => !isEmptyPurchaseRow(item)
      );
      const cleanedParsed: PurchaseTableParseResult = {
        ...parsed,
        items: nonEmptyItems,
        totalRows: nonEmptyItems.length,
      };

      setResult(data);
      setParsedResult(cleanedParsed);
      setEditableItems(nonEmptyItems.map((item) => ({ ...item })));
      setProductMappings({});
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "PDF extraction or parsing failed."
      );
    } finally {
      setLoading(false);
    }
  }

  function updateText(
    index: number,
    field: "description" | "hsnCode",
    value: string
  ) {
    setEditableItems((previous) =>
      previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  }

  function updateNumber(
    index: number,
    field: NumericField,
    value: number | null
  ) {
    setEditableItems((previous) =>
      previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  }

  function addProductRow() {
    setEditableItems((previous) => [
      ...previous,
      {
        srNo: previous.reduce((max, item) => Math.max(max, item.srNo), 0) + 1,
        description: "",
        mrp: null,
        hsnCode: "",
        caseQuantity: null,
        pcsQuantity: null,
        rateInclusiveTax: null,
        rate: null,
        gstRate: null,
        discountPercent: null,
        additionalDiscountPercent: null,
        amount: null,
        raw: {},
      },
    ]);
  }

  function deleteProductRow(index: number) {
    setEditableItems((previous) =>
      previous.filter((_, itemIndex) => itemIndex !== index)
    );
    setProductMappings((previous) => {
      const next: Record<number, string> = {};
      Object.entries(previous).forEach(([key, value]) => {
        const oldIndex = Number(key);
        if (oldIndex < index) next[oldIndex] = value;
        if (oldIndex > index) next[oldIndex - 1] = value;
      });
      return next;
    });
    setNewProductSellingPrices((previous) => {
      const next: Record<number, string> = {};
      Object.entries(previous).forEach(([key, value]) => {
        const oldIndex = Number(key);
        if (oldIndex < index) next[oldIndex] = value;
        if (oldIndex > index) next[oldIndex - 1] = value;
      });
      return next;
    });
  }

  const getMappedProduct = useCallback(
    (index: number): BillingProduct | undefined => {
      const selectedId = productMappings[index];
      return products.find((product) => getId(product) === selectedId);
    },
    [products, productMappings]
  );

  function updateProductMapping(index: number, productId: string) {
    setProductMappings((previous) => ({ ...previous, [index]: productId }));
  }

  async function handleCreateBillingProduct(index: number) {
    const item = editableItems[index];
    if (!item) return;

    setProductCreateErrors((previous) => ({ ...previous, [index]: "" }));
    setProductCreateSuccess((previous) => ({ ...previous, [index]: "" }));

    const purchasePrice = Number(item.rate ?? 0);
    const mrp = Number(item.mrp ?? 0);
    const sellingPriceRaw = newProductSellingPrices[index] ?? "";
    const sellingPrice = Number(sellingPriceRaw);
    const gstRate = Number(item.gstRate);
    const hsnSacCode = normalizeHsn(item.hsnCode);

    if (!businessProfileId) {
      setProductCreateErrors((previous) => ({
        ...previous,
        [index]: "Select a Business Profile first.",
      }));
      return;
    }
    if (!item.description.trim() || !/^\d{4,8}$/.test(hsnSacCode)) {
      setProductCreateErrors((previous) => ({
        ...previous,
        [index]: "Valid product name and 4–8 digit HSN are required.",
      }));
      return;
    }
    if (![0, 0.1, 0.25, 3, 5, 12, 18, 28].includes(gstRate)) {
      setProductCreateErrors((previous) => ({
        ...previous,
        [index]: "A valid GST rate is required.",
      }));
      return;
    }
    if (
      !Number.isFinite(purchasePrice) ||
      purchasePrice <= 0 ||
      !Number.isFinite(mrp) ||
      mrp <= 0
    ) {
      setProductCreateErrors((previous) => ({
        ...previous,
        [index]: "Valid Purchase Rate and MRP are required.",
      }));
      return;
    }
    if (
      sellingPriceRaw.trim() === "" ||
      !Number.isFinite(sellingPrice) ||
      sellingPrice <= 0
    ) {
      setProductCreateErrors((previous) => ({
        ...previous,
        [index]: "Enter a valid Selling Price manually.",
      }));
      return;
    }

    setCreatingProductRows((previous) => ({ ...previous, [index]: true }));
    try {
      const response = await fetch("/api/admin/billing/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessProfileId,
          name: item.description.trim(),
          description: item.description.trim(),
          productType: "GOODS",
          hsnSacCode,
          unit: "PCS",
          gstRate,
          purchasePrice,
          sellingPrice,
          mrp,
          taxType: "EXCLUSIVE",
          openingStock: 0,
          sku: "",
          isActive: true,
        }),
      });
      const payload = await response.json();
      if (!response.ok || payload?.success === false) {
        throw new Error(
          payload?.message || "Billing product could not be created."
        );
      }

      const created = payload?.data as BillingProduct | undefined;
      const createdId = getId(created);
      if (!created || !createdId) {
        throw new Error(
          "Product was created but the API did not return its ID. Refresh products before continuing."
        );
      }

      setProducts((previous) => [
        created,
        ...previous.filter((product) => getId(product) !== createdId),
      ]);
      setProductMappings((previous) => ({ ...previous, [index]: createdId }));
      setProductCreateSuccess((previous) => ({
        ...previous,
        [index]: `Created and mapped. Purchase Price ₹${purchasePrice.toFixed(2)} · Selling Price ₹${sellingPrice.toFixed(2)} · MRP ₹${mrp.toFixed(2)} · Opening Stock 0 PCS.`,
      }));
    } catch (err) {
      setProductCreateErrors((previous) => ({
        ...previous,
        [index]:
          err instanceof Error
            ? err.message
            : "Billing product creation failed.",
      }));
    } finally {
      setCreatingProductRows((previous) => ({ ...previous, [index]: false }));
    }
  }

  const validationErrors = useMemo(() => {
    const errors: string[] = [];

    if (!businessProfileId) errors.push("Select a Business Profile.");
    if (!supplierId) errors.push("Select a Supplier.");
    if (!supplierInvoiceNumber.trim())
      errors.push("Supplier invoice number is required.");
    if (!purchaseDate || Number.isNaN(new Date(purchaseDate).getTime()))
      errors.push("Valid supplier invoice date is required.");
    if (dueDate && Number.isNaN(new Date(dueDate).getTime()))
      errors.push("Due date is invalid.");
    if (
      otherCharges === null ||
      !Number.isFinite(otherCharges) ||
      otherCharges < 0
    )
      errors.push("Other charges must be zero or a positive amount.");
    if (editableItems.length === 0)
      errors.push("At least one product row is required.");

    editableItems.forEach((item, index) => {
      const row = index + 1;

      if (!item.description.trim()) {
        errors.push(`Row ${row}: Product description is required.`);
      }

      if (!/^\d{4,8}$/.test(item.hsnCode.trim())) {
        errors.push(`Row ${row}: HSN must contain 4 to 8 digits.`);
      }

      if (item.pcsQuantity === null || item.pcsQuantity <= 0) {
        errors.push(`Row ${row}: PCS quantity must be greater than zero.`);
      }

      if (item.amount === null || item.amount < 0) {
        errors.push(`Row ${row}: Valid amount is required.`);
      }

      if (
        item.gstRate === null ||
        ![0, 0.1, 0.25, 3, 5, 12, 18, 28].includes(item.gstRate)
      ) {
        errors.push(`Row ${row}: GST rate is missing or unsupported.`);
      }

      if (
        item.discountPercent !== null &&
        (item.discountPercent < 0 || item.discountPercent > 100)
      ) {
        errors.push(`Row ${row}: Discount must be between 0 and 100%.`);
      }

      if (
        item.additionalDiscountPercent !== null &&
        (item.additionalDiscountPercent < 0 ||
          item.additionalDiscountPercent > 100)
      ) {
        errors.push(
          `Row ${row}: Additional discount must be between 0 and 100%.`
        );
      }

      const mappedProduct = getMappedProduct(index);
      getProductMappingIssues(item, mappedProduct).forEach((issue) => {
        errors.push(`Row ${row}: ${issue}`);
      });
    });

    return errors;
  }, [
    editableItems,
    businessProfileId,
    supplierId,
    supplierInvoiceNumber,
    purchaseDate,
    dueDate,
    otherCharges,
    getMappedProduct,
  ]);

  async function handleCreateDraft() {
    setDraftError("");
    setDraftSuccess(null);

    if (validationErrors.length > 0) {
      setDraftError(
        "Please resolve all validation issues before creating the Purchase Draft."
      );
      return;
    }

    if (!reconciliationMatched) {
      setDraftError(
        "Invoice reconciliation must match the supplier PDF before creating a draft. Review the product amounts and invoice totals first."
      );
      return;
    }

    const selectedSupplier = suppliers.find(
      (supplier) => getId(supplier) === supplierId
    );
    if (!selectedSupplier) {
      setDraftError(
        "Selected supplier is no longer available. Please select it again."
      );
      return;
    }

    try {
      setCreatingDraft(true);

      const payloadItems = editableItems.map((item, index) => {
        const product = getMappedProduct(index);

        if (!product) {
          throw new Error(
            `Row ${index + 1}: Billing product mapping is missing.`
          );
        }

        // PDF Rate is the per-unit purchase rate.
        // Do not apply PDF discounts again.
        const rate = Number(item.rate);
        const quantity = Number(item.pcsQuantity);

        if (
          !Number.isFinite(rate) ||
          rate < 0 ||
          !Number.isFinite(quantity) ||
          quantity <= 0
        ) {
          throw new Error(
            `Row ${index + 1}: Invalid purchase rate or quantity.`
          );
        }

        return {
          productId: getId(product),
          quantity,
          rate,
          discount: 0,
          taxType: "EXCLUSIVE" as const,
          // MARG row Amount includes GST; PARVATI row Amount is taxable value.
          ...(parsedResult?.reconciliation.productAmountIncludesGst
            ? { lineAmountInclusive: Number(item.amount) }
            : { lineAmountTaxable: Number(item.amount) }),
        };
      });

      const body = {
        businessProfileId,
        supplierId,
        supplierInvoiceNumber: supplierInvoiceNumber.trim(),
        purchaseDate,
        dueDate: dueDate || null,
        items: payloadItems,
        otherCharges: otherCharges ?? 0,
        roundOff: liveReconciliation?.roundOff ?? 0,
        notes: notes.trim(),
      };

      const response = await fetch("/api/admin/billing/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload: unknown = await response.json();
      const payloadRecord = isRecord(payload) ? payload : {};
      const responseMessage =
        typeof payloadRecord.message === "string"
          ? payloadRecord.message
          : "Purchase Draft could not be created.";

      if (!response.ok || payloadRecord.success === false) {
        if (response.status === 409) {
          throw new Error(
            typeof payloadRecord.message === "string"
              ? payloadRecord.message
              : "This supplier invoice is already imported. Duplicate invoices are not allowed."
          );
        }
        throw new Error(responseMessage);
      }

      const responseData = isRecord(payloadRecord.data)
        ? payloadRecord.data
        : payloadRecord;
      const purchaseData = isRecord(responseData.purchase)
        ? responseData.purchase
        : responseData;
      const grandTotalValue = Number(purchaseData.grandTotal);

      setDraftSuccess({
        purchaseNumber:
          typeof purchaseData.purchaseNumber === "string"
            ? purchaseData.purchaseNumber
            : undefined,
        supplierInvoiceNumber:
          typeof purchaseData.supplierInvoiceNumber === "string"
            ? purchaseData.supplierInvoiceNumber
            : undefined,
        grandTotal: Number.isFinite(grandTotalValue) ? grandTotalValue : null,
        purchaseStatus:
          typeof purchaseData.purchaseStatus === "string"
            ? purchaseData.purchaseStatus
            : undefined,
      });
    } catch (err) {
      setDraftError(
        err instanceof Error ? err.message : "Purchase Draft creation failed."
      );
    } finally {
      setCreatingDraft(false);
    }
  }

  const reconciliationMatched =
    liveReconciliation?.taxableMatched === true &&
    liveReconciliation?.invoiceMatched === true;

  const reviewRows = useMemo(() => {
    return editableItems.map((item, index) => {
      const mappedProduct = products.find(
        (product) => getId(product) === productMappings[index]
      );
      const issues = getProductMappingIssues(item, mappedProduct);
      const status = !mappedProduct
        ? "UNMAPPED"
        : issues.length
          ? "ISSUES"
          : "MAPPED";
      return { item, index, mappedProduct, issues, status };
    });
  }, [editableItems, products, productMappings]);

  const mappedCount = reviewRows.filter(
    (row) => row.status === "MAPPED"
  ).length;
  const unmappedCount = reviewRows.filter(
    (row) => row.status === "UNMAPPED"
  ).length;
  const mappingIssueCount = reviewRows.filter(
    (row) => row.status === "ISSUES"
  ).length;
  const filteredReviewRows = reviewRows.filter((row) => {
    const query = rowSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      `${row.item.description} ${row.item.hsnCode} ${row.mappedProduct?.name || ""} ${row.mappedProduct?.sku || ""}`
        .toLowerCase()
        .includes(query);
    const matchesFilter =
      mappingFilter === "ALL" || row.status === mappingFilter;
    return matchesSearch && matchesFilter;
  });

  const chooseImportFile = (candidate?: File | null) => {
    if (!candidate) return;
    const isPdf =
      candidate.type === "application/pdf" ||
      candidate.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Please choose a valid PDF file.");
      return;
    }
    setError("");
    setDraftError("");
    setFile(candidate);
    clearResults();
  };

  const handleExportCsv = () => {
    if (!editableItems.length) return;
    const headers = [
      "S.No",
      "Description",
      "Mapped Product",
      "MRP",
      "HSN",
      "Case Quantity",
      "PCS Quantity",
      "Rate Inclusive Tax",
      "Rate",
      "GST Rate",
      "Discount %",
      "Additional Discount %",
      "Amount",
    ];
    const rows = editableItems.map((item, index) => [
      item.srNo,
      item.description,
      products.find((product) => getId(product) === productMappings[index])
        ?.name || "",
      item.mrp ?? "",
      item.hsnCode,
      item.caseQuantity ?? "",
      item.pcsQuantity ?? "",
      item.rateInclusiveTax ?? "",
      item.rate ?? "",
      item.gstRate ?? "",
      item.discountPercent ?? "",
      item.additionalDiscountPercent ?? "",
      item.amount ?? "",
    ]);
    const csvCell = (value: string | number) => {
      let text = String(value ?? "");
      if (typeof value === "string" && /^[\s]*[=+@-]/.test(text))
        text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = [headers, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(supplierInvoiceNumber || "purchase-import").replace(/[^a-z0-9-_]/gi, "_")}-review.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const workflowStep = draftSuccess ? 4 : parsedResult ? 3 : file ? 2 : 1;

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-4 text-slate-900 sm:px-5 sm:py-6 lg:px-8">
      <div className="mx-auto max-w-screen-2xl space-y-5 sm:space-y-6">
        {/* Page Header */}
        <header className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 px-5 py-6 text-white sm:px-7 sm:py-7">
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div className="min-w-0">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-blue-100">
                  <Sparkles size={14} /> SMART PURCHASE WORKSPACE
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Universal PDF Purchase Import
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
                  Upload supplier invoices, extract PDF/OCR data, safely map
                  Billing Products and reconcile totals before creating a
                  purchase draft.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <div className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                    Rows parsed
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">
                    {editableItems.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">
                    Mapped safely
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">
                    {mappedCount}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4 sm:gap-3 sm:p-4">
            {[
              {
                number: 1,
                label: "Purchase details",
                done: Boolean(
                  businessProfileId &&
                  supplierId &&
                  supplierInvoiceNumber.trim()
                ),
              },
              { number: 2, label: "Upload & extract", done: Boolean(result) },
              {
                number: 3,
                label: "Review & mapping",
                done: Boolean(parsedResult && validationErrors.length === 0),
              },
              {
                number: 4,
                label: "Reconciliation",
                done: Boolean(reconciliationMatched),
              },
            ].map((step) => (
              <div
                key={step.number}
                className={`flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2.5 ${workflowStep >= step.number ? "border-blue-200 bg-blue-50" : "border-slate-200 bg-slate-50"}`}
              >
                <span
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${step.done ? "bg-emerald-600 text-white" : workflowStep >= step.number ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"}`}
                >
                  {step.done ? <CheckCircle2 size={15} /> : step.number}
                </span>
                <span
                  className={`truncate text-xs font-semibold sm:text-sm ${workflowStep >= step.number ? "text-slate-800" : "text-slate-500"}`}
                >
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </header>

        {/* Purchase Details */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex items-start gap-3 border-b border-slate-100 pb-4">
            <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700">
              <Building2 size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                Purchase & Supplier Details
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
                Choose the business and supplier first. Their business state and
                supplier state determine the GST supply type.
              </p>
            </div>
          </div>

          {optionsError && (
            <div
              role="alert"
              className="mb-4 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              {optionsError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Business Profile <span className="text-red-500">*</span>
              </label>
              <SearchableSelect
                value={businessProfileId}
                disabled={profilesLoading}
                placeholder={
                  profilesLoading
                    ? "Loading business profiles..."
                    : "Search business name / trade name / GSTIN"
                }
                onChange={setBusinessProfileId}
                options={businessProfiles.map((profile) => ({
                  value: getId(profile),
                  label:
                    profile.tradeName || profile.legalName || getId(profile),
                  description:
                    profile.legalName && profile.tradeName
                      ? profile.legalName
                      : "Business profile",
                  keywords: getId(profile),
                }))}
                emptyMessage="No business profile found."
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Supplier <span className="text-red-500">*</span>
              </label>
              <SearchableSelect
                value={supplierId}
                disabled={!businessProfileId || optionsLoading}
                placeholder={
                  optionsLoading
                    ? "Loading suppliers..."
                    : "Search supplier name / GSTIN"
                }
                onChange={setSupplierId}
                options={suppliers.map((supplier) => ({
                  value: getId(supplier),
                  label:
                    supplier.name || supplier.supplierName || getId(supplier),
                  description: supplier.gstin
                    ? `GSTIN: ${supplier.gstin}`
                    : "Unregistered supplier / GSTIN not set",
                  keywords: `${supplier.name || ""} ${supplier.supplierName || ""} ${supplier.gstin || ""}`,
                }))}
                emptyMessage="No supplier found for this business profile."
              />
              {businessProfileId &&
                !optionsLoading &&
                suppliers.length === 0 && (
                  <p className="mt-2 text-xs font-medium text-amber-700">
                    No active suppliers found for this business.
                  </p>
                )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Supplier Invoice Number <span className="text-red-500">*</span>
              </label>
              <input
                value={supplierInvoiceNumber}
                onChange={(event) =>
                  setSupplierInvoiceNumber(event.target.value)
                }
                placeholder="e.g. LA/26-27/139"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Invoice Date <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <CalendarDays
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(event) => setPurchaseDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Due Date
              </label>
              <div className="relative">
                <CalendarDays
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  size={16}
                />
                <input
                  type="date"
                  min={purchaseDate || undefined}
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Other Charges (₹)
              </label>
              <NumberInput value={otherCharges} onChange={setOtherCharges} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Purchase Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Optional notes for this purchase draft"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm">
              <Truck className="shrink-0 text-blue-600" size={18} />
              <div>
                <p className="font-semibold text-slate-800">GST Supply Type</p>
                <p className="text-xs text-slate-500">
                  {!selectedBusiness || !selectedSupplier
                    ? "Select business and supplier"
                    : intraState === null
                      ? "State details unavailable · verify GST type"
                      : intraState
                        ? "Intra-State · CGST + SGST"
                        : "Inter-State · IGST"}
                </p>
              </div>
            </div>
          </div>
          {optionsLoading && (
            <p className="mt-3 flex items-center gap-2 text-xs font-medium text-blue-700">
              <Loader2 size={14} className="animate-spin" /> Loading suppliers
              and Billing Products for selected business...
            </p>
          )}
        </section>

        {/* PDF Drop Zone */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex items-start gap-3">
            <div className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
              <UploadCloud size={21} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                Upload Supplier Invoice PDF
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
                Choose a PDF or drag it into the upload area. Text-based and
                scanned PDFs are processed with the existing extraction/OCR
                pipeline.
              </p>
            </div>
          </div>
          <div
            onDragEnter={(event) => {
              event.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              if (event.currentTarget === event.target)
                setIsDraggingFile(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsDraggingFile(false);
              chooseImportFile(event.dataTransfer.files?.[0]);
            }}
            className={`rounded-2xl border-2 border-dashed p-5 text-center transition sm:p-8 ${isDraggingFile ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/50"}`}
          >
            <input
              id="purchase-pdf-upload"
              type="file"
              accept=".pdf,application/pdf"
              disabled={loading}
              onChange={(event) => chooseImportFile(event.target.files?.[0])}
              className="sr-only"
            />
            <label
              htmlFor="purchase-pdf-upload"
              className={`mx-auto flex max-w-xl cursor-pointer flex-col items-center ${loading ? "pointer-events-none opacity-50" : ""}`}
            >
              <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-blue-700 shadow-sm">
                <FileText size={28} />
              </span>
              <span className="mt-3 text-sm font-bold text-slate-800">
                {isDraggingFile
                  ? "Drop PDF to upload"
                  : file
                    ? file.name
                    : "Drag & drop your supplier PDF here"}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                {file
                  ? `${(file.size / 1024 / 1024).toFixed(2)} MB · PDF selected`
                  : "or click to browse from your device"}
              </span>
              <span className="mt-4 inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 shadow-sm">
                <UploadCloud size={16} /> Browse PDF
              </span>
            </label>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-xs text-slate-500">
              {file ? (
                <span className="break-all">
                  Selected file:{" "}
                  <strong className="text-slate-700">{file.name}</strong>
                </span>
              ) : (
                "Only PDF files are accepted. Your original supplier PDF remains the reference document."
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  clearResults();
                }}
                disabled={!file || loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <X size={15} /> Clear File
              </button>
              <button
                type="button"
                onClick={handleExtract}
                disabled={!file || loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" /> Processing
                    PDF...
                  </>
                ) : (
                  <>
                    <Sparkles size={16} /> Extract & Parse PDF
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Processing Progress */}
        {loading && (
          <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-blue-950">
                  {progress.status || "Starting PDF processing..."}
                </p>
                <p className="mt-1 text-xs text-blue-700">
                  Please keep this page open while extraction and OCR are
                  running.
                </p>
              </div>
              <RefreshCw
                size={22}
                className="shrink-0 animate-spin text-blue-700"
              />
            </div>
            {progress.totalPages > 0 && (
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs font-semibold text-blue-800">
                  <span>Page processing</span>
                  <span>
                    {progress.pageNumber} / {progress.totalPages}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-blue-100">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{
                      width: `${Math.min(100, (progress.pageNumber / progress.totalPages) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </section>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Import processing error</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}

        {/* Extraction Summary */}
        {result && (
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  PDF format
                </p>
                <FileCheck2 className="text-blue-600" size={20} />
              </div>
              <p className="mt-2 text-xl font-extrabold text-slate-900">
                {result.pdfType}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Detected document type
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Total pages
                </p>
                <FileText className="text-violet-600" size={20} />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">
                {result.totalPages}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Pages processed from PDF
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  OCR pages
                </p>
                <Sparkles className="text-amber-600" size={20} />
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900">
                {result.ocrPages.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Pages requiring OCR extraction
              </p>
            </div>
          </section>
        )}

        {/* Product Review & Mapping */}
        {parsedResult && (
          <section className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Review & Map Purchase Products
                  </h2>
                  <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-800">
                    Smart mapping
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                  Review every extracted row. Only a unique exact match with
                  matching HSN, GST and PCS unit is auto-selected.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={!editableItems.length}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Download size={15} /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={addProductRow}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  <Plus size={16} /> Add Product Row
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50 p-3 sm:grid-cols-4 sm:p-4">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Parsed rows
                </p>
                <p className="mt-1 text-xl font-extrabold text-slate-900">
                  {editableItems.length}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                  Mapped & verified
                </p>
                <p className="mt-1 text-xl font-extrabold text-emerald-800">
                  {mappedCount}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                  Need mapping
                </p>
                <p className="mt-1 text-xl font-extrabold text-amber-800">
                  {unmappedCount}
                </p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-red-700">
                  Mapping issues
                </p>
                <p className="mt-1 text-xl font-extrabold text-red-800">
                  {mappingIssueCount}
                </p>
              </div>
            </div>

            <div className="border-b border-slate-100 p-3 sm:p-4">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    size={17}
                  />
                  <input
                    value={rowSearch}
                    onChange={(event) => setRowSearch(event.target.value)}
                    placeholder="Find parsed row by description, HSN or mapped product..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1">
                  {(["ALL", "UNMAPPED", "ISSUES", "MAPPED"] as const).map(
                    (filter) => (
                      <button
                        key={filter}
                        type="button"
                        onClick={() => setMappingFilter(filter)}
                        className={`rounded-lg px-3 py-2 text-xs font-bold transition ${mappingFilter === filter ? "bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:bg-white/70"}`}
                      >
                        {filter === "ALL"
                          ? "All rows"
                          : filter === "UNMAPPED"
                            ? "Unmapped"
                            : filter === "ISSUES"
                              ? "Issues"
                              : "Verified"}
                      </button>
                    )
                  )}
                </div>
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                <Filter size={12} /> Showing {filteredReviewRows.length} of{" "}
                {editableItems.length} rows · Stock unit is PCS; Case Qty is
                retained only as PDF reference.
              </p>
            </div>

            <div className="space-y-4 p-3 sm:p-5">
              {filteredReviewRows.map(
                ({ item, index, mappedProduct, issues, status }) => {
                  const suggestions = !mappedProduct
                    ? getSuggestedProductMatches(item, products)
                    : [];
                  const mappingOptions = products
                    .map((product) => ({
                      product,
                      compatible: isCompatibleBillingProduct(item, product),
                    }))
                    .sort((a, b) => Number(b.compatible) - Number(a.compatible))
                    .map(({ product, compatible }) => ({
                      value: getId(product),
                      label: product.name,
                      description: `${product.sku ? `SKU ${product.sku} · ` : ""}HSN ${product.hsnSacCode || "—"} · GST ${product.gstRate ?? "—"}% · ${product.unit || "Unit not set"}`,
                      keywords: `${product.sku || ""} ${product.hsnSacCode || ""} ${product.name}`,
                      status: compatible
                        ? ("match" as const)
                        : ("check" as const),
                    }));
                  return (
                    <article
                      key={`${item.srNo}-${index}`}
                      className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-blue-200 hover:shadow-md"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3 sm:px-5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-sm font-extrabold text-white">
                            {item.srNo}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900">
                              Purchase Item {index + 1}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {item.description || "New manual row"}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${status === "MAPPED" ? "bg-emerald-100 text-emerald-800" : status === "ISSUES" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}
                          >
                            {status === "MAPPED"
                              ? "Verified match"
                              : status === "ISSUES"
                                ? "Review mapping"
                                : "Mapping required"}
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteProductRow(index)}
                            disabled={editableItems.length === 1}
                            title="Remove row"
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Trash2 size={14} />
                            <span className="hidden sm:inline">Remove</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 xl:grid-cols-2">
                        <div className="xl:col-span-2">
                          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                            Supplier PDF Description{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            rows={2}
                            value={item.description}
                            onChange={(event) =>
                              updateText(
                                index,
                                "description",
                                event.target.value
                              )
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                            placeholder="Product description extracted from supplier invoice"
                          />
                        </div>

                        <div className="relative z-10 min-w-0 xl:col-span-2">
                          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                            Map to Billing Product{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          <SearchableSelect
                            value={productMappings[index] || ""}
                            options={mappingOptions}
                            disabled={!businessProfileId || optionsLoading}
                            placeholder="Search Billing Product by name, SKU, HSN..."
                            onChange={(value) =>
                              updateProductMapping(index, value)
                            }
                            emptyMessage="No Billing Product matches this search. You can create a new product below."
                          />
                          {mappedProduct && (
                            <div
                              className={`mt-2 flex items-start gap-2 rounded-xl border p-3 text-xs ${issues.length === 0 ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}
                            >
                              {issues.length === 0 ? (
                                <CheckCircle2
                                  size={16}
                                  className="mt-0.5 shrink-0"
                                />
                              ) : (
                                <AlertCircle
                                  size={16}
                                  className="mt-0.5 shrink-0"
                                />
                              )}
                              <div>
                                <p className="font-bold">
                                  {issues.length === 0
                                    ? "Product mapping verified"
                                    : "Selected product needs review"}
                                </p>
                                <p className="mt-1">
                                  {issues.length === 0
                                    ? "HSN, GST rate, GOODS type and PCS unit are compatible."
                                    : issues.join(" ")}
                                </p>
                              </div>
                            </div>
                          )}
                          {!mappedProduct && suggestions.length > 0 && (
                            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                              <p className="text-xs font-bold text-amber-900">
                                Suggested matches · HSN + GST + PCS verified
                              </p>
                              <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-3">
                                {suggestions.map(({ product, score }) => (
                                  <div
                                    key={getId(product)}
                                    className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-amber-100 bg-white p-2.5"
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-bold text-slate-800">
                                        {product.name}
                                      </p>
                                      <p className="mt-1 text-[11px] text-slate-500">
                                        HSN {product.hsnSacCode} · GST{" "}
                                        {product.gstRate}% ·{" "}
                                        {Math.round(score * 100)}% name
                                        similarity
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateProductMapping(
                                          index,
                                          getId(product)
                                        )
                                      }
                                      className="shrink-0 rounded-lg bg-blue-600 px-2.5 py-2 text-[11px] font-bold text-white hover:bg-blue-700"
                                    >
                                      Use
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {!mappedProduct && (
                            <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3 sm:p-4">
                              <div className="flex items-start gap-2">
                                <Sparkles
                                  className="mt-0.5 shrink-0 text-blue-700"
                                  size={16}
                                />
                                <div>
                                  <p className="text-sm font-bold text-blue-950">
                                    Create a new Billing Product
                                  </p>
                                  <p className="mt-1 text-xs leading-5 text-blue-800">
                                    Use this only when no existing catalogue
                                    product is a correct match. Selling Price
                                    must be entered manually; MRP and Purchase
                                    Price are taken from the PDF row. Opening
                                    stock will remain 0 PCS.
                                  </p>
                                </div>
                              </div>
                              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                                <label className="block text-xs font-semibold text-slate-700">
                                  Selling Price (enter manually){" "}
                                  <span className="text-red-500">*</span>
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={newProductSellingPrices[index] ?? ""}
                                    onChange={(event) =>
                                      setNewProductSellingPrices(
                                        (previous) => ({
                                          ...previous,
                                          [index]: event.target.value,
                                        })
                                      )
                                    }
                                    placeholder="Enter selling price"
                                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCreateBillingProduct(index)
                                  }
                                  disabled={
                                    !!creatingProductRows[index] ||
                                    !businessProfileId ||
                                    !item.rate ||
                                    !item.mrp ||
                                    !(
                                      Number(newProductSellingPrices[index]) > 0
                                    )
                                  }
                                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {creatingProductRows[index] ? (
                                    <>
                                      <Loader2
                                        size={14}
                                        className="animate-spin"
                                      />{" "}
                                      Creating...
                                    </>
                                  ) : (
                                    <>
                                      <Plus size={14} /> Create & Map
                                    </>
                                  )}
                                </button>
                              </div>
                              <p className="mt-2 text-[11px] text-blue-800">
                                Purchase Price:{" "}
                                <strong>{money(item.rate)}</strong> · MRP:{" "}
                                <strong>{money(item.mrp)}</strong> · GST:{" "}
                                <strong>{item.gstRate ?? "—"}%</strong> · Unit:
                                PCS
                              </p>
                              {productCreateErrors[index] && (
                                <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-medium text-red-700">
                                  {productCreateErrors[index]}
                                </p>
                              )}
                            </div>
                          )}
                          {productCreateSuccess[index] && (
                            <p className="mt-2 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                              <CheckCircle2
                                size={15}
                                className="mt-0.5 shrink-0"
                              />
                              {productCreateSuccess[index]}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:col-span-2 xl:grid-cols-5">
                          {[
                            { label: "MRP (₹)", field: "mrp" as const },
                            {
                              label: "Case Qty · Ref.",
                              field: "caseQuantity" as const,
                            },
                            {
                              label: "PCS Qty · Stock",
                              field: "pcsQuantity" as const,
                            },
                            {
                              label: "Rate Incl. Tax",
                              field: "rateInclusiveTax" as const,
                            },
                            { label: "Purchase Rate", field: "rate" as const },
                            { label: "GST %", field: "gstRate" as const },
                            {
                              label: "Discount %",
                              field: "discountPercent" as const,
                            },
                            {
                              label: "Additional Disc. %",
                              field: "additionalDiscountPercent" as const,
                            },
                            { label: "Amount (₹)", field: "amount" as const },
                          ].map((field) => (
                            <div key={field.field} className="min-w-0">
                              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                {field.label}
                              </label>
                              <NumberInput
                                value={item[field.field]}
                                onChange={(value) =>
                                  updateNumber(index, field.field, value)
                                }
                              />
                            </div>
                          ))}
                          <div className="min-w-0">
                            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                              HSN Code
                            </label>
                            <input
                              value={item.hsnCode}
                              onChange={(event) =>
                                updateText(index, "hsnCode", event.target.value)
                              }
                              placeholder="HSN"
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                }
              )}
              {filteredReviewRows.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                  <Package className="mx-auto text-slate-400" size={30} />
                  <p className="mt-3 font-semibold text-slate-800">
                    No rows match this view
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Change the search text or mapping filter to see other rows.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRowSearch("");
                      setMappingFilter("ALL");
                    }}
                    className="mt-3 text-sm font-semibold text-blue-700 hover:text-blue-800"
                  >
                    Clear row filters
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-bold text-slate-900">
                    Review Validation
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Resolve all required fields and product mapping issues
                    before creating a draft.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1.5 text-xs font-bold ${validationErrors.length === 0 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}
                >
                  {validationErrors.length === 0 ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <AlertCircle size={14} />
                  )}
                  {validationErrors.length === 0
                    ? "No validation issues"
                    : `${validationErrors.length} issue(s) to fix`}
                </span>
              </div>
              {validationErrors.length === 0 ? (
                <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                  All current product rows pass the required field and mapping
                  validation.
                </p>
              ) : (
                <div className="mt-3 max-h-64 overflow-y-auto rounded-xl border border-red-200 bg-red-50 p-3">
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-red-800">
                    {validationErrors.map((message, index) => (
                      <li key={`${index}-${message}`}>{message}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Reconciliation */}
            {liveReconciliation && (
              <div className="border-t border-slate-200 p-4 sm:p-5">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      Invoice Reconciliation
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Compare edited product amounts and calculated GST with the
                      original supplier invoice values.
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1.5 text-xs font-bold ${reconciliationMatched ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}
                  >
                    {reconciliationMatched ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <AlertCircle size={14} />
                    )}
                    {reconciliationMatched
                      ? "Reconciliation matched"
                      : "Review differences"}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                  {[
                    [
                      "Edited Product Amount",
                      money(liveReconciliation.productAmountTotal),
                    ],
                    [
                      "Supplier Taxable Value",
                      money(liveReconciliation.taxableValue),
                    ],
                    ["CGST", money(liveReconciliation.cgst)],
                    ["SGST", money(liveReconciliation.sgst)],
                    ["Total GST", money(liveReconciliation.totalGst)],
                    ["Round Off", money(liveReconciliation.roundOff)],
                    [
                      "Calculated Invoice Total",
                      money(liveReconciliation.calculatedInvoiceTotal),
                    ],
                    [
                      "Supplier Invoice Total",
                      money(liveReconciliation.invoiceTotal),
                    ],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <p className="text-[11px] font-semibold text-slate-500">
                        {label}
                      </p>
                      <p className="mt-1 break-words text-sm font-extrabold text-slate-900 sm:text-base">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div
                    className={`rounded-xl border p-3 ${liveReconciliation.taxableMatched ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}
                  >
                    <p className="text-xs font-semibold text-slate-600">
                      Taxable Difference
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-slate-900">
                      {money(liveReconciliation.taxableDifference)}
                    </p>
                    <p
                      className={`mt-1 text-xs font-bold ${liveReconciliation.taxableMatched ? "text-emerald-700" : "text-red-700"}`}
                    >
                      {liveReconciliation.taxableMatched === null
                        ? "Not available"
                        : liveReconciliation.taxableMatched
                          ? "Taxable value matched"
                          : "Taxable value mismatch"}
                    </p>
                  </div>
                  <div
                    className={`rounded-xl border p-3 ${liveReconciliation.invoiceMatched ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"}`}
                  >
                    <p className="text-xs font-semibold text-slate-600">
                      Invoice Difference
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-slate-900">
                      {money(liveReconciliation.invoiceDifference)}
                    </p>
                    <p
                      className={`mt-1 text-xs font-bold ${liveReconciliation.invoiceMatched ? "text-emerald-700" : "text-red-700"}`}
                    >
                      {liveReconciliation.invoiceMatched === null
                        ? "Not available"
                        : liveReconciliation.invoiceMatched
                          ? "Invoice total matched"
                          : "Invoice total mismatch"}
                    </p>
                  </div>
                </div>
                <div
                  className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-sm ${reconciliationMatched ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
                >
                  {reconciliationMatched ? (
                    <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
                  ) : (
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                  )}
                  {reconciliationMatched
                    ? "Reconciliation matches the original supplier invoice."
                    : "Reconciliation does not match. Review product amounts, taxable value and invoice totals before draft creation."}
                </div>
              </div>
            )}

            {/* Create Draft */}
            <div className="border-t border-slate-200 bg-slate-50 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900">
                    Create Purchase Draft
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    The existing Purchase API calculates GST from the mapped
                    Billing Product master and applies the PDF round-off value.
                    This action creates a DRAFT only and does not update stock.
                  </p>
                </div>
              </div>
              {draftError && (
                <div
                  role="alert"
                  className="mt-4 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                >
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  {draftError}
                </div>
              )}
              {draftSuccess && (
                <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <div className="flex items-center gap-2 font-extrabold">
                    <CheckCircle2 size={18} /> Purchase Draft created
                    successfully
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <p>
                      Purchase Number:{" "}
                      <strong>
                        {draftSuccess.purchaseNumber || "Created"}
                      </strong>
                    </p>
                    <p>
                      Supplier Invoice:{" "}
                      <strong>
                        {draftSuccess.supplierInvoiceNumber ||
                          supplierInvoiceNumber}
                      </strong>
                    </p>
                    <p>
                      Grand Total:{" "}
                      <strong>{money(draftSuccess.grandTotal)}</strong>
                    </p>
                  </div>
                  <p className="mt-2 text-xs">
                    Status: {draftSuccess.purchaseStatus || "DRAFT"}. Stock was
                    not updated.
                  </p>
                </div>
              )}
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-2xl text-[11px] leading-5 text-slate-500">
                  Duplicate supplier invoices are rejected by the existing
                  unique database index. Verify the supplier invoice number if
                  the server reports a duplicate (409).
                </p>
                <button
                  type="button"
                  onClick={handleCreateDraft}
                  disabled={
                    creatingDraft ||
                    validationErrors.length > 0 ||
                    !reconciliationMatched ||
                    !!draftSuccess
                  }
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creatingDraft ? (
                    <>
                      <Loader2 size={17} className="animate-spin" /> Creating
                      Draft...
                    </>
                  ) : draftSuccess ? (
                    <>
                      <CheckCircle2 size={17} /> Draft Created
                    </>
                  ) : (
                    <>
                      <FileCheck2 size={17} /> Create Purchase Draft
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:px-5">
              <strong className="text-slate-700">Stock safety:</strong> Creating
              this draft does not update stock. Stock changes only through the
              existing Receive Purchase flow.
            </div>
          </section>
        )}

        {/* Parser Warnings */}
        {parsedResult && parsedResult.warnings.length > 0 && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <AlertCircle size={18} className="text-amber-700" />
              <h3 className="font-bold text-amber-950">
                Parser Warnings ({parsedResult.warnings.length})
              </h3>
            </div>
            <p className="mt-1 text-xs text-amber-800">
              Check these warnings manually. Do not assume that every extracted
              value is correct.
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-amber-900">
              {parsedResult.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`}>{warning}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Technical Diagnostics */}
        {result && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => setShowCoordinates((previous) => !previous)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50"
              >
                <span className="flex items-center gap-2">
                  <Eye size={17} className="text-slate-500" />
                  <span>
                    <strong className="block text-sm text-slate-900">
                      Positioned Text Diagnostics
                    </strong>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      Inspect coordinates captured by the PDF extractor.
                    </span>
                  </span>
                </span>
                <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">
                  {showCoordinates ? "Hide" : "Show"}
                </span>
              </button>
              {showCoordinates && (
                <div className="space-y-4 border-t border-slate-200 p-4">
                  {result.pages.map((page) => (
                    <div
                      key={page.pageNumber}
                      className="overflow-hidden rounded-xl border border-slate-200"
                    >
                      <h3 className="bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
                        Page {page.pageNumber} · {page.items.length} positioned
                        text items
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[600px] text-left text-xs">
                          <thead className="bg-slate-100 text-slate-600">
                            <tr>
                              <th className="p-2">#</th>
                              <th className="p-2">X</th>
                              <th className="p-2">Y</th>
                              <th className="p-2">Width</th>
                              <th className="p-2">Height</th>
                              <th className="p-2">Text</th>
                            </tr>
                          </thead>
                          <tbody>
                            {page.items.map((item, index) => (
                              <tr
                                key={`${page.pageNumber}-${index}`}
                                className="border-t border-slate-100"
                              >
                                <td className="p-2">{index + 1}</td>
                                <td className="p-2">{item.x.toFixed(2)}</td>
                                <td className="p-2">{item.y.toFixed(2)}</td>
                                <td className="p-2">{item.width.toFixed(2)}</td>
                                <td className="p-2">
                                  {item.height.toFixed(2)}
                                </td>
                                <td className="max-w-sm break-words p-2 text-slate-700">
                                  {item.text}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => setShowExtractedText((previous) => !previous)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50"
              >
                <span className="flex items-center gap-2">
                  <FileText size={17} className="text-slate-500" />
                  <span>
                    <strong className="block text-sm text-slate-900">
                      Complete Extracted Text
                    </strong>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      Inspect the original text extracted from the selected PDF.
                    </span>
                  </span>
                </span>
                <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">
                  {showExtractedText ? "Hide" : "Show"}
                </span>
              </button>
              {showExtractedText && (
                <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap break-words border-t border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-700">
                  {result.fullText}
                </pre>
              )}
            </section>
          </div>
        )}

        <footer className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs leading-5 text-slate-500">
          <strong className="text-slate-700">Import safety reminders:</strong>{" "}
          Confirm invoice number, supplier, HSN, GST rate, quantities and
          amounts against the PDF. Product auto-matching is intentionally
          strict. New Billing Products use the PDF MRP and purchase rate;
          Selling Price must be entered manually and Opening Stock remains 0.
          Purchase Draft creation does not receive stock.
        </footer>
      </div>
    </main>
  );
}
