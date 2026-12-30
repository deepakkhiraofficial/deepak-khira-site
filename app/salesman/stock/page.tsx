"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Package,
  Boxes,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  RefreshCw,
  Printer,
  ChevronLeft,
  ChevronRight,
  UserRound,
  ShieldCheck,
  RotateCw,
  X,
} from "lucide-react";

type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

interface BusinessProfile {
  id: string;
  legalName: string;
  tradeName: string;
}

interface SalesmanUser {
  id: string;
  name: string;
  email: string;
  role: string;
  businessProfile: BusinessProfile;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  description: string;
  brand?: string;
  category: string;
  unit: string;
  currentStock: number;
  stockStatus: StockStatus;
}

interface StockSummary {
  totalProducts: number;
  inStock: number;
  outOfStock: number;
  lowStock: number;
  totalQuantity: number;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

interface StockResponse {
  success: boolean;
  message?: string;
  businessProfile?: {
    legalName?: string;
    tradeName?: string;
  };
  assignedBrands?: string[];
  summary: StockSummary;
  products: Product[];
  pagination: Pagination;
}

const initialSummary: StockSummary = {
  totalProducts: 0,
  inStock: 0,
  outOfStock: 0,
  lowStock: 0,
  totalQuantity: 0,
};

const numberFormat = (value: number) =>
  Number(value || 0).toLocaleString("en-IN");

export default function SalesmanDashboardPage() {
  const router = useRouter();
  const requestId = useRef(0);

  const [user, setUser] = useState<SalesmanUser | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stockLoading, setStockLoading] = useState(false);
  const [printLoading, setPrintLoading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [error, setError] = useState("");

  const [products, setProducts] = useState<Product[]>([]);
  const [printProducts, setPrintProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState<StockSummary>(initialSummary);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [assignedBrands, setAssignedBrands] = useState<string[]>([]);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stockStatus, setStockStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Verify salesman session
  useEffect(() => {
    let active = true;

    async function verifySession() {
      try {
        const response = await fetch("/api/salesman/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.success || !data.user) {
          router.replace("/salesman/login");
          return;
        }

        if (!active) return;

        setUser(data.user);
        setAuthorized(true);
      } catch {
        if (active) router.replace("/salesman/login");
      } finally {
        if (active) setLoading(false);
      }
    }

    verifySession();

    return () => {
      active = false;
    };
  }, [router]);

  // Debounced search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load live stock for dashboard
  const loadStock = useCallback(async () => {
    if (!authorized) return;

    const currentRequest = ++requestId.current;

    setStockLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        q: search,
        category,
        stockStatus,
      });

      const response = await fetch(`/api/salesman/stock?${params.toString()}`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const data = await response.json();

      if (currentRequest !== requestId.current) return;

      if (response.status === 401 || response.status === 403) {
        router.replace("/salesman/login");
        return;
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load stock.");
      }

      const result = data as StockResponse;

      setProducts(result.products || []);
      setSummary(result.summary || initialSummary);
      setPagination(result.pagination || null);
      setAssignedBrands(result.assignedBrands || []);
      setLastUpdated(new Date());
    } catch (err) {
      if (currentRequest === requestId.current) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    } finally {
      if (currentRequest === requestId.current) {
        setStockLoading(false);
      }
    }
  }, [authorized, page, search, category, stockStatus, router]);

  useEffect(() => {
    if (authorized) loadStock();
  }, [authorized, loadStock]);

