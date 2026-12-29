"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useId,
  useState,
  type CSSProperties,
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
  ShoppingCart,
  ChevronDown,
  Check,
  X,
  AlertCircle,
  PackageSearch,
  CalendarDays,
  UserRound,
  Building2,
} from "lucide-react";

type Profile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  state?: string;
  stateCode?: string;
  isDefault?: boolean;
  invoiceSettings?: { terms?: string };
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  gstin?: string;
  phone?: string;
  email?: string;
  customerType?: string;
  businessProfileId?: string;
  billingAddress?: {
    state?: string;
    stateCode?: string;
    city?: string;
    addressLine1?: string;
  };
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  hsnSacCode?: string;
  size?: string;
  mrp?: number;
  sellingPrice: number;
  gstRate: number;
  taxType: "EXCLUSIVE" | "INCLUSIVE";
  unit?: string;
  productType?: "GOODS" | "SERVICE";
};

type OrderItem = {
  rowKey: string;
  productId: string;
  quantity: number;
  discount: number;
};

type ApiResult<T> = {
  success?: boolean;
  message?: string;
  data?: T;
};

const money = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const roundMoney = (value: number) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const today = () => {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

// Explicit light-mode styling prevents inherited dark global input styles from
// making text, placeholder values, or native date/select controls unreadable.
const LIGHT_CONTROL_STYLE: CSSProperties = {
  backgroundColor: "#ffffff",
  color: "#0f172a",
  colorScheme: "light",
  caretColor: "#0f172a",
};

const CONTROL_CLASS =
  "block min-h-12 w-full rounded-xl border border-slate-300 !bg-white px-3 py-3 text-base font-medium !text-slate-900 shadow-sm outline-none placeholder:!text-slate-500 focus:border-blue-600 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:!bg-slate-100 disabled:!text-slate-500 sm:text-sm";

const LABEL_CLASS = "mb-1.5 block text-sm font-semibold text-slate-700";

function Field({
  label,
  children,
  required = false,
  className = "",
}: {
  label: string;
  children: ReactNode;
  required?: boolean;
  className?: string;
}) {
  return (
    <label className={`block min-w-0 space-y-1.5 ${className}`}>
      <span className="block text-sm font-semibold text-slate-700">
        {label}
        {required && <span className="ml-1 text-red-600">*</span>}
      </span>
      {children}
    </label>
  );
}

function ReadOnlyValue({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-2.5 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p
        className={`mt-1 break-words text-sm ${
          strong ? "font-bold text-slate-900" : "font-semibold text-slate-700"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <span className="text-slate-600">{label}</span>
      <span className="font-semibold tabular-nums text-slate-900">
        ₹{money(value)}
      </span>
    </div>
  );
}

function ProductCombobox({
  products,
  value,
  onChange,
  disabled = false,
}: {
  products: Product[];
  value: string;
  onChange: (productId: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const selectedProduct = products.find((product) => product._id === value);

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return products;

    return products.filter((product) =>
      [
        product.name,
        product.sku,
        product.hsnSacCode,
        product.size,
        product.unit,
        product.productType,
        product.taxType,
      ].some((field) =>
        String(field || "")
          .toLocaleLowerCase()
          .includes(normalized)
      )
    );
  }, [products, query]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setOpen(false);
        setQuery("");
        setActiveIndex(0);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const chooseProduct = (product: Product) => {
    onChange(product._id);
    setQuery("");
    setOpen(false);
    setActiveIndex(0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) =>
        Math.min(current + 1, Math.max(filteredProducts.length - 1, 0))
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter" && open && filteredProducts.length > 0) {
      event.preventDefault();
      chooseProduct(filteredProducts[activeIndex] || filteredProducts[0]);
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
      setActiveIndex(0);
    }
  };

  return (
    <div ref={rootRef} className="relative min-w-0">
      <div className="relative">
        <Search
          size={17}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
        />
        <input
          type="text"
          role="combobox"
          aria-label="Search and select a product"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={
            open && filteredProducts[activeIndex]
              ? `${listboxId}-option-${activeIndex}`
              : undefined
          }
          autoComplete="off"
          disabled={disabled}
          value={open ? query : selectedProduct?.name || ""}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActiveIndex(0);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search product name, SKU, HSN, weight..."
          className={`${CONTROL_CLASS} !min-h-11 pl-10 pr-10`}
          style={LIGHT_CONTROL_STYLE}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (open) {
              setOpen(false);
              setQuery("");
            } else {
              setOpen(true);
              setQuery("");
            }
          }}
          aria-label={open ? "Close product list" : "Open product list"}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50"
        >
          <ChevronDown
            size={17}
            className={`transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {selectedProduct && !open && (
        <p className="mt-1 break-words text-xs font-medium text-slate-600">
          {selectedProduct.sku || "No SKU"} ·{" "}
          {selectedProduct.hsnSacCode || "No HSN"} · ₹
          {money(selectedProduct.sellingPrice)}
        </p>
      )}

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Available products"
          className="absolute left-0 right-0 top-full z-[100] mt-2 max-h-72 min-w-[min(22rem,calc(100vw-3rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 text-slate-900 shadow-2xl"
          style={{ colorScheme: "light" }}
        >
          {filteredProducts.length === 0 ? (
            <div className="px-3 py-6 text-center">
              <PackageSearch size={22} className="mx-auto text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                No matching products
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try another name, SKU, HSN or weight.
              </p>
            </div>
          ) : (
            filteredProducts.map((product, index) => {
              const isSelected = product._id === value;
              const isActive = index === activeIndex;

              return (
                <button
                  key={product._id}
                  type="button"
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => chooseProduct(product)}
                  className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-3 text-left transition ${
                    isActive ? "bg-blue-50" : "hover:bg-slate-50"
                  } ${isSelected ? "ring-1 ring-inset ring-blue-200" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-bold text-slate-900">
                      {product.name}
                    </span>
                    <span className="mt-1 block break-words text-xs text-slate-600">
                      SKU: {product.sku || "—"} · HSN:{" "}
                      {product.hsnSacCode || "—"}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {[
                        product.size,
                        product.unit,
                        `${Number(product.gstRate) || 0}% GST`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-extrabold tabular-nums text-slate-900">
                      ₹{money(product.sellingPrice)}
                    </span>
                    {isSelected && (
                      <Check size={16} className="text-blue-600" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default function CreateSalesOrderPage() {
  const router = useRouter();
  const itemSequence = useRef(1);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [businessProfileId, setBusinessProfileId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [orderDate, setOrderDate] = useState(today());
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [items, setItems] = useState<OrderItem[]>([
    { rowKey: "item-1", productId: "", quantity: 1, discount: 0 },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        setError("");
        const [profileResponse, customerResponse, productResponse] =
          await Promise.all([
            fetch("/api/admin/billing/business-profile", {
              credentials: "include",
              cache: "no-store",
            }),
            fetch("/api/admin/billing/customers?limit=100", {
              credentials: "include",
              cache: "no-store",
            }),
            fetch(
              "/api/admin/billing/products?purpose=distributor-sales&limit=100",
              {
                credentials: "include",
                cache: "no-store",
              }
            ),
          ]);

        const [profileData, customerData, productData] = (await Promise.all([
          profileResponse.json(),
          customerResponse.json(),
          productResponse.json(),
        ])) as [
          ApiResult<Profile[]>,
          ApiResult<{ customers?: Customer[] }>,
          ApiResult<{ products?: Product[] }>,
        ];

        if (!profileResponse.ok || !profileData.success) {
          throw new Error(
            profileData.message || "Unable to load business profiles."
          );
        }
        if (!customerResponse.ok || !customerData.success) {
          throw new Error(customerData.message || "Unable to load customers.");
        }
        if (!productResponse.ok || !productData.success) {
          throw new Error(productData.message || "Unable to load products.");
        }

        const profileList = Array.isArray(profileData.data)
          ? profileData.data
          : [];
        const customerList = Array.isArray(customerData.data?.customers)
          ? customerData.data.customers
          : [];
        const productList = Array.isArray(productData.data?.products)
          ? productData.data.products
          : [];

        if (cancelled) return;

        setProfiles(profileList);
        setCustomers(customerList);
        setProducts(productList);

        const defaultProfile =
          profileList.find((profile) => profile.isDefault) || profileList[0];
        if (defaultProfile) {
          setBusinessProfileId(defaultProfile._id);
          setTerms(defaultProfile.invoiceSettings?.terms || "");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load sales order data."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProfile = profiles.find(
    (profile) => profile._id === businessProfileId
  );
  const selectedCustomer = customers.find(
    (customer) => customer._id === customerId
  );

  const customerList = customers.filter(
    (customer) => String(customer.businessProfileId || "") === businessProfileId
  );

  const sellerStateCode = String(selectedProfile?.stateCode || "").trim();
  const customerStateCode = String(
    selectedCustomer?.billingAddress?.stateCode || ""
  ).trim();
  const hasValidStateCodes =
    /^[0-9]{2}$/.test(sellerStateCode) && /^[0-9]{2}$/.test(customerStateCode);
  const intraState =
    hasValidStateCodes && sellerStateCode === customerStateCode;

  const calculations = useMemo(() => {
    const rows = items.map((item) => {
      const product =
        products.find((entry) => entry._id === item.productId) || null;
      if (!product) {
        return {
          product: null,
          gross: 0,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
        };
      }

      const quantity = Math.max(0, Number(item.quantity) || 0);
      const discount = Math.max(0, Number(item.discount) || 0);
      const rate = Math.max(0, Number(product.sellingPrice) || 0);
      const gstRate = Math.max(0, Number(product.gstRate) || 0);
      const gross = roundMoney(rate * quantity);
      const discountedAmount = Math.max(0, gross - discount);

      let taxable: number;
      let tax: number;
      if (product.taxType === "INCLUSIVE") {
        taxable =
          gstRate === 0
            ? discountedAmount
            : discountedAmount / (1 + gstRate / 100);
        tax = discountedAmount - taxable;
      } else {
        taxable = discountedAmount;
        tax = (taxable * gstRate) / 100;
      }

      taxable = roundMoney(taxable);
      tax = roundMoney(tax);
      const cgst = intraState ? roundMoney(tax / 2) : 0;
      const sgst = intraState ? roundMoney(tax - cgst) : 0;
      const igst = intraState ? 0 : tax;
      const total = roundMoney(taxable + cgst + sgst + igst);

      return { product, gross, taxable, cgst, sgst, igst, total };
    });

    const subtotal = roundMoney(rows.reduce((sum, row) => sum + row.gross, 0));
    const totalDiscount = roundMoney(
      items.reduce(
        (sum, item) => sum + Math.max(0, Number(item.discount) || 0),
        0
      )
    );
    const taxableAmount = roundMoney(
      rows.reduce((sum, row) => sum + row.taxable, 0)
    );
    const totalCgst = roundMoney(rows.reduce((sum, row) => sum + row.cgst, 0));
    const totalSgst = roundMoney(rows.reduce((sum, row) => sum + row.sgst, 0));
    const totalIgst = roundMoney(rows.reduce((sum, row) => sum + row.igst, 0));
    const exactTotal = roundMoney(
      taxableAmount + totalCgst + totalSgst + totalIgst
    );
    const grandTotal = Math.round(exactTotal);

    return {
      rows,
      subtotal,
      totalDiscount,
      taxableAmount,
      totalCgst,
      totalSgst,
      totalIgst,
      roundOff: roundMoney(grandTotal - exactTotal),
      grandTotal,
    };
  }, [items, products, intraState]);

  const updateItem = (
    rowKey: string,
    field: keyof Omit<OrderItem, "rowKey">,
    value: string | number
  ) => {
    setItems((previous) =>
      previous.map((item) =>
        item.rowKey === rowKey ? { ...item, [field]: value } : item
      )
    );
  };

  const addItem = () => {
    itemSequence.current += 1;
    setItems((previous) => [
      ...previous,
      {
        rowKey: `item-${itemSequence.current}`,
        productId: "",
        quantity: 1,
        discount: 0,
      },
    ]);
  };

  const removeItem = (rowKey: string) => {
    setItems((previous) => previous.filter((item) => item.rowKey !== rowKey));
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!businessProfileId || !selectedProfile) {
      setError("Please select a business profile.");
      return;
    }
    if (!customerId || !selectedCustomer) {
      setError("Please select a customer.");
      return;
    }
    if (!hasValidStateCodes) {
      setError(
        "Seller and customer state codes are required. Please check the business profile and customer's billing address."
      );
      return;
    }
    if (!orderDate) {
      setError("Please select an order date.");
      return;
    }
    if (expectedDeliveryDate && expectedDeliveryDate < orderDate) {
      setError("Expected delivery date cannot be before order date.");
      return;
    }
    if (items.length === 0 || items.some((item) => !item.productId)) {
      setError("Select a product for every row.");
      return;
    }
    if (
      items.some(
        (item) =>
          !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0
      )
    ) {
      setError("Quantity must be greater than zero.");
      return;
    }
    if (
      items.some(
        (item) =>
          !Number.isFinite(Number(item.discount)) || Number(item.discount) < 0
      )
    ) {
      setError("Discount must be a valid non-negative amount.");
      return;
    }

    const exceedsGross = items.some((item, index) => {
      const row = calculations.rows[index];
      return !row.product || Number(item.discount) > row.gross;
    });
    if (exceedsGross) {
      setError("Discount cannot exceed the product's gross amount.");
      return;
    }

    try {
      setSaving(true);
      const response = await fetch("/api/admin/distributor/sales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          businessProfileId,
          customerId,
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || null,
          notes,
          terms,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: Number(item.quantity),
            discount: roundMoney(Number(item.discount)),
          })),
        }),
      });

      const result = (await response.json()) as ApiResult<{
        orderNumber?: string;
        _id?: string;
      }>;
      if (!response.ok || !result.success || !result.data?._id) {
        throw new Error(result.message || "Unable to create sales order.");
      }

      window.alert(
        `Draft Sales Order ${result.data.orderNumber || ""} created successfully!`
      );
      router.push(`/admin/distributor/sales/${result.data._id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create sales order."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 rounded-2xl bg-slate-950 px-4 text-sm font-semibold text-slate-200">
        <RefreshCw className="animate-spin text-blue-400" size={19} />
        Loading sales order data...
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1600px] space-y-5 px-3 pb-10 pt-3 sm:space-y-6 sm:px-5 sm:pt-5 lg:px-6">
      <header className="flex min-w-0 items-start gap-3 sm:items-center">
        <Link
          href="/admin/distributor/sales"
          className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20 sm:mt-0"
          aria-label="Back to sales orders"
        >
          <ArrowLeft size={19} />
        </Link>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-400 sm:text-xs">
            <span className="h-2 w-2 rounded-full bg-blue-400" />
            Distributor / Sales Orders
          </p>
          <h1 className="mt-1 break-words text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Create Sales Order
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Prepare a draft order for a registered or unregistered customer.
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 shadow-sm sm:p-4"
        >
          <AlertCircle size={19} className="mt-0.5 shrink-0 text-red-600" />
          <p className="min-w-0 flex-1">{error}</p>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
            className="rounded-lg p-1 text-red-700 hover:bg-red-100"
          >
            <X size={17} />
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5 sm:space-y-6">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900 sm:mb-5">
            <FileText size={19} className="text-blue-600" />
            Order Information
          </h2>

          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Business Profile" required>
              <select
                required
                value={businessProfileId}
                onChange={(event) => {
                  const nextProfileId = event.target.value;
                  const profile = profiles.find(
                    (entry) => entry._id === nextProfileId
                  );
                  setBusinessProfileId(nextProfileId);
                  setCustomerId("");
                  setItems([
                    {
                      rowKey: "item-1",
                      productId: "",
                      quantity: 1,
                      discount: 0,
                    },
                  ]);
                  itemSequence.current = 1;
                  setTerms(profile?.invoiceSettings?.terms || "");
                }}
                className={CONTROL_CLASS}
                style={LIGHT_CONTROL_STYLE}
              >
                <option value="">Select Business</option>
                {profiles.map((profile) => (
                  <option key={profile._id} value={profile._id}>
                    {profile.tradeName || profile.legalName}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Customer" required>
              <select
                required
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                className={CONTROL_CLASS}
                style={LIGHT_CONTROL_STYLE}
                disabled={!businessProfileId}
              >
                <option value="">Select Customer</option>
                {customerList.map((customer) => (
                  <option key={customer._id} value={customer._id}>
                    {customer.customerName}
                    {customer.businessName ? ` — ${customer.businessName}` : ""}
                  </option>
                ))}
              </select>
              {businessProfileId && customerList.length === 0 && (
                <p className="mt-1.5 text-xs font-medium text-amber-700">
                  No customers are linked to this business profile.
                </p>
              )}
            </Field>

            <Field label="Order Date" required>
              <div className="relative">
                <CalendarDays
                  size={17}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  required
                  type="date"
                  value={orderDate}
                  onChange={(event) => setOrderDate(event.target.value)}
                  className={`${CONTROL_CLASS} pl-10`}
                  style={LIGHT_CONTROL_STYLE}
                />
              </div>
            </Field>

            <Field label="Expected Delivery Date">
              <div className="relative">
                <CalendarDays
                  size={17}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />
                <input
                  type="date"
                  min={orderDate}
                  value={expectedDeliveryDate}
                  onChange={(event) =>
                    setExpectedDeliveryDate(event.target.value)
                  }
                  className={`${CONTROL_CLASS} pl-10`}
                  style={LIGHT_CONTROL_STYLE}
                />
              </div>
            </Field>
          </div>

          {selectedCustomer && (
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-sm sm:p-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <UserRound size={17} className="shrink-0 text-blue-700" />
                <p className="break-words font-bold text-slate-900">
                  {selectedCustomer.customerName}
                </p>
                <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-800">
                  {selectedCustomer.customerType === "UNREGISTERED"
                    ? "Unregistered Customer"
                    : "Registered Customer"}
                </span>
              </div>
              {selectedCustomer.businessName && (
                <p className="mt-1 flex items-center gap-1.5 text-slate-700">
                  <Building2 size={14} /> {selectedCustomer.businessName}
                </p>
              )}
              <p className="mt-1 break-words text-slate-600">
                {[selectedCustomer.phone, selectedCustomer.email]
                  .filter(Boolean)
                  .join(" • ") || "Contact details not available"}
              </p>
              <p className="mt-1 text-slate-600">
                Place of Supply: {selectedCustomer.billingAddress?.state || "—"}
                {customerStateCode ? ` (${customerStateCode})` : ""}
              </p>
              <p className="mt-1 text-slate-600">
                Seller State Code: {sellerStateCode || "Missing"}
              </p>
              {hasValidStateCodes ? (
                <p className="mt-2 font-bold text-blue-800">
                  {intraState
                    ? "Intra-State Supply (CGST + SGST)"
                    : "Inter-State Supply (IGST)"}
                </p>
              ) : (
                <p className="mt-2 font-semibold text-amber-800">
                  State codes are required for GST calculation. Check the
                  business profile and customer billing address.
                </p>
              )}
            </div>
          )}
        </section>

        <section className="min-w-0 overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:p-5">
            <div>
              <h2 className="flex items-center gap-2 font-bold text-slate-900">
                <ShoppingCart size={19} className="text-blue-600" />
                Sales Order Items
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Search the Billing Product catalogue and add products to this
                draft order.
              </p>
            </div>
            <button
              type="button"
              onClick={addItem}
              disabled={products.length === 0}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <Plus size={17} /> Add Item
            </button>
          </div>

          {products.length === 0 ? (
            <div className="p-8 text-center">
              <PackageSearch size={30} className="mx-auto text-slate-400" />
              <p className="mt-3 font-bold text-slate-800">
                No active Billing Products found
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Add products to your Billing Product catalogue before creating a
                sales order.
              </p>
            </div>
          ) : (
            <div className="space-y-3 p-3 sm:p-4">
              {items.map((item, index) => {
                const calculation = calculations.rows[index];
                const product = calculation.product;

                return (
                  <article
                    key={item.rowKey}
                    className="relative grid min-w-0 grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-slate-300 sm:p-4 lg:grid-cols-12"
                    style={{ zIndex: items.length - index }}
                  >
                    <div className="col-span-2 min-w-0 lg:col-span-4">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className={LABEL_CLASS}>
                          Product <span className="text-red-600">*</span>
                        </label>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          Item {index + 1}
                        </span>
                      </div>
                      <ProductCombobox
                        products={products}
                        value={item.productId}
                        onChange={(productId) =>
                          updateItem(item.rowKey, "productId", productId)
                        }
                      />
                    </div>

                    <div className="min-w-0 lg:col-span-1">
                      <ReadOnlyValue
                        label="HSN/SAC"
                        value={product?.hsnSacCode || "—"}
                      />
                    </div>
                    <div className="min-w-0 lg:col-span-1">
                      <ReadOnlyValue
                        label="Weight"
                        value={product?.size || "—"}
                      />
                    </div>
                    <div className="min-w-0 lg:col-span-1">
                      <ReadOnlyValue
                        label="MRP"
                        value={`₹${money(product?.mrp || 0)}`}
                      />
                    </div>
                    <div className="min-w-0 lg:col-span-1">
                      <ReadOnlyValue
                        label="Rate"
                        value={`₹${money(product?.sellingPrice || 0)}`}
                        strong
                      />
                    </div>

                    <Field
                      label="Quantity"
                      required
                      className="min-w-0 lg:col-span-1"
                    >
                      <input
                        required
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={item.quantity}
                        onChange={(event) =>
                          updateItem(
                            item.rowKey,
                            "quantity",
                            event.target.value === ""
                              ? 0
                              : Number(event.target.value)
                          )
                        }
                        className={`${CONTROL_CLASS} !min-h-10 px-2.5 py-2`}
                        style={LIGHT_CONTROL_STYLE}
                      />
                    </Field>

                    <Field
                      label="Discount (₹)"
                      className="min-w-0 lg:col-span-1"
                    >
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.discount}
                        onChange={(event) =>
                          updateItem(
                            item.rowKey,
                            "discount",
                            event.target.value === ""
                              ? 0
                              : Number(event.target.value)
                          )
                        }
                        className={`${CONTROL_CLASS} !min-h-10 px-2.5 py-2`}
                        style={LIGHT_CONTROL_STYLE}
                      />
                    </Field>

                    <div className="min-w-0 lg:col-span-1">
                      <ReadOnlyValue
                        label="GST"
                        value={
                          product ? `${Number(product.gstRate) || 0}%` : "—"
                        }
                      />
                    </div>
                    <div className="min-w-0 lg:col-span-1">
                      <ReadOnlyValue
                        label="Total"
                        value={`₹${money(calculation.total)}`}
                        strong
                      />
                    </div>

                    <div className="col-span-2 flex items-center justify-between gap-3 border-t border-slate-100 pt-2 lg:col-span-12 lg:justify-end">
                      <p className="min-w-0 break-words text-xs text-slate-500">
                        {product
                          ? `${product.taxType} · ${product.productType || "GOODS"}${product.unit ? ` · ${product.unit}` : ""}`
                          : "Choose a product to calculate GST and line total."}
                      </p>
                      <button
                        type="button"
                        disabled={items.length === 1}
                        onClick={() => removeItem(item.rowKey)}
                        aria-label={`Remove item ${index + 1}`}
                        title="Remove item"
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 size={15} />
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="flex min-w-0 justify-end">
          <div className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:max-w-lg sm:p-5">
            <h2 className="mb-3 flex items-center gap-2 font-bold text-slate-900">
              <Calculator size={19} className="text-blue-600" />
              Order Summary
            </h2>
            <TotalRow label="Subtotal" value={calculations.subtotal} />
            <TotalRow label="Discount" value={calculations.totalDiscount} />
            <TotalRow
              label="Taxable Amount"
              value={calculations.taxableAmount}
            />
            {intraState ? (
              <>
                <TotalRow label="CGST" value={calculations.totalCgst} />
                <TotalRow label="SGST" value={calculations.totalSgst} />
              </>
            ) : hasValidStateCodes ? (
              <TotalRow label="IGST" value={calculations.totalIgst} />
            ) : (
              <p className="my-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                Add valid seller and customer state codes to preview the correct
                GST split.
              </p>
            )}
            <TotalRow label="Round Off" value={calculations.roundOff} />
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <span className="font-bold text-slate-900">Grand Total</span>
              <span className="text-xl font-extrabold tabular-nums text-blue-700 sm:text-2xl">
                ₹{money(calculations.grandTotal)}
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Final tax and amount are recalculated and validated by the server
              when you save the draft.
            </p>
          </div>
        </section>

        <section className="grid min-w-0 gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 sm:p-5">
          <Field label="Notes">
            <textarea
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Additional order notes..."
              maxLength={2000}
              className={`${CONTROL_CLASS} min-h-28 resize-y`}
              style={LIGHT_CONTROL_STYLE}
            />
          </Field>
          <Field label="Terms & Conditions">
            <textarea
              rows={4}
              value={terms}
              onChange={(event) => setTerms(event.target.value)}
              placeholder="Order terms and conditions..."
              maxLength={4000}
              className={`${CONTROL_CLASS} min-h-28 resize-y`}
              style={LIGHT_CONTROL_STYLE}
            />
          </Field>
        </section>

        <div className="sticky bottom-2 z-20 flex flex-col-reverse gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur sm:static sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
          <Link
            href="/admin/distributor/sales"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={
              saving ||
              products.length === 0 ||
              !businessProfileId ||
              !customerId ||
              !hasValidStateCodes
            }
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Saving Draft..." : "Save Draft Sales Order"}
          </button>
        </div>
      </form>
    </div>
  );
}
