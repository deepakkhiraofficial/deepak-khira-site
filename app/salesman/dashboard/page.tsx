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
  LogOut,
  ChevronLeft,
  ChevronRight,
  Store,
  UserRound,
  ShieldCheck,
  RotateCw,
  X,
} from "lucide-react";
import Link from "next/link";
import { Home } from "lucide-react";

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

  async function handleLogout() {
    try {
      await fetch("/api/salesman/logout", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      router.replace("/salesman/login");
    }
  }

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
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-blue-700 border-t-transparent" />
          <p className="mt-4 text-sm font-semibold text-slate-700">
            Verifying your account...
          </p>
          <p className="mt-1 text-xs text-slate-500">Please wait</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      {/* Normal Dashboard Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-950 text-white shadow-sm">
              <Store size={23} />
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-slate-950 sm:text-xl">
                KhiraMart
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Salesman Stock Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden text-right sm:block">
              <p className="max-w-48 truncate text-sm font-bold text-slate-800">
                {user?.name}
              </p>
              <p className="text-xs text-slate-500">Salesman Account</p>
            </div>
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm font-bold text-blue-800 transition hover:bg-blue-100"
            >
              <Home size={16} />
              <span className="hidden sm:inline">Visit Website</span>
            </Link>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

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
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8 print:hidden">
        {/* Business Profile */}
        <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-950 text-white">
                <Building2 size={19} />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Business Profile
                </h2>
                <p className="text-xs text-slate-600">
                  Your assigned business information
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
              <ShieldCheck size={14} />
              Verified Account
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 sm:p-6">
            <div className="min-w-0">
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                Trade Name
              </p>
              <p className="break-words text-lg font-extrabold leading-snug text-slate-950 sm:text-xl">
                {business?.tradeName || "Not available"}
              </p>
            </div>

            <div className="min-w-0 border-t border-slate-200 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                Legal Name
              </p>
              <p className="break-words text-base font-bold leading-snug text-slate-800">
                {business?.legalName || "Not available"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 bg-blue-50/60 p-5 sm:grid-cols-2 sm:p-6">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-900 shadow-sm">
                <UserRound size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-600">
                  Salesman Name
                </p>
                <p className="break-words text-sm font-bold text-slate-950">
                  {user?.name}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-900 shadow-sm">
                <ShieldCheck size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-600">
                  Account Role
                </p>
                <p className="text-sm font-bold text-slate-950">Salesman</p>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 px-5 py-4 sm:px-6">
            <div className="mb-2 flex items-center gap-2">
              <Package size={16} className="text-blue-900" />
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Assigned Brands
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {assignedBrands.length > 0 ? (
                assignedBrands.map((brand) => (
                  <span
                    key={brand}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-950"
                  >
                    {brand}
                  </span>
                ))
              ) : (
                <span className="text-sm text-slate-500">
                  No brand assigned
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Dashboard Heading */}
        <section className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-blue-800">
              Inventory Management
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              Stock Overview
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              View your assigned brands and live product stock.
            </p>
          </div>

          <div className="flex w-full gap-2 sm:w-auto">
            <button
              onClick={loadStock}
              disabled={stockLoading}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
            >
              <RefreshCw
                size={16}
                className={stockLoading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              onClick={handlePrint}
              disabled={printLoading || isPrinting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-950 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
            >
              <Printer size={16} />
              {printLoading ? "Preparing Report..." : "Print All Stock"}
            </button>
          </div>
        </section>

        {/* Last Updated */}
        <div className="mb-4 flex items-center gap-2 text-xs text-slate-600">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {lastUpdated
            ? `Last updated: ${lastUpdated.toLocaleTimeString("en-IN")}`
            : "Stock information"}
        </div>

        {/* Summary Cards */}
        <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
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
        <section className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-blue-200 bg-blue-950 p-5 text-white shadow-sm sm:p-6">
          <div>
            <p className="text-sm font-semibold text-blue-100">
              Total Available Quantity
            </p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {numberFormat(summary.totalQuantity)}
            </p>
            <p className="mt-1 text-xs text-blue-200">
              Across all assigned products
            </p>
          </div>
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white">
            <Boxes size={30} />
          </div>
        </section>

        {/* Search and Filters */}
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-slate-950">Find Products</h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Search and filter your assigned stock
              </p>
            </div>

            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800 hover:text-blue-950"
            >
              <X size={14} />
              Clear Filters
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search product name or SKU..."
                className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm font-medium text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-500 focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">All Categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <select
              value={stockStatus}
              onChange={(e) => {
                setStockStatus(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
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
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-semibold">{error}</p>
            <button
              onClick={loadStock}
              className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-3 py-2 font-bold text-white hover:bg-red-800"
            >
              <RotateCw size={14} />
              Retry
            </button>
          </div>
        )}

        {/* Product Stock */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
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
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-blue-800">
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
                className="mt-4 rounded-xl bg-blue-950 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-900"
              >
                Clear Filters
              </button>
            </div>
          )}

          {/* Product Table and Mobile Cards */}
          {products.length > 0 && (
            <>
              <div className="hidden overflow-x-auto md:block">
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
              <div className="space-y-3 p-3 md:hidden">
                {products.map((product) => (
                  <article
                    key={product.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="break-words text-sm font-extrabold leading-snug text-slate-950">
                          {product.name}
                        </h4>
                        <p className="mt-1 break-all font-mono text-xs text-slate-600">
                          {product.sku || "-"}
                        </p>
                      </div>
                      <StockBadge status={product.stockStatus} />
                    </div>

                    {product.description && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {product.description}
                      </p>
                    )}

                    <div className="mt-4 flex items-end justify-between gap-3 border-t border-slate-100 pt-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-500">
                          Category
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-800">
                          {product.category || "-"}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-xs font-semibold text-slate-500">
                          Available Stock
                        </p>
                        <p className="mt-0.5 text-xl font-extrabold tabular-nums text-blue-950">
                          {numberFormat(product.currentStock)}
                          <span className="ml-1 text-xs font-semibold text-slate-600">
                            {product.unit}
                          </span>
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-4 sm:px-5">
              <p className="text-xs font-semibold text-slate-700">
                Page {pagination.page} of {pagination.totalPages}
                {" · "}
                {pagination.total} products
              </p>

              <div className="flex gap-2">
                <button
                  disabled={!pagination.hasPreviousPage || stockLoading}
                  onClick={() => setPage((current) => current - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>

                <button
                  disabled={!pagination.hasNextPage || stockLoading}
                  onClick={() => setPage((current) => current + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </section>

        <footer className="mt-7 pb-3 text-center text-xs font-medium text-slate-500">
          © {new Date().getFullYear()} KhiraMart · Salesman Stock Portal
        </footer>
      </div>

      {/* Print CSS */}
      <style jsx global>{`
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

          main > header,
          main > div:not(.print-only-report) {
            display: none !important;
          }

          main {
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
    </main>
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
      className={`rounded-2xl border p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5 ${style.card}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold leading-snug text-slate-600 sm:text-sm">
          {title}
        </p>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.icon}`}
        >
          {icon}
        </div>
      </div>

      <p
        className={`mt-3 text-2xl font-extrabold tabular-nums sm:text-3xl ${style.number}`}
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
      className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