  // Print all products, including products on every API page.
  async function handlePrint() {
    if (printLoading || isPrinting) return;

    setPrintLoading(true);
    setError("");

    try {
      const allProducts: Product[] = [];
      let totalPages = 1;

      for (let currentPage = 1; currentPage <= totalPages; currentPage++) {
        if (currentPage > 500) {
          throw new Error("Too many product pages. Please contact Admin.");
        }

        const params = new URLSearchParams({
          page: String(currentPage),
          limit: "20",
          q: "",
          category: "",
          stockStatus: "all",
        });

        const response = await fetch(
          `/api/salesman/stock?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (response.status === 401 || response.status === 403) {
          router.replace("/salesman/login");
          return;
        }

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to fetch complete stock.");
        }

        const result = data as StockResponse;

        allProducts.push(...(result.products || []));

        totalPages = Math.max(1, Number(result.pagination?.totalPages || 1));
      }

      if (allProducts.length === 0) {
        throw new Error("No assigned products available to print.");
      }

      setPrintProducts(allProducts);
      setIsPrinting(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to prepare stock report."
      );
    } finally {
      setPrintLoading(false);
    }
  }

  // Open browser print dialog after the dedicated report is rendered.
  useEffect(() => {
    if (!isPrinting) return;

    const handleAfterPrint = () => {
      setIsPrinting(false);
    };

    window.addEventListener("afterprint", handleAfterPrint);

    const timer = window.setTimeout(() => {
      window.print();
    }, 400);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [isPrinting]);

  const categories = useMemo(() => {
    return Array.from(
      new Set(products.map((product) => product.category).filter(Boolean))
    ).sort();
  }, [products]);

  const printSummary = useMemo(() => {
    return {
      totalProducts: printProducts.length,
      inStock: printProducts.filter(
        (product) => product.stockStatus === "IN_STOCK"
      ).length,
      lowStock: printProducts.filter(
        (product) => product.stockStatus === "LOW_STOCK"
      ).length,
      outOfStock: printProducts.filter(
        (product) => product.stockStatus === "OUT_OF_STOCK"
      ).length,
      totalQuantity: printProducts.reduce(
        (total, product) => total + Number(product.currentStock || 0),
        0
      ),
    };
  }, [printProducts]);

  // Compact scale for fitting the report on one A4 sheet.
  // For a very large inventory the text can become very small.
  const printScale = useMemo(() => {
    const estimatedHeight = 175 + printProducts.length * 18;
    return Math.min(1, Math.max(0.35, 950 / estimatedHeight));
  }, [printProducts.length]);

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setCategory("");
    setStockStatus("all");
    setPage(1);
  }

  const business = user?.businessProfile;

  if (loading || !authorized) {
    return (
      <div
        aria-busy="true"
        className="flex min-h-[60vh] items-center justify-center bg-slate-100 px-4 py-10"
      >
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-blue-700 border-t-transparent" />
          <p className="mt-4 text-sm font-semibold text-slate-700">
            Verifying your account...
          </p>
          <p className="mt-1 text-xs text-slate-500">Please wait</p>
        </div>
      </div>
    );
  }

  return (
    <div className="salesman-stock-page min-h-full w-full min-w-0 overflow-x-clip bg-slate-100 text-slate-900">
      {/* Dedicated Print Report - outside dashboard wrapper */}
      <div
        className="print-only-report"
        style={{ zoom: printScale } as CSSProperties}
      >
        <div className="print-report-title">
          <h1>
            {business?.tradeName ||
              business?.legalName ||
              "BUSINESS STOCK REPORT"}
          </h1>
          <p>COMPLETE INVENTORY STOCK REPORT</p>
        </div>

        <div className="print-report-info">
          <div>
            <strong>Legal Name:</strong> {business?.legalName || "-"}
          </div>
          <div>
            <strong>Trade Name:</strong> {business?.tradeName || "-"}
          </div>
          <div>
            <strong>Salesman:</strong> {user?.name || "-"}
          </div>
          <div>
            <strong>Report Date:</strong>{" "}
            {new Date().toLocaleDateString("en-IN")}
          </div>
          <div className="print-full-width">
            <strong>Assigned Brands:</strong> {assignedBrands.join(", ") || "-"}
          </div>
        </div>

        <div className="print-report-summary">
          <div>
            <span>Total Products</span>
            <strong>{printSummary.totalProducts}</strong>
          </div>
          <div>
            <span>In Stock</span>
            <strong>{printSummary.inStock}</strong>
          </div>
          <div>
            <span>Low Stock</span>
            <strong>{printSummary.lowStock}</strong>
          </div>
          <div>
            <span>Out of Stock</span>
            <strong>{printSummary.outOfStock}</strong>
          </div>
        </div>

        <table className="print-stock-table">
          <thead>
            <tr>
              <th className="col-number">No.</th>
              <th className="col-product">Product Name</th>
              <th className="col-sku">SKU</th>
              <th className="col-category">Category</th>
              <th className="col-quantity">Stock</th>
              <th className="col-status">Status</th>
            </tr>
          </thead>

          <tbody>
            {printProducts.map((product, index) => (
              <tr key={product.id}>
                <td>{index + 1}</td>
                <td className="print-product-name">{product.name}</td>
                <td className="print-sku">{product.sku || "-"}</td>
                <td>{product.category || "-"}</td>
                <td className="print-stock-qty">
                  {numberFormat(product.currentStock)} {product.unit}
                </td>
                <td>
                  {product.stockStatus === "IN_STOCK"
                    ? "In Stock"
                    : product.stockStatus === "LOW_STOCK"
                      ? "Low"
                      : "Out"}
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot>
            <tr>
              <td colSpan={4}>TOTAL AVAILABLE QUANTITY</td>
              <td colSpan={2}>{numberFormat(printSummary.totalQuantity)}</td>
            </tr>
          </tfoot>
        </table>

        <div className="print-report-footer">
          <span>KhiraMart | Inventory Management</span>
          <span>Authorized Stock Report</span>
        </div>
      </div>

      {/* Normal Dashboard */}
      <div className="mx-auto w-full min-w-0 max-w-7xl px-3 pb-6 pt-3 sm:px-6 sm:pb-8 sm:pt-6 lg:px-8 print:hidden">
        {/* Compact Business Profile */}
        <section className="mb-4 w-full min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:mb-6 sm:rounded-2xl">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2.5 sm:px-5 sm:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-950 text-white sm:h-9 sm:w-9">
                <Building2 size={17} />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold text-slate-900">
                  Business Profile
                </h2>
                <p className="truncate text-[11px] text-slate-500 sm:text-xs">
                  Assigned business details
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 sm:px-2.5 sm:text-xs">
              <ShieldCheck size={12} />
              Verified
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-2.5 px-3 py-3 min-[380px]:grid-cols-2 sm:gap-4 sm:px-5 sm:py-4">
            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                Trade Name
              </p>
              <p className="break-words text-sm font-extrabold leading-snug text-slate-950 [overflow-wrap:anywhere] sm:text-base">
                {business?.tradeName || "Not available"}
              </p>
            </div>
            <div className="min-w-0 border-t border-slate-100 pt-2.5 min-[380px]:border-l min-[380px]:border-t-0 min-[380px]:pl-3 min-[380px]:pt-0 sm:pl-4">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                Legal Name
              </p>
              <p className="break-words text-sm font-semibold leading-snug text-slate-800 [overflow-wrap:anywhere] sm:text-base">
                {business?.legalName || "Not available"}
              </p>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-2 gap-2 border-t border-slate-100 bg-blue-50/50 px-3 py-2.5 sm:gap-4 sm:px-5 sm:py-3">
            <div className="flex min-w-0 items-start gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-blue-900 shadow-sm sm:h-8 sm:w-8">
                <UserRound size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-500 sm:text-xs">
                  Salesman
                </p>
                <p className="break-words text-xs font-bold leading-snug text-slate-950 [overflow-wrap:anywhere] sm:text-sm">
                  {user?.name || "-"}
                </p>
              </div>
            </div>
            <div className="flex min-w-0 items-start gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-blue-900 shadow-sm sm:h-8 sm:w-8">
                <ShieldCheck size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-slate-500 sm:text-xs">
                  Account Role
                </p>
                <p className="text-xs font-bold text-slate-950 sm:text-sm">
                  Salesman
                </p>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-2.5 sm:px-5 sm:py-3">
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 sm:text-xs">
              <Package size={14} className="text-blue-900" />
              Assigned Brands
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {assignedBrands.length > 0 ? (
                assignedBrands.map((brand) => (
                  <span
                    key={brand}
                    className="max-w-full break-words rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold leading-tight text-blue-950 [overflow-wrap:anywhere] sm:text-xs"
                  >
                    {brand}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">
                  No brand assigned
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Dashboard Heading */}
        <section className="mb-5 flex min-w-0 flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-blue-800">
              Inventory Management
            </p>

            <h2 className="break-words text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              Stock Overview
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              View your assigned brands and live product stock.
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex sm:w-auto">
            <button
              type="button"
              aria-label="Refresh stock"
              onClick={loadStock}
              disabled={stockLoading}
              className="inline-flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:flex-none"
            >
              <RefreshCw
                size={16}
                className={stockLoading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              type="button"
              aria-label="Print all assigned stock"
              onClick={handlePrint}
              disabled={printLoading || isPrinting}
              className="inline-flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-xl bg-blue-950 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:flex-none"
            >
              <Printer size={16} />
              {printLoading ? "Preparing Report..." : "Print All Stock"}
            </button>
          </div>
        </section>

        {/* Last Updated */}
        <div
          aria-live="polite"
          className="mb-4 flex min-w-0 flex-wrap items-center gap-2 text-xs text-slate-600"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {lastUpdated
            ? `Last updated: ${lastUpdated.toLocaleTimeString("en-IN")}`
            : "Stock information"}
        </div>

        {/* Summary Cards */}
        <section className="mb-5 grid grid-cols-2 gap-2.5 min-[420px]:gap-3 sm:gap-4 lg:grid-cols-4">
          <SummaryCard
            title="Total Products"
            value={summary.totalProducts}
            color="blue"
            icon={<Package size={20} />}
          />
          <SummaryCard
            title="In Stock"
            value={summary.inStock}
            color="green"
            icon={<CheckCircle2 size={20} />}
          />
          <SummaryCard
            title="Low Stock"
            value={summary.lowStock}
            color="amber"
            icon={<AlertTriangle size={20} />}
          />
          <SummaryCard
            title="Out of Stock"
            value={summary.outOfStock}
            color="red"
            icon={<XCircle size={20} />}
          />
        </section>

        {/* Total Quantity */}
        <section className="mb-5 flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-950 p-4 text-white shadow-sm sm:mb-6 sm:gap-4 sm:p-6">
          <div>
            <p className="text-sm font-semibold text-blue-100">
              Total Available Quantity
            </p>
            <p className="mt-1 break-words text-2xl font-extrabold tracking-tight tabular-nums sm:text-4xl">
              {numberFormat(summary.totalQuantity)}
            </p>
            <p className="mt-1 text-xs text-blue-200">
              Across all assigned products
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white sm:h-14 sm:w-14 sm:rounded-2xl">
            <Boxes size={30} />
          </div>
        </section>

        {/* Search and Filters */}
        <section className="mb-5 min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-slate-950">Find Products</h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Search and filter your assigned stock
              </p>
            </div>

            <button
              onClick={clearFilters}
              className="inline-flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold text-blue-800 hover:bg-blue-50 hover:text-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              <X size={14} />
              Clear Filters
            </button>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                aria-label="Search products by name or SKU"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search product name or SKU..."
                className="min-h-12 w-full min-w-0 touch-manipulation rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-base font-medium text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-500 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="min-h-12 w-full min-w-0 touch-manipulation rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by stock status"
              value={stockStatus}
              onChange={(e) => {
                setStockStatus(e.target.value);
                setPage(1);
              }}
              className="min-h-12 w-full min-w-0 touch-manipulation rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-medium text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            >
              <option value="all">All Stock Status</option>
              <option value="in-stock">In Stock</option>
              <option value="low-stock">Low Stock</option>
              <option value="out-of-stock">Out of Stock</option>
            </select>
          </div>
        </section>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            <p className="font-semibold">{error}</p>
            <button
              type="button"
              aria-label="Refresh stock"
              onClick={loadStock}
              className="inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 font-bold text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
            >
              <RotateCw size={14} />
              Retry
            </button>
          </div>
        )}

        {/* Product Stock */}
        <section className="w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
            <div>
              <h3 className="font-extrabold text-slate-950">
                Live Product Stock
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                {pagination
                  ? `${pagination.total} products found`
                  : "Your assigned inventory"}
              </p>
            </div>

            {stockLoading && (
              <span
                role="status"
                className="inline-flex items-center gap-2 text-xs font-semibold text-blue-800"
              >
                <RefreshCw size={14} className="animate-spin" />
                Updating stock...
              </span>
            )}
          </div>

          {/* Loading */}
          {stockLoading && products.length === 0 && (
            <div className="space-y-3 p-5">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-16 animate-pulse rounded-xl bg-slate-100"
                />
              ))}
            </div>
          )}

          {/* Empty State */}
          {!stockLoading && products.length === 0 && (
            <div className="px-5 py-14 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Package size={27} />
              </div>
              <h4 className="mt-4 font-extrabold text-slate-900">
                No products found
              </h4>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
                No products match your current search or filters. Try changing
                your search criteria.
              </p>
              <button
                onClick={clearFilters}
                className="mt-4 inline-flex min-h-11 touch-manipulation items-center justify-center rounded-xl bg-blue-950 px-4 py-3 text-sm font-bold text-white hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                Clear Filters
              </button>
            </div>
          )}

          {/* Product Table and Mobile Cards */}
          {products.length > 0 && (
            <>
              <div className="hidden w-full min-w-0 overflow-x-auto overscroll-x-contain md:block">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-5 py-4">Product Details</th>
                      <th className="px-4 py-4">SKU</th>
                      <th className="px-4 py-4">Category</th>
                      <th className="px-4 py-4 text-right">Available Stock</th>
                      <th className="px-5 py-4">Status</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {products.map((product) => (
                      <tr
                        key={product.id}
                        className="transition hover:bg-blue-50/50"
                      >
                        <td className="max-w-sm px-5 py-4">
                          <p className="font-bold leading-snug text-slate-950">
                            {product.name}
                          </p>
                          {product.description && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                              {product.description}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4 font-mono text-xs font-semibold text-slate-700">
                          {product.sku || "-"}
                        </td>

                        <td className="px-4 py-4 text-slate-700">
                          {product.category || "-"}
                        </td>

                        <td className="px-4 py-4 text-right">
                          <span className="text-base font-extrabold tabular-nums text-slate-950">
                            {numberFormat(product.currentStock)}
                          </span>
                          <span className="ml-1 text-xs text-slate-600">
                            {product.unit}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <StockBadge status={product.stockStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Product Cards */}
              <div className="grid w-full min-w-0 grid-cols-1 gap-2.5 p-2.5 sm:gap-3 sm:p-3 md:hidden">
                {products.map((product) => (
                  <article
                    key={product.id}
                    className="w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
                  >
                    <div className="flex min-w-0 flex-col items-start gap-2 min-[390px]:flex-row min-[390px]:items-start min-[390px]:justify-between">
                      <div className="w-full min-w-0 flex-1">
                        <h4 className="w-full min-w-0 break-words text-[13px] font-extrabold leading-snug text-slate-950 [overflow-wrap:anywhere] sm:text-sm">
                          {product.name}
                        </h4>
                        <p className="mt-1 w-full min-w-0 break-all font-mono text-[10px] leading-relaxed text-slate-600 [overflow-wrap:anywhere] sm:text-xs">
                          {product.sku || "-"}
                        </p>
                      </div>
                      <div className="max-w-full shrink-0 min-[390px]:pt-0.5">
                        <StockBadge status={product.stockStatus} />
                      </div>
                    </div>

                    {product.description && (
                      <p className="mt-2 line-clamp-2 break-words text-[11px] leading-relaxed text-slate-600 [overflow-wrap:anywhere] sm:text-xs">
                        {product.description}
                      </p>
                    )}

                    <div className="mt-3 grid min-w-0 grid-cols-2 items-end gap-2 border-t border-slate-100 pt-2.5">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-slate-500 sm:text-xs">
                          Category
                        </p>
                        <p className="mt-0.5 break-words text-xs font-bold leading-snug text-slate-800 [overflow-wrap:anywhere] sm:text-sm">
                          {product.category || "-"}
                        </p>
                      </div>

                      <div className="min-w-0 text-right">
                        <p className="text-[10px] font-semibold text-slate-500 sm:text-xs">
                          Available Stock
                        </p>
                        <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline justify-end gap-x-1">
                          <span className="max-w-full break-words text-lg font-extrabold leading-tight tabular-nums text-blue-950 sm:text-xl">
                            {numberFormat(product.currentStock)}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-600 sm:text-xs">
                            {product.unit}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex min-w-0 flex-col items-stretch justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-4 sm:flex-row sm:items-center sm:px-5">
              <p className="text-xs font-semibold text-slate-700">
                Page {pagination.page} of {pagination.totalPages}
                {" · "}
                {pagination.total} products
              </p>

              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button
                  type="button"
                  aria-label="Go to previous page"
                  disabled={!pagination.hasPreviousPage || stockLoading}
                  onClick={() => setPage((current) => current - 1)}
                  className="inline-flex min-h-11 min-w-0 touch-manipulation items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <button
                  type="button"
                  aria-label="Go to next page"
                  disabled={!pagination.hasNextPage || stockLoading}
                  onClick={() => setPage((current) => current + 1)}
                  className="inline-flex min-h-11 min-w-0 touch-manipulation items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </section>

        <footer className="mt-6 pb-2 text-center text-xs font-medium text-slate-500 sm:mt-7">
          © {new Date().getFullYear()} KhiraMart · Salesman Stock Portal
        </footer>
      </div>

      {/* Print CSS */}
      <style jsx global>{`
        .salesman-stock-page {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          overflow-x: clip;
        }

        .salesman-stock-page *,
        .salesman-stock-page *::before,
        .salesman-stock-page *::after {
          box-sizing: border-box;
        }

        .salesman-stock-page img,
        .salesman-stock-page svg {
          max-width: 100%;
        }

        @media screen and (max-width: 389px) {
          .salesman-stock-page {
            font-size: 14px;
          }

          .salesman-stock-page .print-hidden,
          .salesman-stock-page [data-mobile-safe] {
            min-width: 0;
            max-width: 100%;
          }
        }

        .salesman-stock-page button,
        .salesman-stock-page input,
        .salesman-stock-page select {
          -webkit-tap-highlight-color: transparent;
        }

        .salesman-stock-page input,
        .salesman-stock-page select {
          max-width: 100%;
        }

        @media screen and (max-width: 639px) {
          .salesman-stock-page :focus-visible {
            outline: 2px solid #1d4ed8;
            outline-offset: 2px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .salesman-stock-page *,
          .salesman-stock-page *::before,
          .salesman-stock-page *::after {
            scroll-behavior: auto !important;
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }

        .print-only-report {
          display: none;
        }

        @media print {
          @page {
            size: A4 portrait;
            margin: 4mm;
          }

          html,
          body {
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            color: #111111 !important;
            font-family: Arial, Helvetica, sans-serif !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body > * {
            margin: 0 !important;
            padding: 0 !important;
          }

          body * {
            visibility: hidden !important;
          }

          .salesman-stock-page > .print-only-report + div {
            display: none !important;
          }

          .salesman-stock-page {
            display: block !important;
            width: 100% !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }

          .print-only-report,
          .print-only-report * {
            visibility: visible !important;
          }

          .print-only-report {
            display: block !important;
            position: static !important;
            width: 100% !important;
            height: auto !important;
            max-height: none !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: #ffffff !important;
            color: #111111 !important;
            font-family: Arial, Helvetica, sans-serif !important;
            transform: none !important;
            transform-origin: top left !important;
          }

          .print-report-title {
            text-align: center !important;
            padding-bottom: 4px !important;
            border-bottom: 1px solid #111111 !important;
          }

          .print-report-title h1 {
            margin: 0 !important;
            font-size: 12px !important;
            font-weight: 800 !important;
            line-height: 1.2 !important;
          }

          .print-report-title p {
            margin: 2px 0 0 !important;
            font-size: 6px !important;
            font-weight: 700 !important;
            letter-spacing: 0.7px !important;
          }

          .print-report-info {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            gap: 2px 8px !important;
            padding: 5px 1px !important;
            font-size: 6.5px !important;
            line-height: 1.2 !important;
          }

          .print-full-width {
            grid-column: 1 / -1 !important;
          }

          .print-report-summary {
            display: grid !important;
            grid-template-columns: repeat(4, 1fr) !important;
            margin: 0 0 4px !important;
            padding: 3px 0 !important;
            border-top: 1px solid #777 !important;
            border-bottom: 1px solid #777 !important;
            text-align: center !important;
          }

          .print-report-summary span {
            display: block !important;
            font-size: 6px !important;
            line-height: 1.2 !important;
          }

          .print-report-summary strong {
            display: block !important;
            margin-top: 1px !important;
            font-size: 8px !important;
            line-height: 1.2 !important;
          }

          .print-stock-table {
            display: table !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border-collapse: collapse !important;
            table-layout: fixed !important;
            font-size: 6px !important;
            line-height: 1.05 !important;
          }

          .print-stock-table thead {
            display: table-header-group !important;
          }

          .print-stock-table tbody {
            display: table-row-group !important;
          }

          .print-stock-table tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          .print-stock-table th,
          .print-stock-table td {
            border: 0.5px solid #777 !important;
            padding: 2px 3px !important;
            color: #111111 !important;
            vertical-align: middle !important;
            overflow-wrap: anywhere !important;
            font-size: 6px !important;
            line-height: 1.05 !important;
          }

          .print-stock-table th {
            background: #e8edf4 !important;
            font-weight: 800 !important;
            text-align: left !important;
          }

          .print-stock-table .col-number {
            width: 5% !important;
          }

          .print-stock-table .col-product {
            width: 34% !important;
          }

          .print-stock-table .col-sku {
            width: 25% !important;
          }

          .print-stock-table .col-category {
            width: 15% !important;
          }

          .print-stock-table .col-quantity {
            width: 12% !important;
          }

          .print-stock-table .col-status {
            width: 9% !important;
          }

          .print-stock-table .print-product-name {
            font-weight: 700 !important;
          }

          .print-stock-table .print-sku {
            font-family: monospace !important;
            font-size: 5.5px !important;
          }

          .print-stock-table .print-stock-qty {
            text-align: right !important;
            font-weight: 800 !important;
            white-space: nowrap !important;
          }

          .print-stock-table tfoot {
            display: table-row-group !important;
            font-weight: 800 !important;
          }

          .print-stock-table tfoot td {
            background: #e8edf4 !important;
            padding: 3px !important;
          }

          .print-report-footer {
            display: flex !important;
            justify-content: space-between !important;
            margin-top: 4px !important;
            padding-top: 3px !important;
            border-top: 1px solid #999 !important;
            font-size: 5.5px !important;
          }

          button,
          input,
          select,
          header,
          footer {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  color,
  icon,
}: {
  title: string;
  value: number;
  color: "blue" | "green" | "amber" | "red";
  icon: React.ReactNode;
}) {
  const styles = {
    blue: {
      card: "border-blue-200 bg-white",
      icon: "bg-blue-100 text-blue-900",
      number: "text-blue-950",
    },
    green: {
      card: "border-emerald-200 bg-white",
      icon: "bg-emerald-100 text-emerald-800",
      number: "text-emerald-800",
    },
    amber: {
      card: "border-amber-200 bg-white",
      icon: "bg-amber-100 text-amber-800",
      number: "text-amber-800",
    },
    red: {
      card: "border-red-200 bg-white",
      icon: "bg-red-100 text-red-800",
      number: "text-red-800",
    },
  };

  const style = styles[color];

  return (
    <div
      className={`min-w-0 rounded-xl border p-3 shadow-sm transition motion-reduce:transition-none sm:rounded-2xl sm:p-5 sm:hover:-translate-y-0.5 sm:hover:shadow-md ${style.card}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-[11px] font-bold leading-snug text-slate-600 min-[420px]:text-xs sm:text-sm">
          {title}
        </p>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.icon} min-[420px]:h-9 min-[420px]:w-9`}
        >
          {icon}
        </div>
      </div>

      <p
        className={`mt-2 break-words text-xl font-extrabold tabular-nums min-[420px]:text-2xl sm:mt-3 sm:text-3xl ${style.number}`}
      >
        {numberFormat(value)}
      </p>
    </div>
  );
}

function StockBadge({ status }: { status: StockStatus }) {
  const styles = {
    IN_STOCK: "border-emerald-200 bg-emerald-50 text-emerald-800",
    LOW_STOCK: "border-amber-200 bg-amber-50 text-amber-800",
    OUT_OF_STOCK: "border-red-200 bg-red-50 text-red-800",
  };

  const labels = {
    IN_STOCK: "In Stock",
    LOW_STOCK: "Low Stock",
    OUT_OF_STOCK: "Out of Stock",
  };

  return (
    <span
      className={`inline-flex max-w-full items-center justify-center rounded-full border px-2 py-1 text-center text-[10px] font-extrabold leading-tight whitespace-normal min-[390px]:whitespace-nowrap sm:px-2.5 sm:text-[11px] ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
