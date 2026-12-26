"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  Search,
  FileText,
  Calculator,
  ChevronDown,
  X,
  Check,
  Clock3,
  RotateCcw,
} from "lucide-react";

type Profile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  state?: string;
  stateCode?: string;
  isDefault?: boolean;
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  gstin?: string;
  phone: string;
  customerType: string;
  businessProfileId?: string;
  billingAddress?: { state?: string; stateCode?: string; city?: string };
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  brand?: string;
  barcode?: string;
  hsnSacCode?: string;
  size?: string;
  mrp?: number;
  sellingPrice: number;
  gstRate: number;
  taxType: "EXCLUSIVE" | "INCLUSIVE";
  unit?: string;
  productType?: "GOODS" | "SERVICE";
};

type InvoiceItem = {
  /** Stable UI identity. Never sent to the invoice API. */
  rowId: string;
  productId: string;
  quantity: number;
  discount: number;
  /** Snapshot lets a restored local draft calculate before a fresh search. */
  productSnapshot?: Product;
};

type ProductSearchResponse = {
  success: boolean;
  message?: string;
  data?: {
    products?: Product[];
    total?: number;
    page?: number;
    totalPages?: number;
  };
};

type InvoiceDraft = {
  version: 1;
  businessProfileId: string;
  customerId: string;
  invoiceDate: string;
  dueDate: string;
  notes: string;
  items: InvoiceItem[];
  savedAt: string;
};

const INVOICE_DRAFT_KEY = "khiramart:admin:draft:invoice-create:v1";
const PRODUCT_SEARCH_PAGE_SIZE = 30;

const money = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const roundMoney = (value: number) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const todayLocal = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const createInvoiceItem = (stableId?: string): InvoiceItem => ({
  rowId:
    stableId ||
    (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `invoice-row-${Date.now()}-${Math.random().toString(36).slice(2)}`),
  productId: "",
  quantity: 1,
  discount: 0,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isValidProductSnapshot = (value: unknown): value is Product => {
  if (!isRecord(value)) return false;

  return (
    typeof value._id === "string" &&
    typeof value.name === "string" &&
    Number.isFinite(Number(value.sellingPrice)) &&
    Number.isFinite(Number(value.gstRate)) &&
    (value.taxType === "INCLUSIVE" || value.taxType === "EXCLUSIVE")
  );
};

const parseInvoiceDraft = (raw: string): InvoiceDraft | null => {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1) return null;

    const items = Array.isArray(parsed.items)
      ? parsed.items
          .filter(
            (item): item is Record<string, unknown> =>
              isRecord(item) &&
              typeof item.productId === "string" &&
              Number.isFinite(Number(item.quantity)) &&
              Number(item.quantity) > 0 &&
              Number.isFinite(Number(item.discount)) &&
              Number(item.discount) >= 0
          )
          .map((item) => ({
            rowId:
              typeof item.rowId === "string" && item.rowId
                ? item.rowId
                : createInvoiceItem().rowId,
            productId: String(item.productId),
            quantity: Number(item.quantity),
            discount: Number(item.discount),
            ...(isValidProductSnapshot(item.productSnapshot)
              ? { productSnapshot: item.productSnapshot }
              : {}),
          }))
      : [];

    return {
      version: 1,
      businessProfileId:
        typeof parsed.businessProfileId === "string"
          ? parsed.businessProfileId
          : "",
      customerId:
        typeof parsed.customerId === "string" ? parsed.customerId : "",
      invoiceDate:
        typeof parsed.invoiceDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.invoiceDate)
          ? parsed.invoiceDate
          : todayLocal(),
      dueDate:
        typeof parsed.dueDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.dueDate)
          ? parsed.dueDate
          : "",
      notes: typeof parsed.notes === "string" ? parsed.notes : "",
      items: items.length > 0 ? items : [createInvoiceItem()],
      savedAt:
        typeof parsed.savedAt === "string"
          ? parsed.savedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
};

const hasInvoiceDraftData = (
  draft: Omit<InvoiceDraft, "version" | "savedAt">
) =>
  Boolean(
    draft.customerId ||
    draft.dueDate ||
    draft.invoiceDate !== todayLocal() ||
    draft.notes.trim() ||
    draft.items.some(
      (item) => item.productId || item.quantity !== 1 || item.discount !== 0
    )
  );

