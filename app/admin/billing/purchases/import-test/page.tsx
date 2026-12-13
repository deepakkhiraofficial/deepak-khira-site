"use client";

import { useEffect, useMemo, useState } from "react";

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
  isDefault?: boolean;
};

type Supplier = {
  _id: string;
  name?: string;
  supplierName?: string;
  gstin?: string;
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

function getList<T>(payload: any, key: string): T[] {
  const data = payload?.data;
  if (Array.isArray(data)) return data as T[];
  if (Array.isArray(data?.[key])) return data[key] as T[];
  if (Array.isArray(payload?.[key])) return payload[key] as T[];
  return [];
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
      className="w-28 rounded border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
    />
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
  const [draftSuccess, setDraftSuccess] = useState<any>(null);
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

  useEffect(() => {
    let active = true;

    async function loadBusinessProfiles() {
      setProfilesLoading(true);
      setOptionsError("");
      try {
        setProfilesLoading(true);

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

      console.log(
        "FINAL PURCHASE RESULT",
        JSON.stringify(cleanedParsed, null, 2)
      );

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

  function getMappedProduct(index: number): BillingProduct | undefined {
    const selectedId = productMappings[index];
    return products.find((product) => getId(product) === selectedId);
  }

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
  }, [editableItems, productMappings, products, businessProfileId, supplierId]);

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

      console.table(
        payloadItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          rate: item.rate,
          discount: item.discount,
          taxType: item.taxType,
        }))
      );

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

      console.log("FINAL PURCHASE PAYLOAD", JSON.stringify(body, null, 2));

      const response = await fetch("/api/admin/billing/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();

      if (!response.ok || payload?.success === false) {
        if (response.status === 409) {
          throw new Error(
            payload?.message ||
              "This supplier invoice is already imported. Duplicate invoices are not allowed."
          );
        }
        throw new Error(
          payload?.message || "Purchase Draft could not be created."
        );
      }

      setDraftSuccess(payload?.data ?? payload);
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

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Universal PDF Purchase Import
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Upload, extract, review and smart-match supplier invoice products.
        </p>
      </div>

      {/* Business and Supplier Selection */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900">Purchase Details</h2>
        <p className="mt-1 text-sm text-gray-500">
          Select the business profile and supplier before mapping invoice
          products.
        </p>

        {optionsError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {optionsError}
          </p>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Business Profile *
            </label>
            <select
              value={businessProfileId}
              disabled={profilesLoading}
              onChange={(event) => setBusinessProfileId(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">
                {profilesLoading
                  ? "Loading business profiles..."
                  : "Select business profile"}
              </option>
              {businessProfiles.map((profile) => (
                <option key={getId(profile)} value={getId(profile)}>
                  {profile.tradeName || profile.legalName || getId(profile)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Supplier *
            </label>
            <select
              value={supplierId}
              disabled={!businessProfileId || optionsLoading}
              onChange={(event) => setSupplierId(event.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">
                {optionsLoading ? "Loading suppliers..." : "Select supplier"}
              </option>
              {suppliers.map((supplier) => (
                <option key={getId(supplier)} value={getId(supplier)}>
                  {supplier.name || supplier.supplierName || getId(supplier)}
                  {supplier.gstin ? ` — ${supplier.gstin}` : ""}
                </option>
              ))}
            </select>
            {businessProfileId && !optionsLoading && suppliers.length === 0 && (
              <p className="mt-1 text-xs text-amber-700">
                No active suppliers found for this business.
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Supplier Invoice Number *
            </label>
            <input
              value={supplierInvoiceNumber}
              onChange={(event) => setSupplierInvoiceNumber(event.target.value)}
              placeholder="e.g. LA/26-27/139"
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Invoice Date *
            </label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(event) => setPurchaseDate(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Other Charges (₹)
            </label>
            <NumberInput value={otherCharges} onChange={setOtherCharges} />
          </div>
        </div>
        <div className="mt-4">
          <label className="mb-1 block text-sm font-semibold text-gray-700">
            Purchase Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Optional notes for this purchase draft"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        {optionsLoading && (
          <p className="mt-3 text-xs text-blue-700">
            Loading suppliers and billing products...
          </p>
        )}
      </section>

      {/* PDF Upload */}
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <label className="mb-2 block text-sm font-semibold text-gray-800">
          Select Supplier PDF
        </label>

        <input
          type="file"
          accept=".pdf,application/pdf"
          disabled={loading}
          onChange={(event) => {
            setFile(event.target.files?.[0] || null);
            clearResults();
          }}
          className="block w-full rounded-lg border p-3 text-sm"
        />

        {file && (
          <p className="mt-2 text-sm text-gray-600">
            Selected: {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
          </p>
        )}

        <button
          type="button"
          onClick={handleExtract}
          disabled={!file || loading}
          className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "Processing PDF..." : "Extract & Parse PDF"}
        </button>
      </section>

      {loading && (
        <section className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <p className="font-semibold text-blue-800">
            {progress.status || "Starting PDF processing..."}
          </p>
          {progress.totalPages > 0 && (
            <p className="mt-1 text-sm text-blue-700">
              Page {progress.pageNumber} of {progress.totalPages}
            </p>
          )}
        </section>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <strong>Processing Error</strong>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {result && (
        <>
          {/* Extraction Summary */}
          <section>
            <h2 className="mb-3 text-lg font-bold text-gray-900">
              PDF Extraction Summary
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border bg-white p-4">
                <p className="text-sm text-gray-500">PDF Type</p>
                <h3 className="mt-1 text-xl font-bold">{result.pdfType}</h3>
              </div>

              <div className="rounded-xl border bg-white p-4">
                <p className="text-sm text-gray-500">Total Pages</p>
                <h3 className="mt-1 text-xl font-bold">{result.totalPages}</h3>
              </div>

              <div className="rounded-xl border bg-white p-4">
                <p className="text-sm text-gray-500">OCR Pages</p>
                <h3 className="mt-1 text-xl font-bold">
                  {result.ocrPages.length}
                </h3>
              </div>
            </div>
          </section>

          {/* Editable Product Review */}
          {parsedResult && (
            <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-gray-50 p-4">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    Review & Edit Purchase Products
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Parsed: {parsedResult.totalRows} | Current rows:{" "}
                    {editableItems.length}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addProductRow}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  + Add Product
                </button>
              </div>

              <div className="border-b bg-blue-50 p-3 text-sm text-blue-800">
                Stock unit: <strong>PCS</strong>. PCS Quantity is the purchase
                quantity. Case Quantity is retained only as PDF reference and
                will not be added to stock.
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1900px] text-left text-sm">
                  <thead className="bg-gray-100 text-gray-700">
                    <tr>
                      <th className="p-3">S.No</th>
                      <th className="p-3">Description</th>
                      <th className="p-3">Billing Product Mapping *</th>
                      <th className="p-3">MRP</th>
                      <th className="p-3">HSN</th>
                      <th className="p-3">Case Qty (Reference)</th>
                      <th className="p-3">PCS Qty</th>
                      <th className="p-3">Rate Incl. Tax</th>
                      <th className="p-3">Rate</th>
                      <th className="p-3">GST %</th>
                      <th className="p-3">Discount %</th>
                      <th className="p-3">Additional Disc. %</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {editableItems.map((item, index) => (
                      <tr
                        key={`${item.srNo}-${index}`}
                        className="border-t align-top hover:bg-blue-50"
                      >
                        <td className="p-3 font-medium">{item.srNo}</td>

                        <td className="p-3">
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
                            className="w-64 rounded border border-gray-300 p-2 text-sm"
                          />
                        </td>

                        <td className="p-3">
                          <select
                            value={productMappings[index] || ""}
                            onChange={(event) =>
                              updateProductMapping(index, event.target.value)
                            }
                            disabled={!businessProfileId || optionsLoading}
                            className="w-72 rounded border border-gray-300 bg-white px-2 py-2 text-xs"
                          >
                            <option value="">
                              Select existing billing product
                            </option>
                            {products.map((product) => {
                              const productId = getId(product);
                              const issues = getProductMappingIssues(
                                item,
                                product
                              );
                              return (
                                <option key={productId} value={productId}>
                                  {product.name}{" "}
                                  {product.sku ? `(${product.sku})` : ""}
                                  {" | HSN: "}
                                  {product.hsnSacCode || "-"}
                                  {" | GST: "}
                                  {product.gstRate ?? "-"}%{" | Unit: "}
                                  {product.unit || "-"}
                                  {issues.length === 0 ? " | MATCH" : ""}
                                </option>
                              );
                            })}
                          </select>
                          {productMappings[index] && (
                            <p
                              className={`mt-1 max-w-[18rem] text-xs ${
                                getProductMappingIssues(
                                  item,
                                  getMappedProduct(index)
                                ).length === 0
                                  ? "text-green-700"
                                  : "text-red-600"
                              }`}
                            >
                              {getProductMappingIssues(
                                item,
                                getMappedProduct(index)
                              ).length === 0
                                ? "HSN, GST and unit matched."
                                : getProductMappingIssues(
                                    item,
                                    getMappedProduct(index)
                                  ).join(" ")}
                            </p>
                          )}
                          {!productMappings[index] &&
                            (() => {
                              const suggestions = getSuggestedProductMatches(
                                item,
                                products
                              );
                              return (
                                <div className="mt-2 max-w-[22rem] rounded-lg border border-amber-200 bg-amber-50 p-2">
                                  <p className="text-xs font-semibold text-amber-900">
                                    {suggestions.length
                                      ? "Suggested matches (HSN + GST + PCS verified)"
                                      : "No safe name match found. Do not map an unrelated product."}
                                  </p>
                                  {suggestions.map(({ product, score }) => (
                                    <div
                                      key={getId(product)}
                                      className="mt-2 flex items-center justify-between gap-2 rounded border border-amber-100 bg-white p-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="truncate text-xs font-medium text-gray-800">
                                          {product.name}
                                        </p>
                                        <p className="text-[11px] text-gray-500">
                                          HSN {product.hsnSacCode} · GST{" "}
                                          {product.gstRate}% · Name similarity{" "}
                                          {Math.round(score * 100)}%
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
                                        className="shrink-0 rounded bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                                      >
                                        Confirm
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}
                          {!productMappings[index] && (
                            <div className="mt-2 max-w-[22rem] rounded-lg border border-blue-200 bg-blue-50 p-2">
                              <p className="text-xs font-semibold text-blue-900">
                                No safe match? Create a new Billing Product
                              </p>
                              <div className="mt-2 grid grid-cols-1 gap-2 text-xs">
                                <p className="text-blue-800">
                                  Purchase Price:{" "}
                                  <strong>{money(item.rate)}</strong> · MRP:{" "}
                                  <strong>{money(item.mrp)}</strong>
                                </p>
                                <label className="block text-blue-900">
                                  Selling Price (enter manually) *
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={newProductSellingPrices[index] ?? ""}
                                    onChange={(event) => {
                                      const value = event.target.value;
                                      setNewProductSellingPrices(
                                        (previous) => ({
                                          ...previous,
                                          [index]: value,
                                        })
                                      );
                                    }}
                                    placeholder="Enter selling price"
                                    className="mt-1 w-full rounded border border-blue-200 bg-white px-2 py-1.5 text-sm text-gray-900"
                                  />
                                </label>
                                <p className="text-[11px] text-blue-800">
                                  GST: {item.gstRate ?? "—"}% · Unit: PCS ·
                                  Opening Stock: 0 PCS
                                </p>
                              </div>
                              {productCreateErrors[index] && (
                                <p className="mt-2 text-xs text-red-700">
                                  {productCreateErrors[index]}
                                </p>
                              )}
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
                                  !(Number(newProductSellingPrices[index]) > 0)
                                }
                                className="mt-2 rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {creatingProductRows[index]
                                  ? "Creating Product..."
                                  : "Create & Map Product"}
                              </button>
                            </div>
                          )}
                          {productCreateSuccess[index] && (
                            <p className="mt-2 max-w-[22rem] rounded border border-green-200 bg-green-50 p-2 text-xs text-green-800">
                              {productCreateSuccess[index]}
                            </p>
                          )}
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.mrp}
                            onChange={(value) =>
                              updateNumber(index, "mrp", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <input
                            value={item.hsnCode}
                            onChange={(event) =>
                              updateText(index, "hsnCode", event.target.value)
                            }
                            className="w-28 rounded border border-gray-300 px-2 py-1.5 font-mono text-sm"
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.caseQuantity}
                            onChange={(value) =>
                              updateNumber(index, "caseQuantity", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.pcsQuantity}
                            onChange={(value) =>
                              updateNumber(index, "pcsQuantity", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.rateInclusiveTax}
                            onChange={(value) =>
                              updateNumber(index, "rateInclusiveTax", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.rate}
                            onChange={(value) =>
                              updateNumber(index, "rate", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.gstRate}
                            onChange={(value) =>
                              updateNumber(index, "gstRate", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.discountPercent}
                            onChange={(value) =>
                              updateNumber(index, "discountPercent", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.additionalDiscountPercent}
                            onChange={(value) =>
                              updateNumber(
                                index,
                                "additionalDiscountPercent",
                                value
                              )
                            }
                          />
                        </td>

                        <td className="p-3">
                          <NumberInput
                            value={item.amount}
                            onChange={(value) =>
                              updateNumber(index, "amount", value)
                            }
                          />
                        </td>

                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => deleteProductRow(index)}
                            className="rounded border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}

                    {editableItems.length === 0 && (
                      <tr>
                        <td
                          colSpan={14}
                          className="p-8 text-center text-gray-500"
                        >
                          No product rows. Use Add Product to add one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Validation */}
              <div className="border-t p-4">
                <h3 className="font-semibold text-gray-900">
                  Review Validation
                </h3>

                {validationErrors.length === 0 ? (
                  <p className="mt-2 text-sm text-green-700">
                    All current product rows pass basic field validation.
                  </p>
                ) : (
                  <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3">
                    <p className="font-semibold text-red-800">
                      {validationErrors.length} issue(s) found
                    </p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700">
                      {validationErrors.map((message, index) => (
                        <li key={index}>{message}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Reconciliation */}
              {liveReconciliation && (
                <div className="border-t bg-gray-50 p-4">
                  <h3 className="font-bold text-gray-900">
                    Invoice Reconciliation
                  </h3>

                  <p className="mt-1 text-xs text-gray-500">
                    Product amount is recalculated from your edited rows.
                    Supplier invoice totals remain the original PDF reference.
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">
                        Edited Product Amount
                      </p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.productAmountTotal)}
                      </p>
                    </div>

                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">
                        Supplier Taxable Value
                      </p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.taxableValue)}
                      </p>
                    </div>

                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">CGST</p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.cgst)}
                      </p>
                    </div>

                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">SGST</p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.sgst)}
                      </p>
                    </div>

                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">Total GST</p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.totalGst)}
                      </p>
                    </div>

                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">Round Off</p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.roundOff)}
                      </p>
                    </div>

                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">
                        Calculated Invoice Total
                      </p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.calculatedInvoiceTotal)}
                      </p>
                    </div>

                    <div className="rounded-lg border bg-white p-3">
                      <p className="text-xs text-gray-500">
                        Supplier Invoice Total
                      </p>
                      <p className="mt-1 font-bold">
                        {money(liveReconciliation.invoiceTotal)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-gray-700">
                        Taxable Difference:{" "}
                        <strong>
                          {money(liveReconciliation.taxableDifference)}
                        </strong>
                      </span>
                      <span
                        className={
                          liveReconciliation.taxableMatched
                            ? "text-sm font-semibold text-green-700"
                            : "text-sm font-semibold text-red-700"
                        }
                      >
                        {liveReconciliation.taxableMatched === null
                          ? "Not available"
                          : liveReconciliation.taxableMatched
                            ? "Taxable Matched"
                            : "Taxable Mismatch"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-gray-700">
                        Invoice Difference:{" "}
                        <strong>
                          {money(liveReconciliation.invoiceDifference)}
                        </strong>
                      </span>
                      <span
                        className={
                          liveReconciliation.invoiceMatched
                            ? "text-sm font-semibold text-green-700"
                            : "text-sm font-semibold text-red-700"
                        }
                      >
                        {liveReconciliation.invoiceMatched === null
                          ? "Not available"
                          : liveReconciliation.invoiceMatched
                            ? "Invoice Matched"
                            : "Invoice Mismatch"}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`mt-4 rounded-lg border p-3 text-sm ${
                      reconciliationMatched
                        ? "border-green-200 bg-green-50 text-green-800"
                        : "border-yellow-200 bg-yellow-50 text-yellow-800"
                    }`}
                  >
                    {reconciliationMatched
                      ? "Reconciliation matches the original supplier invoice."
                      : "Reconciliation does not match. Review edited product amounts and original invoice totals."}
                  </div>
                </div>
              )}

              <div className="border-t p-4">
                <h3 className="font-bold text-gray-900">
                  Create Purchase Draft
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  The existing Purchase API calculates GST from the mapped
                  Billing Product master and applies the PDF round-off value.
                  The imported HSN/GST must match that master. This action
                  creates a DRAFT only; it does not update stock.
                </p>
                {draftError && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {draftError}
                  </div>
                )}
                {draftSuccess && (
                  <div className="mt-3 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                    <p className="font-semibold">
                      Purchase Draft created successfully.
                    </p>
                    <p className="mt-1">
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
                    <p className="mt-1">
                      Status: {draftSuccess.purchaseStatus || "DRAFT"}. Stock
                      was not updated.
                    </p>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCreateDraft}
                  disabled={
                    creatingDraft ||
                    validationErrors.length > 0 ||
                    !reconciliationMatched ||
                    !!draftSuccess
                  }
                  className="mt-4 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creatingDraft
                    ? "Creating Purchase Draft..."
                    : draftSuccess
                      ? "Draft Created"
                      : "Create Purchase Draft"}
                </button>
                <p className="mt-2 text-xs text-gray-500">
                  Duplicate supplier invoices are rejected by the existing
                  unique database index. If the server reports a duplicate
                  (409), verify the supplier invoice number before retrying.
                </p>
              </div>

              <div className="border-t p-4 text-sm text-gray-600">
                <strong>Stock safety:</strong> Creating this draft does not
                update stock. Stock must only change through the existing
                Receive Purchase flow.
              </div>
            </section>
          )}

          {/* Parser Warnings */}
          {parsedResult && parsedResult.warnings.length > 0 && (
            <section className="rounded-xl border border-yellow-200 bg-yellow-50 p-4">
              <h3 className="font-semibold text-yellow-800">
                Parser Warnings ({parsedResult.warnings.length})
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-yellow-800">
                {parsedResult.warnings.map((warning, index) => (
                  <li key={index}>{warning}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Coordinate Debug */}
          <section className="overflow-hidden rounded-xl border bg-white">
            <button
              type="button"
              onClick={() => setShowCoordinates((previous) => !previous)}
              className="flex w-full items-center justify-between p-4 text-left"
            >
              <strong>Positioned Text Items</strong>
              <span className="rounded border px-3 py-1 text-sm">
                {showCoordinates ? "Hide" : "Show"}
              </span>
            </button>

            {showCoordinates && (
              <div className="space-y-4 border-t p-4">
                {result.pages.map((page) => (
                  <div key={page.pageNumber} className="overflow-x-auto">
                    <h3 className="mb-2 font-semibold">
                      Page {page.pageNumber} ({page.items.length} items)
                    </h3>
                    <table className="w-full min-w-[650px] text-left text-xs">
                      <thead className="bg-gray-100">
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
                            className="border-t"
                          >
                            <td className="p-2">{index + 1}</td>
                            <td className="p-2">{item.x.toFixed(2)}</td>
                            <td className="p-2">{item.y.toFixed(2)}</td>
                            <td className="p-2">{item.width.toFixed(2)}</td>
                            <td className="p-2">{item.height.toFixed(2)}</td>
                            <td className="p-2">{item.text}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Extracted Text */}
          <section className="overflow-hidden rounded-xl border bg-white">
            <button
              type="button"
              onClick={() => setShowExtractedText((previous) => !previous)}
              className="flex w-full items-center justify-between p-4 text-left"
            >
              <strong>Complete Extracted Text</strong>
              <span className="rounded border px-3 py-1 text-sm">
                {showExtractedText ? "Hide" : "Show"}
              </span>
            </button>

            {showExtractedText && (
              <pre className="max-h-[600px] overflow-auto whitespace-pre-wrap break-words border-t bg-gray-50 p-4 text-sm leading-6">
                {result.fullText}
              </pre>
            )}
          </section>
        </>
      )}
    </div>
  );
}
