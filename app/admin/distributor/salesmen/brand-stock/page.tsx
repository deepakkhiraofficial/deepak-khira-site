"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Boxes,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Package,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";

type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
};

type BusinessProfileSummary = {
  id: string;
  legalName?: string;
  tradeName?: string;
};

type Salesman = {
  id: string;
  name: string;
  email?: string;
  isActive?: boolean;
  isArchived?: boolean;
  assignedBrands?: string[];
  profile?: {
    mobile?: string;
    employeeId?: string;
  };
};

type BillingProduct = {
  _id: string;
  name: string;
  brand?: string;
  sku?: string;
  barcode?: string;
  category?: string;
  size?: string;
  unit?: string;
  hsnSacCode?: string;
  productType?: "GOODS" | "SERVICE";
  mrp?: number;
  sellingPrice?: number;
  purchasePrice?: number;
  currentStock?: number;
  openingStock?: number;
  minimumStockLevel?: number;
  gstRate?: number;
  isActive?: boolean;
};

type ProductsPayload = {
  products?: BillingProduct[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
};

type StockStatus = "all" | "in-stock" | "low-stock" | "out-of-stock";

const PAGE_SIZE = 100;

function asNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function money(value: unknown): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(asNumber(value));
}

function normalize(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLocaleLowerCase("en-IN");
}

function stockOf(product: BillingProduct): number {
  return asNumber(product.currentStock ?? product.openingStock ?? 0);
}

function getStockStatus(
  product: BillingProduct,
  threshold: number
): Exclude<StockStatus, "all"> {
  const stock = stockOf(product);
  if (stock <= 0) return "out-of-stock";
  if (stock <= threshold) return "low-stock";
  return "in-stock";
}

function statusLabel(status: Exclude<StockStatus, "all">): string {
  if (status === "in-stock") return "In Stock";
  if (status === "low-stock") return "Low Stock";
  return "Out of Stock";
}

function statusClass(status: Exclude<StockStatus, "all">): string {
  if (status === "in-stock")
    return "bg-emerald-50 text-emerald-700 ring-emerald-600/15";
  if (status === "low-stock")
    return "bg-amber-50 text-amber-800 ring-amber-600/15";
  return "bg-rose-50 text-rose-700 ring-rose-600/15";
}

function csvCell(value: unknown): string {
  let text = String(value ?? "");
  // Prevent spreadsheet formula execution for exported text values.
  if (/^[\s]*[=+@\-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

async function readJson<T>(response: Response): Promise<T> {
  const result: unknown = await response.json();
  if (!result || typeof result !== "object") {
    throw new Error("Server returned an invalid response.");
  }
  return result as T;
}

function SummaryCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: typeof Package;
  tone: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 sm:text-sm">
            {label}
          </p>
          <p className="mt-2 break-words text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            {value}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 sm:text-xs">{hint}</p>
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}
        >
          <Icon size={19} />
        </span>
      </div>
    </div>
  );
}