export default function CreateInvoicePage() {
  const router = useRouter();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [businessProfileId, setBusinessProfileId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(todayLocal);
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<InvoiceItem[]>([
    createInvoiceItem("initial-invoice-row"),
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draftReady, setDraftReady] = useState(false);
  const [draftStatus, setDraftStatus] = useState<
    "idle" | "restored" | "saving" | "saved" | "unavailable"
  >("idle");
  const [lastSavedAt, setLastSavedAt] = useState("");
  const draftSubmittedRef = useRef(false);

  const mergeProducts = useCallback((incoming: Product[]) => {
    if (!incoming.length) return;
    setProducts((previous) => {
      const byId = new Map(previous.map((product) => [product._id, product]));
      for (const product of incoming) {
        if (product && typeof product._id === "string") {
          byId.set(product._id, product);
        }
      }
      return Array.from(byId.values());
    });
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        setLoading(true);
        setError("");

        const [profileResponse, customerResponse] = await Promise.all([
          fetch("/api/admin/billing/business-profile", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/admin/billing/customers?limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
        ]);

        const [profileData, customerData] = await Promise.all([
          profileResponse.json(),
          customerResponse.json(),
        ]);

        if (!profileResponse.ok || !profileData.success) {
          throw new Error(profileData.message || "Unable to load profiles.");
        }
        if (!customerResponse.ok || !customerData.success) {
          throw new Error(customerData.message || "Unable to load customers.");
        }

        const profileList: Profile[] = Array.isArray(profileData.data)
          ? profileData.data
          : [];
        const customerList: Customer[] = Array.isArray(
          customerData.data?.customers
        )
          ? customerData.data.customers
          : [];

        if (cancelled) return;

        setProfiles(profileList);
        setCustomers(customerList);

        let activeProfile =
          profileList.find((profile) => profile.isDefault) || profileList[0];
        let restored = false;

        try {
          const rawDraft = window.localStorage.getItem(INVOICE_DRAFT_KEY);
          if (rawDraft) {
            const parsedDraft = parseInvoiceDraft(rawDraft);
            const draftProfile = parsedDraft
              ? profileList.find(
                  (profile) => profile._id === parsedDraft.businessProfileId
                )
              : undefined;

            if (parsedDraft && draftProfile) {
              activeProfile = draftProfile;
              const restoredCustomer = customerList.find(
                (customer) =>
                  customer._id === parsedDraft.customerId &&
                  String(customer.businessProfileId || "") === draftProfile._id
              );

              setBusinessProfileId(draftProfile._id);
              setCustomerId(restoredCustomer?._id || "");
              setInvoiceDate(parsedDraft.invoiceDate);
              setDueDate(parsedDraft.dueDate);
              setNotes(parsedDraft.notes);
              setItems(parsedDraft.items);
              mergeProducts(
                parsedDraft.items
                  .map((item) => item.productSnapshot)
                  .filter((product): product is Product => Boolean(product))
              );
              setLastSavedAt(parsedDraft.savedAt);
              setDraftStatus("restored");
              restored = true;
            } else {
              // Never restore a draft belonging to a profile unavailable to this admin.
              window.localStorage.removeItem(INVOICE_DRAFT_KEY);
            }
          }
        } catch {
          // Storage can be blocked in private/restricted browser contexts.
        }

        if (!cancelled) {
          if (!restored && activeProfile) {
            setBusinessProfileId(activeProfile._id);
          }
          setDraftReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load invoice data."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [mergeProducts]);

  const selectedProfile = profiles.find(
    (profile) => profile._id === businessProfileId
  );
  const selectedCustomer = customers.find(
    (customer) => customer._id === customerId
  );
  const isUnregistered = selectedCustomer?.customerType === "UNREGISTERED";
  const intraState =
    !!selectedProfile?.stateCode &&
    !!selectedCustomer?.billingAddress?.stateCode &&
    selectedProfile.stateCode === selectedCustomer.billingAddress.stateCode;

  const getProductForItem = useCallback(
    (item: InvoiceItem) =>
      products.find((product) => product._id === item.productId) ||
      (item.productSnapshot?._id === item.productId
        ? item.productSnapshot
        : null),
    [products]
  );

  const calculations = useMemo(() => {
    const rows = items.map((item) => {
      const product =
        products.find((candidate) => candidate._id === item.productId) ||
        (item.productSnapshot?._id === item.productId
          ? item.productSnapshot
          : null);

      if (!product) {
        return {
          product: null,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
          displayedRate: 0,
        };
      }

      const qty = Math.max(0, Number(item.quantity) || 0);
      const discount = Math.max(0, Number(item.discount) || 0);
      const rate = Math.max(0, Number(product.sellingPrice) || 0);
      const gst = Math.max(0, Number(product.gstRate) || 0);
      const factor = 1 + gst / 100;
      const gross = rate * qty;
      let taxable: number;

      if (isUnregistered) {
        // Unregistered UI discount is GST-inclusive. API discount for an
        // EXCLUSIVE product is converted to pre-tax value during submission.
        taxable =
          product.taxType === "EXCLUSIVE"
            ? gross - discount / factor
            : (gross - discount) / factor;
      } else {
        taxable =
          product.taxType === "INCLUSIVE"
            ? (gross - discount) / factor
            : gross - discount;
      }

      const tax = (taxable * gst) / 100;
      const cgst = intraState ? tax / 2 : 0;
      const sgst = intraState ? tax / 2 : 0;
      const igst = intraState ? 0 : tax;
      const total = taxable + tax;
      const displayedRate =
        isUnregistered && product.taxType === "EXCLUSIVE"
          ? rate * factor
          : rate;

      return {
        product,
        taxable: roundMoney(taxable),
        cgst: roundMoney(cgst),
        sgst: roundMoney(sgst),
        igst: roundMoney(igst),
        total: roundMoney(total),
        displayedRate: roundMoney(displayedRate),
      };
    });

    const subtotal = roundMoney(
      rows.reduce(
        (sum, row, index) =>
          sum +
          (row.product ? row.product.sellingPrice * items[index].quantity : 0),
        0
      )
    );
    const discount = roundMoney(
      items.reduce(
        (sum, item) => sum + Math.max(0, Number(item.discount) || 0),
        0
      )
    );
    const taxable = roundMoney(rows.reduce((sum, row) => sum + row.taxable, 0));
    const cgst = roundMoney(rows.reduce((sum, row) => sum + row.cgst, 0));
    const sgst = roundMoney(rows.reduce((sum, row) => sum + row.sgst, 0));
    const igst = roundMoney(rows.reduce((sum, row) => sum + row.igst, 0));
    const exactTotal = rows.reduce((sum, row) => sum + row.total, 0);
    const grandTotal = Math.round(exactTotal);

    return {
      rows,
      subtotal,
      discount,
      taxable,
      cgst,
      sgst,
      igst,
      roundOff: roundMoney(grandTotal - exactTotal),
      grandTotal,
    };
  }, [items, products, intraState, isUnregistered]);

  const updateItem = (
    rowId: string,
    field: "quantity" | "discount",
    value: number
  ) => {
    setItems((previous) =>
      previous.map((item) =>
        item.rowId === rowId ? { ...item, [field]: value } : item
      )
    );
  };

  const selectProductForRow = (rowId: string, product: Product) => {
    mergeProducts([product]);
    setItems((previous) =>
      previous.map((item) =>
        item.rowId === rowId
          ? {
              ...item,
              productId: product._id,
              productSnapshot: product,
            }
          : item
      )
    );
    setError("");
  };

  const addItem = () =>
    setItems((previous) => [...previous, createInvoiceItem()]);

  const removeItem = (rowId: string) => {
    setItems((previous) => {
      if (previous.length <= 1) return previous;
      return previous.filter((item) => item.rowId !== rowId);
    });
  };

  const invoiceDraftPayload = useCallback(
    (): Omit<InvoiceDraft, "version" | "savedAt"> => ({
      businessProfileId,
      customerId,
      invoiceDate,
      dueDate,
      notes,
      items,
    }),
    [businessProfileId, customerId, invoiceDate, dueDate, notes, items]
  );

  const persistDraft = useCallback(() => {
    if (!draftReady || draftSubmittedRef.current) return;

    const payload = invoiceDraftPayload();
    if (!hasInvoiceDraftData(payload)) {
      try {
        window.localStorage.removeItem(INVOICE_DRAFT_KEY);
      } catch {
        // Ignore storage failures.
      }
      return;
    }

    const savedAt = new Date().toISOString();
    const draft: InvoiceDraft = {
      version: 1,
      ...payload,
      savedAt,
    };

    try {
      window.localStorage.setItem(INVOICE_DRAFT_KEY, JSON.stringify(draft));
      setDraftStatus("saved");
      setLastSavedAt(savedAt);
    } catch {
      setDraftStatus("unavailable");
    }
  }, [draftReady, invoiceDraftPayload]);

  useEffect(() => {
    if (!draftReady || draftSubmittedRef.current) return;
    setDraftStatus((current) =>
      current === "restored" ? "restored" : "saving"
    );

    const timer = window.setTimeout(persistDraft, 450);
    return () => window.clearTimeout(timer);
  }, [draftReady, persistDraft]);

  useEffect(() => {
    if (!draftReady) return;

    const flushDraft = () => {
      if (document.visibilityState === "hidden") persistDraft();
    };

    window.addEventListener("pagehide", persistDraft);
    document.addEventListener("visibilitychange", flushDraft);

    return () => {
      window.removeEventListener("pagehide", persistDraft);
      document.removeEventListener("visibilitychange", flushDraft);
    };
  }, [draftReady, persistDraft]);

  const discardDraft = () => {
    const confirmed = window.confirm(
      "Discard this invoice draft from this browser? All currently entered invoice details will be cleared."
    );
    if (!confirmed) return;

    try {
      window.localStorage.removeItem(INVOICE_DRAFT_KEY);
    } catch {
      // Continue with the in-memory reset even when storage is unavailable.
    }

    setCustomerId("");
    setInvoiceDate(todayLocal());
    setDueDate("");
    setNotes("");
    setItems([createInvoiceItem()]);
    setProducts([]);
    setDraftStatus("idle");
    setLastSavedAt("");
    setError("");
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!businessProfileId) {
      setError("Please select a business profile.");
      return;
    }
    if (!customerId || !selectedCustomer) {
      setError("Please select a customer.");
      return;
    }
    if (items.some((item) => !item.productId)) {
      setError("Select a product for every row.");
      return;
    }
    if (items.some((item) => !getProductForItem(item))) {
      setError(
        "One or more selected products could not be loaded. Please reselect those products."
      );
      return;
    }
    if (
      items.some(
        (item) => !Number.isFinite(Number(item.quantity)) || item.quantity <= 0
      )
    ) {
      setError("Quantity must be greater than zero.");
      return;
    }
    if (
      items.some(
        (item) => !Number.isFinite(Number(item.discount)) || item.discount < 0
      )
    ) {
      setError("Discount must be a valid non-negative amount.");
      return;
    }

    const exceedsGross = items.some((item) => {
      const product = getProductForItem(item);
      if (!product) return true;
      const factor = 1 + Math.max(0, Number(product.gstRate) || 0) / 100;
      const gross =
        product.sellingPrice *
        item.quantity *
        (isUnregistered && product.taxType === "EXCLUSIVE" ? factor : 1);
      return item.discount > gross;
    });

    if (exceedsGross) {
      setError("Discount cannot exceed the product's gross amount.");
      return;
    }

    setSaving(true);

    try {
      // Send only the API contract fields; rowId and productSnapshot are local draft/UI data.
      // Server calculateItem expects an EXCLUSIVE product discount before GST.
      // Convert the unregistered customer's inclusive discount to that basis.
      const apiItems = items.map((item) => {
        const product = getProductForItem(item);
        if (!product) {
          throw new Error(
            "A selected product is missing. Please select it again."
          );
        }

        const baseItem = {
          productId: item.productId,
          quantity: item.quantity,
          discount: item.discount,
        };

        if (!isUnregistered || product.taxType !== "EXCLUSIVE") {
          return baseItem;
        }

        const factor = 1 + Math.max(0, Number(product.gstRate) || 0) / 100;
        return {
          ...baseItem,
          discount: roundMoney(Number(item.discount) / factor),
        };
      });

      const response = await fetch("/api/admin/billing/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessProfileId,
          customerId,
          invoiceDate,
          dueDate: dueDate || null,
          notes,
          items: apiItems,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create invoice.");
      }

      draftSubmittedRef.current = true;
      try {
        window.localStorage.removeItem(INVOICE_DRAFT_KEY);
      } catch {
        // Successful invoice creation must not be blocked by localStorage.
      }

      setDraftStatus("idle");
      window.alert(
        `Draft Invoice ${result.data.invoiceNumber} created successfully!`
      );
      router.push(`/admin/distributor/invoices/${result.data._id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create invoice."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-slate-500">
        <RefreshCw className="animate-spin" size={18} />
        Loading invoice data...
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 px-3 py-4 text-slate-900 sm:px-4 md:px-6 md:py-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/distributor/invoices"
              className="rounded-xl border border-slate-200 bg-white p-2"
              aria-label="Back to invoices"
            >
              <ArrowLeft size={19} />
            </Link>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                Billing / Invoices
              </p>
              <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
                Create Invoice
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Create a draft invoice for a registered or unregistered
                customer.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {draftStatus !== "idle" && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                {draftStatus === "saving" ? (
                  <RefreshCw size={14} className="animate-spin text-blue-600" />
                ) : draftStatus === "unavailable" ? (
                  <Clock3 size={14} className="text-amber-600" />
                ) : (
                  <Check size={14} className="text-green-600" />
                )}
                <span>
                  {draftStatus === "saving"
                    ? "Saving draft..."
                    : draftStatus === "unavailable"
                      ? "Browser storage unavailable"
                      : draftStatus === "restored"
                        ? "Draft restored"
                        : "Draft saved"}
                  {lastSavedAt && draftStatus !== "saving"
                    ? ` · ${new Date(lastSavedAt).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={discardDraft}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw size={14} />
              Discard Draft
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-5 flex items-center gap-2 font-bold text-slate-900">
              <FileText size={19} className="text-blue-600" />
              Invoice Information
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Business Profile">
                <ProfileSearchSelect
                  profiles={profiles}
                  value={businessProfileId}
                  onChange={(nextProfileId) => {
                    if (nextProfileId === businessProfileId) return;
                    setBusinessProfileId(nextProfileId);
                    setCustomerId("");
                    setProducts([]);
                    setItems([createInvoiceItem()]);
                  }}
                />
              </Field>

              <Field label="Customer">
                <select
                  required
                  value={customerId}
                  onChange={(event) => setCustomerId(event.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  style={{ colorScheme: "light" }}
                >
                  <option value="">Select Customer</option>
                  {customers
                    .filter(
                      (customer) =>
                        String(customer.businessProfileId || "") ===
                        businessProfileId
                    )
                    .map((customer) => (
                      <option key={customer._id} value={customer._id}>
                        {customer.customerName}
                        {customer.customerType !== "UNREGISTERED" &&
                        customer.gstin
                          ? ` (${customer.gstin})`
                          : ""}
                      </option>
                    ))}
                </select>
              </Field>

              <Field label="Invoice Date">
                <input
                  required
                  type="date"
                  value={invoiceDate}
                  onChange={(event) => setInvoiceDate(event.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  style={{ colorScheme: "light" }}
                />
              </Field>

              <Field label="Due Date">
                <input
                  type="date"
                  min={invoiceDate}
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  style={{ colorScheme: "light" }}
                />
              </Field>
            </div>

            {selectedCustomer && (
              <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-slate-800">
                    {selectedCustomer.customerName}
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      isUnregistered
                        ? "bg-amber-100 text-amber-800"
                        : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {isUnregistered
                      ? "Unregistered Customer"
                      : "Registered Customer"}
                  </span>
                </div>

                {selectedCustomer.businessName && (
                  <p className="mt-1 text-slate-600">
                    {selectedCustomer.businessName}
                  </p>
                )}
                <p className="mt-1 text-slate-500">
                  {selectedCustomer.phone}
                  {!isUnregistered && selectedCustomer.gstin
                    ? ` • ${selectedCustomer.gstin}`
                    : ""}
                </p>
                <p className="mt-1 text-slate-500">
                  Place of Supply:{" "}
                  {selectedCustomer.billingAddress?.state || "—"}
                </p>

                {!isUnregistered && (
                  <p className="mt-1 font-semibold text-blue-600">
                    {intraState
                      ? "Intra-State Supply (CGST + SGST)"
                      : "Inter-State Supply (IGST)"}
                  </p>
                )}

                {isUnregistered && (
                  <p className="mt-1 text-xs text-slate-500">
                    Displayed rates include applicable GST. Tax details remain
                    in invoice records.
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="relative rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-bold text-slate-900">Invoice Items</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Each row has its own searchable product selector. Your earlier
                  selections remain saved while you search other rows.
                </p>
              </div>

              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
              >
                <Plus size={17} />
                Add Item
              </button>
            </div>

            {/* Desktop/tablet landscape layout */}
            <div className="hidden xl:block">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Product / Search</th>
                    {!isUnregistered && <th className="px-4 py-3">HSN/SAC</th>}
                    <th className="px-4 py-3">Weight</th>
                    <th className="px-4 py-3">MRP</th>
                    <th className="px-4 py-3">
                      {isUnregistered ? "Rate (Incl. GST)" : "Rate"}
                    </th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">
                      {isUnregistered ? "Discount (Incl. GST)" : "Discount"}
                    </th>
                    {!isUnregistered && <th className="px-4 py-3">GST</th>}
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, index) => {
                    const calculation = calculations.rows[index];
                    const product = calculation.product;
                    return (
                      <tr key={item.rowId} className="align-top">
                        <td className="min-w-[270px] px-4 py-3">
                          <ProductSearchSelect
                            businessProfileId={businessProfileId}
                            selectedProduct={product}
                            disabled={!businessProfileId}
                            onProductsLoaded={mergeProducts}
                            onSelect={(selected) =>
                              selectProductForRow(item.rowId, selected)
                            }
                          />
                          {product && (
                            <p className="mt-1.5 text-xs text-slate-500">
                              {product.sku || "No SKU"}
                              {product.brand ? ` • ${product.brand}` : ""}
                              {product.taxType ? ` • ${product.taxType}` : ""}
                            </p>
                          )}
                        </td>
                        {!isUnregistered && (
                          <td className="px-4 py-3 text-slate-700">
                            {product?.hsnSacCode || "—"}
                          </td>
                        )}
                        <td className="px-4 py-3 text-slate-700">
                          {product?.size || "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          ₹{money(product?.mrp || 0)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          ₹{money(calculation.displayedRate)}
                        </td>
                        <td className="w-24 px-4 py-3">
                          <input
                            type="number"
                            min="0.001"
                            step="0.001"
                            value={item.quantity}
                            onChange={(event) =>
                              updateItem(
                                item.rowId,
                                "quantity",
                                Number(event.target.value)
                              )
                            }
                            className="w-full min-w-[76px] rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                            style={{ colorScheme: "light" }}
                            aria-label={`Quantity for item ${index + 1}`}
                          />
                        </td>
                        <td className="w-36 px-4 py-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.discount}
                            onChange={(event) =>
                              updateItem(
                                item.rowId,
                                "discount",
                                Number(event.target.value)
                              )
                            }
                            className="w-full min-w-[100px] rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                            style={{ colorScheme: "light" }}
                            aria-label={`Discount for item ${index + 1}`}
                          />
                        </td>
                        {!isUnregistered && (
                          <td className="px-4 py-3 text-slate-700">
                            {product?.gstRate ?? 0}%
                          </td>
                        )}
                        <td className="px-4 py-3 font-bold text-slate-900">
                          ₹{money(calculation.total)}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={items.length === 1}
                            onClick={() => removeItem(item.rowId)}
                            aria-label={`Remove item ${index + 1}`}
                            className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-30"
                          >
                            <Trash2 size={17} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile-first product cards: no forced horizontal scrolling */}
            <div className="grid gap-3 p-3 xl:hidden">
              {items.map((item, index) => {
                const calculation = calculations.rows[index];
                const product = calculation.product;
                return (
                  <article
                    key={item.rowId}
                    className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                          Item {index + 1}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                          {product?.name || "Choose a product"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={items.length === 1}
                        onClick={() => removeItem(item.rowId)}
                        aria-label={`Remove item ${index + 1}`}
                        className="shrink-0 rounded-xl border border-red-100 p-2.5 text-red-600 hover:bg-red-50 disabled:opacity-30"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <ProductSearchSelect
                      businessProfileId={businessProfileId}
                      selectedProduct={product}
                      disabled={!businessProfileId}
                      onProductsLoaded={mergeProducts}
                      onSelect={(selected) =>
                        selectProductForRow(item.rowId, selected)
                      }
                    />
                    {product && (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3">
                        {!isUnregistered && (
                          <div>
                            <p className="text-slate-500">HSN/SAC</p>
                            <p className="mt-0.5 font-semibold text-slate-900">
                              {product.hsnSacCode || "—"}
                            </p>
                          </div>
                        )}
                        <div>
                          <p className="text-slate-500">Weight</p>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            {product.size || "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">MRP</p>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            ₹{money(product.mrp || 0)}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">
                            Rate {isUnregistered ? "(Incl. GST)" : ""}
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            ₹{money(calculation.displayedRate)}
                          </p>
                        </div>
                        {!isUnregistered && (
                          <div>
                            <p className="text-slate-500">GST</p>
                            <p className="mt-0.5 font-semibold text-slate-900">
                              {product.gstRate || 0}%
                            </p>
                          </div>
                        )}
                        <div>
                          <p className="text-slate-500">Tax Type</p>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            {product.taxType}
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block min-w-0">
                        <span className="mb-1 block text-xs font-semibold text-slate-600">
                          Quantity
                        </span>
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={item.quantity}
                          onChange={(event) =>
                            updateItem(
                              item.rowId,
                              "quantity",
                              Number(event.target.value)
                            )
                          }
                          className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                          style={{ colorScheme: "light" }}
                        />
                      </label>
                      <label className="block min-w-0">
                        <span className="mb-1 block text-xs font-semibold text-slate-600">
                          {isUnregistered ? "Discount (Incl. GST)" : "Discount"}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.discount}
                          onChange={(event) =>
                            updateItem(
                              item.rowId,
                              "discount",
                              Number(event.target.value)
                            )
                          }
                          className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 shadow-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                          style={{ colorScheme: "light" }}
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-blue-50 px-3 py-3">
                      <span className="text-sm font-semibold text-slate-700">
                        Line Total
                      </span>
                      <span className="text-lg font-extrabold text-blue-800">
                        ₹{money(calculation.total)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>

            {!businessProfileId && (
              <p className="border-t border-slate-100 p-5 text-sm text-amber-700">
                Select a business profile before searching and selecting
                products.
              </p>
            )}

            {businessProfileId && items.every((item) => !item.productId) && (
              <p className="border-t border-slate-100 p-5 text-sm text-slate-500">
                Search for a product in the first row, then use “Add Item” to
                add more products. Each row searches independently.
              </p>
            )}
          </section>

          <section className="flex justify-end">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
                <Calculator size={19} className="text-blue-600" />
                Invoice Summary
              </h2>

              {!isUnregistered && (
                <>
                  <TotalRow label="Subtotal" value={calculations.subtotal} />
                  <TotalRow label="Discount" value={calculations.discount} />
                  <TotalRow
                    label="Taxable Amount"
                    value={calculations.taxable}
                  />
                  {intraState ? (
                    <>
                      <TotalRow label="CGST" value={calculations.cgst} />
                      <TotalRow label="SGST" value={calculations.sgst} />
                    </>
                  ) : (
                    <TotalRow label="IGST" value={calculations.igst} />
                  )}
                  <TotalRow label="Round Off" value={calculations.roundOff} />
                </>
              )}

              <div className="mt-4 flex justify-between border-t border-slate-200 pt-4">
                <span className="font-bold text-slate-900">
                  {isUnregistered ? "Final Payable Amount" : "Grand Total"}
                </span>
                <span className="text-2xl font-extrabold text-blue-700">
                  ₹{money(calculations.grandTotal)}
                </span>
              </div>

              {isUnregistered && (
                <p className="mt-2 text-xs text-slate-500">
                  Final amount includes applicable GST. Tax details are retained
                  in invoice records.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <Field label="Notes">
              <textarea
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Additional invoice notes..."
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </Field>
          </section>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link
              href="/admin/distributor/invoices"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={
                saving ||
                !businessProfileId ||
                !customerId ||
                items.length === 0
              }
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <RefreshCw size={17} className="animate-spin" />
              ) : (
                <Save size={17} />
              )}
              {saving ? "Saving Invoice..." : "Save Draft Invoice"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProfileSearchSelect({
  profiles,
  value,
  onChange,
}: {
  profiles: Profile[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const selected = profiles.find((profile) => profile._id === value) || null;

  const filteredProfiles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return profiles;
    return profiles.filter((profile) =>
      `${profile.tradeName || ""} ${profile.legalName || ""} ${profile.state || ""} ${profile.stateCode || ""}`
        .toLowerCase()
        .includes(normalized)
    );
  }, [profiles, query]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const choose = (profile: Profile) => {
    onChange(profile._id);
    setOpen(false);
    setQuery("");
    setHighlightedIndex(0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery("");
    } else if (event.key === "ArrowDown" && filteredProfiles.length) {
      event.preventDefault();
      setHighlightedIndex((current) =>
        Math.min(current + 1, filteredProfiles.length - 1)
      );
    } else if (event.key === "ArrowUp" && filteredProfiles.length) {
      event.preventDefault();
      setHighlightedIndex((current) => Math.max(0, current - 1));
    } else if (event.key === "Enter" && filteredProfiles[highlightedIndex]) {
      event.preventDefault();
      choose(filteredProfiles[highlightedIndex]);
    }
  };

  return (
    <div ref={containerRef} className="relative z-30 w-full min-w-0">
      <button
        type="button"
        disabled={profiles.length === 0}
        onClick={() => {
          if (profiles.length === 0) return;
          setOpen(true);
          setQuery("");
          window.setTimeout(() => inputRef.current?.focus(), 0);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-left text-sm text-slate-900 shadow-sm outline-none transition hover:border-blue-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
      >
        <span className="min-w-0 flex-1 truncate font-medium text-slate-900">
          {selected
            ? selected.tradeName || selected.legalName
            : "Search and select business profile..."}
        </span>
        <ChevronDown size={16} className="shrink-0 text-slate-500" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-[60] mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center gap-2 border-b border-slate-100 bg-white px-3 py-3">
            <Search size={17} className="shrink-0 text-blue-600" />
            <input
              ref={inputRef}
              autoFocus
              type="search"
              role="combobox"
              aria-label="Search business profiles"
              aria-expanded={open}
              aria-controls={listboxId}
              aria-autocomplete="list"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setHighlightedIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search trade name, legal name or state..."
              autoComplete="off"
              spellCheck={false}
              className="h-7 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-medium text-slate-900 caret-slate-900 outline-none placeholder:text-slate-500 focus:border-0 focus:outline-none focus:ring-0"
              style={{
                color: "#0f172a",
                backgroundColor: "transparent",
                caretColor: "#0f172a",
                colorScheme: "light",
              }}
            />
            <button
              type="button"
              aria-label="Close profile search"
              onClick={() => {
                setOpen(false);
                setQuery("");
              }}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X size={16} />
            </button>
          </div>
          <div
            id={listboxId}
            role="listbox"
            aria-label="Business profiles"
            className="max-h-64 overflow-y-auto p-1.5"
          >
            {filteredProfiles.length === 0 ? (
              <p className="px-3 py-5 text-center text-sm text-slate-600">
                No business profiles match your search.
              </p>
            ) : (
              filteredProfiles.map((profile, index) => {
                const isSelected = profile._id === value;
                return (
                  <button
                    key={profile._id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => choose(profile)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition ${
                      highlightedIndex === index
                        ? "bg-blue-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-900">
                        {profile.tradeName || profile.legalName}
                      </span>
                      {profile.tradeName &&
                        profile.legalName !== profile.tradeName && (
                          <span className="mt-0.5 block truncate text-xs text-slate-600">
                            {profile.legalName}
                          </span>
                        )}
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {[
                          profile.state,
                          profile.stateCode ? `Code ${profile.stateCode}` : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Business profile"}
                      </span>
                    </span>
                    {isSelected && (
                      <Check size={17} className="shrink-0 text-blue-700" />
                    )}
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            {filteredProfiles.length} of {profiles.length} business profiles
          </div>
        </div>
      )}
    </div>
  );
}

function ProductSearchSelect({
  businessProfileId,
  selectedProduct,
  disabled,
  onProductsLoaded,
  onSelect,
}: {
  businessProfileId: string;
  selectedProduct: Product | null;
  disabled: boolean;
  onProductsLoaded: (products: Product[]) => void;
  onSelect: (product: Product) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [retryToken, setRetryToken] = useState(0);
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !businessProfileId) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const isFirstPage = page === 1;
      if (isFirstPage) {
        setLoading(true);
        setSearchError("");
      } else {
        setLoadingMore(true);
      }

      try {
        const params = new URLSearchParams({
          search: query.trim(),
          businessProfileId,
          page: String(page),
          limit: String(PRODUCT_SEARCH_PAGE_SIZE),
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

        const result: ProductSearchResponse = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to search products.");
        }

        const incoming = Array.isArray(result.data?.products)
          ? result.data.products
          : [];

        setResults((previous) => {
          if (isFirstPage) return incoming;

          const byId = new Map(
            previous.map((product) => [product._id, product])
          );
          incoming.forEach((product) => byId.set(product._id, product));
          return Array.from(byId.values());
        });
        setTotal(Number(result.data?.total || 0));
        setTotalPages(Math.max(1, Number(result.data?.totalPages || 1)));
        setHighlightedIndex(0);
        onProductsLoaded(incoming);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        const message =
          err instanceof Error ? err.message : "Unable to search products.";
        setSearchError(message);

        if (page > 1) {
          setPage(1);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, page, businessProfileId, onProductsLoaded, retryToken]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const visibleResults = useMemo(() => {
    if (
      selectedProduct &&
      !results.some((product) => product._id === selectedProduct._id) &&
      (!query.trim() ||
        selectedProduct.name
          .toLowerCase()
          .includes(query.trim().toLowerCase()) ||
        (selectedProduct.sku || "")
          .toLowerCase()
          .includes(query.trim().toLowerCase()))
    ) {
      return [selectedProduct, ...results];
    }

    return results;
  }, [results, selectedProduct, query]);

  const chooseProduct = (product: Product) => {
    onSelect(product);
    setOpen(false);
    setQuery("");
    setPage(1);
    setSearchError("");
  };

  const openSearch = () => {
    if (disabled) return;
    setQuery("");
    setPage(1);
    setResults([]);
    setSearchError("");
    setLoading(true);
    setOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery("");
      return;
    }

    if (event.key === "ArrowDown" && visibleResults.length > 0) {
      event.preventDefault();
      setHighlightedIndex((current) =>
        Math.min(current + 1, visibleResults.length - 1)
      );
      return;
    }

    if (event.key === "ArrowUp" && visibleResults.length > 0) {
      event.preventDefault();
      setHighlightedIndex((current) => Math.max(0, current - 1));
      return;
    }

    if (
      event.key === "Enter" &&
      visibleResults.length > 0 &&
      visibleResults[highlightedIndex]
    ) {
      event.preventDefault();
      chooseProduct(visibleResults[highlightedIndex]);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full min-w-0 ${open ? "z-50" : "z-10"}`}
    >
      {!open ? (
        <button
          type="button"
          disabled={disabled}
          onClick={openSearch}
          aria-haspopup="listbox"
          aria-expanded={false}
          className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-left text-sm text-slate-900 shadow-sm outline-none transition hover:border-blue-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
        >
          <span className="min-w-0 flex-1">
            {selectedProduct ? (
              <>
                <span className="block truncate font-semibold text-slate-800">
                  {selectedProduct.name}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {selectedProduct.sku || "No SKU"} · ₹
                  {money(selectedProduct.sellingPrice)}
                </span>
              </>
            ) : (
              <span className="text-slate-500">
                Search and select product...
              </span>
            )}
          </span>
          <ChevronDown size={16} className="shrink-0 text-slate-400" />
        </button>
      ) : (
        <div className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-blue-500 bg-white px-3 py-2.5 shadow-sm ring-4 ring-blue-100">
          <Search size={16} className="shrink-0 text-blue-500" />
          <input
            ref={inputRef}
            autoFocus
            type="search"
            role="combobox"
            aria-label="Search billing products"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
              setResults([]);
              setTotal(0);
              setTotalPages(1);
              setSearchError("");
              setLoading(true);
              setHighlightedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Name, SKU or HSN/SAC..."
            autoComplete="off"
            spellCheck={false}
            className="h-6 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm font-medium text-slate-900 caret-slate-900 outline-none ring-0 placeholder:text-slate-500 focus:border-0 focus:outline-none focus:ring-0"
            style={{
              color: "#0f172a",
              backgroundColor: "transparent",
              caretColor: "#0f172a",
              colorScheme: "light",
            }}
          />
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setQuery("");
            }}
            aria-label="Close product search"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Matching billing products"
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl"
        >
          {loading ? (
            <div className="flex items-center gap-2 px-3 py-4 text-xs text-slate-500">
              <RefreshCw size={14} className="animate-spin text-blue-600" />
              Searching products...
            </div>
          ) : searchError ? (
            <div className="space-y-2 px-3 py-3">
              <p className="text-xs text-red-600">{searchError}</p>
              <button
                type="button"
                onClick={() => {
                  setSearchError("");
                  setPage(1);
                  setResults([]);
                  setRetryToken((current) => current + 1);
                }}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Try search again
              </button>
            </div>
          ) : visibleResults.length === 0 ? (
            <div className="px-3 py-4 text-xs text-slate-500">
              {query.trim()
                ? "No products match this search. Try another name, SKU or HSN/SAC."
                : "No active products found for this business profile."}
            </div>
          ) : (
            <>
              {visibleResults.map((product, index) => {
                const isSelected = selectedProduct?._id === product._id;

                return (
                  <button
                    key={product._id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => chooseProduct(product)}
                    className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition ${
                      highlightedIndex === index
                        ? "bg-blue-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-800">
                        {product.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        SKU: {product.sku || "—"}
                        {product.size ? ` · ${product.size}` : ""}
                        {product.hsnSacCode
                          ? ` · HSN ${product.hsnSacCode}`
                          : ""}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-400">
                        {product.taxType} · GST {product.gstRate || 0}%
                        {product.brand ? ` · ${product.brand}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-right">
                      <span className="block text-sm font-bold text-slate-800">
                        ₹{money(product.sellingPrice)}
                      </span>
                      {isSelected && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-green-700">
                          <Check size={12} /> Selected
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-3 py-2">
                <span className="text-[11px] text-slate-400">
                  {total.toLocaleString("en-IN")} matching products
                </span>
                {page < totalPages && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => setPage((current) => current + 1)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50"
                  >
                    {loadingMore ? (
                      <RefreshCw size={12} className="animate-spin" />
                    ) : (
                      <ChevronDown size={13} />
                    )}
                    Load more
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-800">₹{money(value)}</span>
    </div>
  );
}