export default function AdminSalesmanBrandStockPage() {
  const [businessProfile, setBusinessProfile] =
    useState<BusinessProfileSummary | null>(null);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [products, setProducts] = useState<BillingProduct[]>([]);

  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selectedSalesmanId, setSelectedSalesmanId] = useState("all");
  const [selectedBrand, setSelectedBrand] = useState("all");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [stockStatus, setStockStatus] = useState<StockStatus>("all");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const activeSalesmen = useMemo(
    () =>
      salesmen.filter(
        (salesman) =>
          salesman.isArchived !== true && salesman.isActive !== false
      ),
    [salesmen]
  );

  const selectedSalesman = useMemo(
    () =>
      activeSalesmen.find((salesman) => salesman.id === selectedSalesmanId) ??
      null,
    [activeSalesmen, selectedSalesmanId]
  );

  const threshold = Math.max(
    1,
    Math.min(1000000, asNumber(lowStockThreshold) || 5)
  );

  const salesmanByBrand = useMemo(() => {
    const result = new Map<string, Salesman[]>();
    for (const salesman of activeSalesmen) {
      for (const brand of salesman.assignedBrands ?? []) {
        const key = normalize(brand);
        if (!key) continue;
        const existing = result.get(key) ?? [];
        existing.push(salesman);
        result.set(key, existing);
      }
    }
    return result;
  }, [activeSalesmen]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const brand = String(product.brand ?? "").trim();
      if (
        selectedBrand !== "all" &&
        normalize(brand) !== normalize(selectedBrand)
      )
        return false;
      if (
        selectedCategory !== "all" &&
        normalize(product.category) !== normalize(selectedCategory)
      )
        return false;

      if (selectedSalesmanId !== "all") {
        const assignedSalesmanIds = (
          salesmanByBrand.get(normalize(brand)) ?? []
        ).map((item) => item.id);
        if (!assignedSalesmanIds.includes(selectedSalesmanId)) return false;
      }

      return (
        stockStatus === "all" ||
        getStockStatus(product, threshold) === stockStatus
      );
    });
  }, [
    products,
    selectedBrand,
    selectedCategory,
    selectedSalesmanId,
    salesmanByBrand,
    stockStatus,
    threshold,
  ]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .map((product) => String(product.category ?? "").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const pageStock = useMemo(() => {
    return filteredProducts.reduce((sum, product) => sum + stockOf(product), 0);
  }, [filteredProducts]);

  const lowStockCount = useMemo(
    () =>
      filteredProducts.filter(
        (product) => getStockStatus(product, threshold) === "low-stock"
      ).length,
    [filteredProducts, threshold]
  );

  const outOfStockCount = useMemo(
    () =>
      filteredProducts.filter(
        (product) => getStockStatus(product, threshold) === "out-of-stock"
      ).length,
    [filteredProducts, threshold]
  );

  const loadMeta = useCallback(async () => {
    const response = await fetch("/api/admin/distributor/salesmen", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    const result = await readJson<{
      success?: boolean;
      message?: string;
      businessProfile?: BusinessProfileSummary;
      salesmen?: Salesman[];
      availableBrands?: string[];
    }>(response);

    if (!response.ok || !result.success) {
      throw new Error(
        result.message || "Unable to load salesman brand assignments."
      );
    }

    setBusinessProfile(result.businessProfile ?? null);
    setSalesmen(Array.isArray(result.salesmen) ? result.salesmen : []);
    setAvailableBrands(
      Array.isArray(result.availableBrands) ? result.availableBrands : []
    );
  }, []);

  const loadProducts = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!businessProfile?.id) {
        setProducts([]);
        setTotal(0);
        setTotalPages(1);
        setLoadingProducts(false);
        return;
      }

      if (!options?.silent) setLoadingProducts(true);
      setError("");

      try {
        const params = new URLSearchParams({
          businessProfileId: businessProfile.id,
          page: String(page),
          limit: String(PAGE_SIZE),
        });
        if (search) params.set("search", search);

        const response = await fetch(
          `/api/admin/billing/products?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );
        const result = await readJson<ApiEnvelope<ProductsPayload>>(response);

        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.message || "Unable to load brand stock.");
        }

        const nextProducts = Array.isArray(result.data.products)
          ? result.data.products
          : [];
        setProducts(nextProducts);
        setTotal(asNumber(result.data.total));
        setTotalPages(Math.max(1, asNumber(result.data.totalPages) || 1));
      } catch (err) {
        setProducts([]);
        setTotal(0);
        setTotalPages(1);
        setError(
          err instanceof Error ? err.message : "Unable to load brand stock."
        );
      } finally {
        setLoadingProducts(false);
        setRefreshing(false);
      }
    },
    [businessProfile?.id, page, search]
  );

  useEffect(() => {
    let mounted = true;
    async function initialize() {
      try {
        setLoadingMeta(true);
        setError("");
        await loadMeta();
      } catch (err) {
        if (mounted)
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load brand assignments."
          );
      } finally {
        if (mounted) setLoadingMeta(false);
      }
    }
    void initialize();
    return () => {
      mounted = false;
    };
  }, [loadMeta]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!loadingMeta) void loadProducts();
  }, [loadProducts, loadingMeta]);

  async function handleRefresh() {
    setRefreshing(true);
    setNotice("");
    try {
      await loadMeta();
      await loadProducts({ silent: true });
      setNotice("Brand stock refreshed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setRefreshing(false);
    }
  }

  function exportCsv() {
    const headers = [
      "Product",
      "Brand",
      "SKU",
      "Category",
      "Size",
      "HSN/SAC",
      "MRP",
      "Selling Price",
      "Current Stock",
      "Unit",
      "Assigned Salesman",
      "Stock Status",
    ];
    const rows = filteredProducts.map((product) => {
      const assigned = salesmanByBrand.get(normalize(product.brand)) ?? [];
      const status = getStockStatus(product, threshold);
      return [
        product.name,
        product.brand || "",
        product.sku || "",
        product.category || "",
        product.size || "",
        product.hsnSacCode || "",
        asNumber(product.mrp).toFixed(2),
        asNumber(product.sellingPrice).toFixed(2),
        stockOf(product),
        product.unit || "PCS",
        assigned.map((item) => item.name).join("; "),
        statusLabel(status),
      ]
        .map(csvCell)
        .join(",");
    });
    const csv = [headers.map(csvCell).join(","), ...rows].join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `brand-stock-page-${page}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function printStock() {
    window.print();
  }

  const showingStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const showingEnd = Math.min(page * PAGE_SIZE, total);

  if (loadingMeta) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center gap-3 text-sm font-medium text-slate-600">
        <RefreshCw size={18} className="animate-spin text-blue-600" />
        Loading brand stock...
      </div>
    );
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1600px] space-y-4 px-3 pb-8 pt-3 sm:space-y-6 sm:px-5 sm:pb-10 sm:pt-5 lg:px-6">
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #brand-stock-print-area,
          #brand-stock-print-area * {
            visibility: visible !important;
          }
          #brand-stock-print-area {
            position: absolute !important;
            inset: 0 !important;
            width: 100% !important;
            padding: 18px !important;
            background: #fff !important;
          }
          .brand-stock-no-print {
            display: none !important;
          }
          .brand-stock-print-table {
            display: table !important;
            width: 100% !important;
            border-collapse: collapse !important;
          }
          .brand-stock-print-table th,
          .brand-stock-print-table td {
            border: 1px solid #cbd5e1 !important;
            padding: 7px !important;
            color: #0f172a !important;
            font-size: 10px !important;
          }
          .brand-stock-print-table th {
            background: #f1f5f9 !important;
          }
        }
      `}</style>

      <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Link
            href="/admin/distributor/salesmen"
            className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
            aria-label="Back to salesmen"
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700 sm:text-xs">
              <Boxes size={14} /> Salesman Management
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              Brand Stock
            </h1>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Assigned-brand inventory, MRP reference and print-ready stock
              list.
            </p>
          </div>
        </div>

        <div className="brand-stock-no-print grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || loadingProducts}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />{" "}
            Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredProducts.length === 0}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            <Download size={15} /> Export CSV
          </button>
          <button
            type="button"
            onClick={printStock}
            disabled={filteredProducts.length === 0}
            className="col-span-2 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50 sm:col-span-1"
          >
            <Printer size={15} /> Print Stock
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="rounded p-1 hover:bg-rose-100"
            aria-label="Dismiss error"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          <CheckCircle2 size={17} /> <span className="flex-1">{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <SummaryCard
          label="Products in View"
          value={String(filteredProducts.length)}
          hint={`of ${total.toLocaleString("en-IN")} active products`}
          icon={Package}
          tone="bg-blue-50 text-blue-700"
        />
        <SummaryCard
          label="Current Stock"
          value={pageStock.toLocaleString("en-IN", {
            maximumFractionDigits: 2,
          })}
          hint="Units in filtered rows"
          icon={Boxes}
          tone="bg-violet-50 text-violet-700"
        />
        <SummaryCard
          label="Low Stock"
          value={String(lowStockCount)}
          hint={`At or below ${threshold} units`}
          icon={AlertCircle}
          tone="bg-amber-50 text-amber-700"
        />
        <SummaryCard
          label="Out of Stock"
          value={String(outOfStockCount)}
          hint="No available units"
          icon={ShieldCheck}
          tone="bg-rose-50 text-rose-700"
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Building2 size={18} className="text-blue-600" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Business & Brand Assignment
            </h2>
            <p className="truncate text-xs text-slate-500">
              {businessProfile?.tradeName ||
                businessProfile?.legalName ||
                "Active business profile"}
            </p>
          </div>
          <span className="ml-auto hidden rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 sm:inline-flex">
            ADMIN VIEW
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Salesman
            </span>
            <select
              value={selectedSalesmanId}
              onChange={(event) => setSelectedSalesmanId(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="all">All salesmen</option>
              {activeSalesmen.map((salesman) => (
                <option key={salesman.id} value={salesman.id}>
                  {salesman.name}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Assigned brand
            </span>
            <select
              value={selectedBrand}
              onChange={(event) => setSelectedBrand(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="all">All brands</option>
              {availableBrands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Category
            </span>
            <select
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Stock status
            </span>
            <select
              value={stockStatus}
              onChange={(event) =>
                setStockStatus(event.target.value as StockStatus)
              }
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              <option value="all">All stock statuses</option>
              <option value="in-stock">In stock</option>
              <option value="low-stock">Low stock</option>
              <option value="out-of-stock">Out of stock</option>
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Low stock threshold
            </span>
            <input
              type="number"
              min="1"
              max="1000000"
              step="1"
              value={lowStockThreshold}
              onChange={(event) => setLowStockThreshold(event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setSelectedSalesmanId("all");
                setSelectedBrand("all");
                setSelectedCategory("all");
                setStockStatus("all");
                setLowStockThreshold("5");
                setSearchInput("");
                setSearch("");
                setPage(1);
              }}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Reset filters
            </button>
          </div>
        </div>
        {selectedSalesman && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-900">
            <UserRound size={15} />
            <span className="font-semibold">{selectedSalesman.name}</span>
            <span className="text-blue-700">Assigned brands:</span>
            {(selectedSalesman.assignedBrands ?? []).length > 0 ? (
              (selectedSalesman.assignedBrands ?? []).map((brand) => (
                <span
                  key={brand}
                  className="rounded-full bg-white px-2 py-1 font-semibold"
                >
                  {brand}
                </span>
              ))
            ) : (
              <span>No brand assigned</span>
            )}
          </div>
        )}
      </section>

      <section
        id="brand-stock-print-area"
        className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="brand-stock-no-print flex min-w-0 flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              Brand-wise Product Stock
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Search by product, SKU or HSN/SAC. Product list is scoped to this
              admin&apos;s active business profile.
            </p>
          </div>
          <div className="relative w-full sm:max-w-sm">
            <Search
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search name, SKU, HSN..."
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            />
          </div>
        </div>

        <div className="hidden px-5 pt-4 print:block">
          <h1 className="text-xl font-bold text-slate-950">
            {businessProfile?.tradeName ||
              businessProfile?.legalName ||
              "Business"}{" "}
            — Brand Stock Report
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Generated: {new Date().toLocaleString("en-IN")}
          </p>
        </div>

        {loadingProducts ? (
          <div className="space-y-3 p-4 sm:p-6">
            {Array.from({ length: 6 }, (_, index) => (
              <div
                key={index}
                className="h-14 animate-pulse rounded-xl bg-slate-100"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Package size={26} />
            </span>
            <h3 className="mt-4 text-base font-bold text-slate-900">
              No brand stock found
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              Try another filter, check salesman brand assignments, or add
              active Billing Products under this Business Profile.
            </p>
            <Link
              href="/admin/billing/products"
              className="brand-stock-no-print mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Open Billing Products <ExternalLink size={14} />
            </Link>
          </div>
        ) : (
          <>
            <div className="grid gap-3 p-3 md:hidden brand-stock-no-print">
              {filteredProducts.map((product) => {
                const assigned =
                  salesmanByBrand.get(normalize(product.brand)) ?? [];
                const status = getStockStatus(product, threshold);
                return (
                  <article
                    key={product._id}
                    className="min-w-0 rounded-xl border border-slate-200 p-3"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-bold text-slate-950">
                          {product.name}
                        </h3>
                        <p className="mt-1 break-all text-[11px] text-slate-500">
                          {product.sku || "No SKU"}{" "}
                          {product.size ? `• ${product.size}` : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ring-1 ring-inset ${statusClass(status)}`}
                      >
                        {statusLabel(status)}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs">
                      <div>
                        <p className="text-slate-500">Brand</p>
                        <p className="mt-0.5 font-semibold text-slate-900">
                          {product.brand || "Unbranded"}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Assigned salesman</p>
                        <p className="mt-0.5 font-semibold text-slate-900">
                          {assigned.length
                            ? assigned.map((item) => item.name).join(", ")
                            : "Unassigned"}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">MRP</p>
                        <p className="mt-0.5 font-bold text-slate-950">
                          {money(product.mrp)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Selling Price</p>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {money(product.sellingPrice)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Current Stock</p>
                        <p className="mt-0.5 text-lg font-extrabold tabular-nums text-slate-950">
                          {stockOf(product).toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}{" "}
                          <span className="text-xs font-semibold text-slate-500">
                            {product.unit || "PCS"}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Category / HSN</p>
                        <p className="mt-0.5 font-medium text-slate-800">
                          {product.category || "—"} /{" "}
                          {product.hsnSacCode || "—"}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/admin/billing/products/${product._id}/edit`}
                      className="brand-stock-no-print mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 hover:bg-blue-100"
                    >
                      Update MRP / Product <ExternalLink size={13} />
                    </Link>
                  </article>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block print:block">
              <table className="brand-stock-print-table w-full min-w-[1050px] text-left text-sm">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Brand / Salesman</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">MRP</th>
                    <th className="px-4 py-3">Selling Price</th>
                    <th className="px-4 py-3 text-right">Current Stock</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="brand-stock-no-print px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((product) => {
                    const assigned =
                      salesmanByBrand.get(normalize(product.brand)) ?? [];
                    const status = getStockStatus(product, threshold);
                    return (
                      <tr
                        key={product._id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="max-w-[260px] px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {product.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {product.size || "—"} ·{" "}
                            {product.category || "Uncategorized"} · HSN{" "}
                            {product.hsnSacCode || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">
                            {product.brand || "Unbranded"}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {assigned.length
                              ? assigned.map((item) => item.name).join(", ")
                              : "Unassigned"}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-600">
                          {product.sku || "—"}
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-slate-900">
                          {money(product.mrp)}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-700">
                          {money(product.sellingPrice)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-950">
                          {stockOf(product).toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}{" "}
                          <span className="text-xs font-medium text-slate-500">
                            {product.unit || "PCS"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ring-inset ${statusClass(status)}`}
                          >
                            {statusLabel(status)}
                          </span>
                        </td>
                        <td className="brand-stock-no-print px-4 py-3">
                          <Link
                            href={`/admin/billing/products/${product._id}/edit`}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                          >
                            Edit MRP <ExternalLink size={12} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="brand-stock-no-print flex flex-col gap-3 border-t border-slate-100 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-slate-500">
            Showing {showingStart.toLocaleString("en-IN")}–
            {showingEnd.toLocaleString("en-IN")} of{" "}
            {total.toLocaleString("en-IN")} products · Page {page} of{" "}
            {totalPages}
          </p>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loadingProducts}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft size={15} /> Previous
            </button>
            <span className="min-w-12 text-center text-xs font-bold text-slate-700">
              {page}/{totalPages}
            </span>
            <button
              type="button"
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              disabled={page >= totalPages || loadingProducts}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </section>

      <div className="brand-stock-no-print flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs leading-5 text-blue-900">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-blue-700" />
        <p>
          Stock shown here is the live central Billing Product balance for each
          assigned brand—not a separate salesman-held stock ledger. MRP changes
          open the existing Billing Product editor, preserving its current
          validation and ownership rules.
        </p>
      </div>
    </main>
  );
}
