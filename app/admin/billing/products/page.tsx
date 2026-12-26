"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Package,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  X,
  Warehouse,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";

type AdjustmentType = "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";

type ProductFilters = {
  brand: string;
  category: string;
  productType: string;
  gstRate: string;
  taxType: string;
  stockStatus: string;
};

type ProductFilterOptions = {
  brands: string[];
  categories: string[];
  gstRates: number[];
};

const DEFAULT_FILTERS: ProductFilters = {
  brand: "",
  category: "",
  productType: "",
  gstRate: "",
  taxType: "",
  stockStatus: "",
};

const PRODUCT_PAGE_SIZE_OPTIONS = [25, 50, 100];

const PRODUCT_SYNC_CHANNEL = "khiramart:billing-products";
const PRODUCT_SYNC_STORAGE_KEY = "khiramart:billing-products:updated";

type BillingProduct = {
  _id: string;
  name: string;
  brand?: string;
  sku?: string;
  barcode?: string;
  hsnSacCode: string;
  category?: string;
  size?: string;
  tags?: string[];
  unit: string;
  productType?: "GOODS" | "SERVICE";
  currentStock?: number;
  gstRate: number;
  mrp?: number;
  purchasePrice: number;
  sellingPrice: number;
  taxType: string;
};

export default function BillingProductsPage() {
  const [products, setProducts] = useState<BillingProduct[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalProducts, setTotalProducts] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [filters, setFilters] = useState<ProductFilters>(DEFAULT_FILTERS);
  const [filterOptions, setFilterOptions] = useState<ProductFilterOptions>({
    brands: [],
    categories: [],
    gstRates: [],
  });
  const searchRequestRef = useRef<AbortController | null>(null);
  const filterOptionsLoadedRef = useRef(false);
  const filterOptionsRefreshAtRef = useRef(0);
  const isFetchingRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Prevent slower background refreshes from overwriting newer search results.
  const fetchSequenceRef = useRef(0);
  const liveSyncRequestRef = useRef<AbortController | null>(null);

  const notifyProductChange = useCallback(() => {
    const message = { type: "PRODUCTS_CHANGED", at: Date.now() };

    try {
      const channel = new BroadcastChannel(PRODUCT_SYNC_CHANNEL);
      channel.postMessage(message);
      channel.close();
    } catch {
      // BroadcastChannel is optional; the storage event is the fallback.
    }

    try {
      window.localStorage.setItem(
        PRODUCT_SYNC_STORAGE_KEY,
        JSON.stringify(message)
      );
    } catch {
      // Storage may be unavailable in private or restricted browser contexts.
    }
  }, []);

  // Stock adjustment states
  const [adjustmentProduct, setAdjustmentProduct] =
    useState<BillingProduct | null>(null);

  const [adjustmentType, setAdjustmentType] =
    useState<AdjustmentType>("ADJUSTMENT_IN");

  const [adjustmentQuantity, setAdjustmentQuantity] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [adjustmentLoading, setAdjustmentLoading] = useState(false);
  const [adjustmentError, setAdjustmentError] = useState("");
  const [adjustmentSuccess, setAdjustmentSuccess] = useState("");

  // Normalize and debounce the search term. This avoids unnecessary API calls
  // while the user is still typing and treats repeated spaces consistently.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim().replace(/\s+/g, " "));
    }, 350);

    return () => window.clearTimeout(timer);
  }, [search]);

  // Fetch only the requested page. The API returns the full matching count,
  // while the database performs pagination for fast initial catalogue loads.
  const fetchProducts = useCallback(
    async (
      query: string,
      requestedPage: number,
      requestedPageSize: number,
      activeFilters: ProductFilters,
      signal?: AbortSignal,
      silent = false
    ) => {
      const requestId = ++fetchSequenceRef.current;

      if (!silent) {
        setLoading(true);
        setError("");
      }
      isFetchingRef.current = true;

      try {
        const params = new URLSearchParams({
          search: query,
          page: String(requestedPage),
          limit: String(requestedPageSize),
        });

        Object.entries(activeFilters).forEach(([key, value]) => {
          if (value) params.set(key, value);
        });

        if (
          !filterOptionsLoadedRef.current ||
          Date.now() - filterOptionsRefreshAtRef.current >= 60_000
        ) {
          params.set("includeFilterOptions", "true");
        }

        const response = await fetch(`/api/admin/billing/products?${params}`, {
          credentials: "include",
          cache: "no-store",
          signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to fetch products.");
        }

        if (!signal?.aborted && requestId === fetchSequenceRef.current) {
          const data = result.data;
          setProducts(Array.isArray(data?.products) ? data.products : []);
          setTotalProducts(Number(data?.total ?? 0));
          setTotalPages(Math.max(1, Number(data?.totalPages ?? 1)));

          if (data?.filters) {
            setFilterOptions({
              brands: Array.isArray(data.filters.brands)
                ? data.filters.brands
                : [],
              categories: Array.isArray(data.filters.categories)
                ? data.filters.categories
                : [],
              gstRates: Array.isArray(data.filters.gstRates)
                ? data.filters.gstRates
                : [],
            });
            filterOptionsLoadedRef.current = true;
            filterOptionsRefreshAtRef.current = Date.now();
          }

          setLastSyncedAt(new Date());
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        if (
          !silent &&
          !signal?.aborted &&
          requestId === fetchSequenceRef.current
        ) {
          setError(
            err instanceof Error ? err.message : "Unable to load products."
          );
        }
      } finally {
        if (requestId === fetchSequenceRef.current) {
          isFetchingRef.current = false;
          if (!silent) setLoading(false);
        }
      }
    },
    []
  );

  // Search/filter/page changes cancel the previous request before requesting
  // the new result set. This prevents stale responses from replacing current data.
  useEffect(() => {
    const controller = new AbortController();
    searchRequestRef.current = controller;
    liveSyncRequestRef.current?.abort();

    void fetchProducts(
      debouncedSearch,
      page,
      pageSize,
      filters,
      controller.signal
    );

    return () => {
      controller.abort();
      if (searchRequestRef.current === controller) {
        searchRequestRef.current = null;
      }
    };
  }, [debouncedSearch, page, pageSize, filters, fetchProducts]);

  // Keep open catalogue tabs synchronized. Background refreshes are skipped
  // while a foreground request is running and while the tab is not visible.
  useEffect(() => {
    const refreshSilently = () => {
      if (document.visibilityState !== "visible" || isFetchingRef.current)
        return;

      liveSyncRequestRef.current?.abort();
      const controller = new AbortController();
      liveSyncRequestRef.current = controller;
      void fetchProducts(
        debouncedSearch,
        page,
        pageSize,
        filters,
        controller.signal,
        true
      );
    };

    let channel: BroadcastChannel | null = null;

    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(PRODUCT_SYNC_CHANNEL);
      channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === "PRODUCTS_CHANGED") {
          filterOptionsLoadedRef.current = false;
          refreshSilently();
        }
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === PRODUCT_SYNC_STORAGE_KEY && event.newValue) {
        filterOptionsLoadedRef.current = false;
        refreshSilently();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") refreshSilently();
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", refreshSilently);
    document.addEventListener("visibilitychange", handleVisibility);

    const intervalId = window.setInterval(refreshSilently, 5_000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", refreshSilently);
      document.removeEventListener("visibilitychange", handleVisibility);
      channel?.close();
      liveSyncRequestRef.current?.abort();
      liveSyncRequestRef.current = null;
    };
  }, [debouncedSearch, page, pageSize, filters, fetchProducts]);

  const updateFilter = (key: keyof ProductFilters, value: string) => {
    setPage(1);
    setFilters((previous) => ({ ...previous, [key]: value }));
  };

  const clearAllFilters = () => {
    setPage(1);
    setFilters(DEFAULT_FILTERS);
    setSearch("");
    setDebouncedSearch("");
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) || Object.values(filters).some(Boolean);

  // Delete product
  const handleDelete = async (product: BillingProduct) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${product.name}"?\n\nThis product will be deactivated and will no longer appear in the active product list.`
    );

    if (!confirmed) return;

    setDeletingId(product._id);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/billing/products/${product._id}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to delete product.");
      }

      setProducts((prev) => prev.filter((item) => item._id !== product._id));
      setTotalProducts((previous) => Math.max(0, previous - 1));
      if (products.length === 1 && page > 1)
        setPage((previous) => previous - 1);
      notifyProductChange();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete product."
      );
    } finally {
      setDeletingId(null);
    }
  };

  // Open stock adjustment modal
  const openAdjustment = (product: BillingProduct) => {
    if ((product.productType ?? "GOODS") !== "GOODS") {
      return;
    }

    setAdjustmentProduct(product);
    setAdjustmentType("ADJUSTMENT_IN");
    setAdjustmentQuantity("");
    setAdjustmentReason("");
    setAdjustmentError("");
    setAdjustmentSuccess("");
    setError("");
  };

  // Close stock adjustment modal
  const closeAdjustment = () => {
    if (adjustmentLoading) return;

    setAdjustmentProduct(null);
    setAdjustmentQuantity("");
    setAdjustmentReason("");
    setAdjustmentError("");
    setAdjustmentSuccess("");
  };

  // Stock adjustment API
  const handleStockAdjustment = async () => {
    if (!adjustmentProduct) return;

    const quantity = Number(adjustmentQuantity);
    const reason = adjustmentReason.trim();

    setAdjustmentError("");
    setAdjustmentSuccess("");

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setAdjustmentError("Please enter a valid quantity greater than zero.");
      return;
    }

    if (Math.abs(quantity - Number(quantity.toFixed(3))) > 0.000001) {
      setAdjustmentError("Quantity can have a maximum of 3 decimal places.");
      return;
    }

    if (!reason) {
      setAdjustmentError("Please enter a reason for stock adjustment.");
      return;
    }

    if (reason.length > 500) {
      setAdjustmentError("Reason cannot exceed 500 characters.");
      return;
    }

    const currentStock = Number(adjustmentProduct.currentStock ?? 0);

    if (adjustmentType === "ADJUSTMENT_OUT" && quantity > currentStock) {
      setAdjustmentError(
        `Insufficient stock. Available stock is ${currentStock}.`
      );
      return;
    }

    setAdjustmentLoading(true);

    try {
      const response = await fetch(
        `/api/admin/billing/products/${adjustmentProduct._id}/stock-adjustment`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            adjustmentType,
            quantity,
            reason,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Stock adjustment failed.");
      }

      const updatedStock = Number(result.data?.currentStock);

      if (!Number.isFinite(updatedStock)) {
        throw new Error(
          "Invalid stock balance returned by server. Please refresh the product list."
        );
      }

      // Update stock in the product list
      setProducts((previous) =>
        previous.map((product) =>
          product._id === adjustmentProduct._id
            ? {
                ...product,
                currentStock: updatedStock,
              }
            : product
        )
      );

      // Update selected product balance
      setAdjustmentProduct((previous) =>
        previous
          ? {
              ...previous,
              currentStock: updatedStock,
            }
          : null
      );

      setAdjustmentSuccess(
        `Stock updated successfully. New balance: ${updatedStock} ${adjustmentProduct.unit || "PCS"}. Reference: ${result.data?.adjustmentNumber || "—"}`
      );
      notifyProductChange();

      setAdjustmentQuantity("");
      setAdjustmentReason("");
    } catch (err) {
      setAdjustmentError(
        err instanceof Error ? err.message : "Unable to adjust product stock."
      );
    } finally {
      setAdjustmentLoading(false);
    }
  };

  const formatPrice = (price: number) => Number(price || 0).toFixed(2);

  const formatStock = (stock: number) =>
    Number(stock || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 3,
    });

  const estimatedStock =
    adjustmentProduct && adjustmentQuantity
      ? Number(adjustmentProduct.currentStock ?? 0) +
        (adjustmentType === "ADJUSTMENT_IN"
          ? Number(adjustmentQuantity)
          : -Number(adjustmentQuantity))
      : null;

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1600px] space-y-5 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6">
      {/* Page Header */}
      <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
            GST Billing / Products
          </p>

          <h1 className="mt-2 text-xl font-bold text-white sm:text-2xl lg:text-3xl">
            Products & HSN
          </h1>

          <p className="mt-1 text-sm leading-5 text-slate-300">
            Manage billing products, HSN codes and GST rates.
          </p>
        </div>

        <Link
          href="/admin/distributor/products/new"
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 sm:w-auto"
        >
          <Plus size={17} />
          Add Product
        </Link>
      </div>

      {/* Summary Cards: total reflects every matching active database record. */}
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[480px]:grid-cols-3 sm:gap-4">
        <div className="min-w-0 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm font-medium text-slate-600">
            Total Matching Products
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
            {totalProducts.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across all catalogue pages
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm font-medium text-slate-600">Available Brands</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
            {filterOptions.brands.length.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            In your active catalogue
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm font-medium text-slate-600">
            Available Categories
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
            {filterOptions.categories.length.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            In your active catalogue
          </p>
        </div>
      </div>

      {/* Product Catalogue */}
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-w-0 flex-col gap-4 border-b border-slate-100 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">
              Billing Product Catalogue
            </h2>

            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-600">
              Search by product name, SKU / ID, brand, size, tags, category,
              barcode, HSN/SAC or price. Use the filters below to narrow the
              catalogue.
            </p>
          </div>

          <div className="w-full min-w-0 lg:max-w-md">
            <div className="relative">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="search"
                value={search}
                onChange={(event) => {
                  // Stop an in-flight search as soon as the user changes input.
                  searchRequestRef.current?.abort();
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Name, SKU, brand, size, tag, price..."
                aria-label="Search products by title, SKU, brand, size, tags, category or selling price"
                autoComplete="off"
                spellCheck={false}
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-11 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear product search"
                  title="Clear search"
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="mt-1.5 flex min-h-4 items-center justify-between gap-2 px-1">
              <p
                className="text-[11px] font-medium text-slate-500"
                aria-live="polite"
              >
                {loading
                  ? "Searching products..."
                  : `Live sync · 5 sec · ${lastSyncedAt ? `Updated ${lastSyncedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : "Connecting..."}`}
              </p>
              <p
                className="text-[11px] font-medium tabular-nums text-slate-500"
                aria-live="polite"
              >
                {totalProducts.toLocaleString("en-IN")} matching
              </p>
            </div>
          </div>
        </div>

        {/* Server-side catalogue filters. Options are loaded from the full
            active catalogue, not just the first page of products. */}
        <div className="border-b border-slate-100 bg-slate-50/70 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <SlidersHorizontal size={16} className="text-blue-600" />
              Advanced Filters
            </div>
            <button
              type="button"
              onClick={clearAllFilters}
              disabled={!hasActiveFilters}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw size={13} />
              Clear filters
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                Brand
              </span>
              <select
                value={filters.brand}
                onChange={(event) => updateFilter("brand", event.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All brands</option>
                {filterOptions.brands.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                Category
              </span>
              <select
                value={filters.category}
                onChange={(event) =>
                  updateFilter("category", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All categories</option>
                {filterOptions.categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                Product Type
              </span>
              <select
                value={filters.productType}
                onChange={(event) =>
                  updateFilter("productType", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">Goods & Services</option>
                <option value="GOODS">Goods</option>
                <option value="SERVICE">Services</option>
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                GST Rate
              </span>
              <select
                value={filters.gstRate}
                onChange={(event) =>
                  updateFilter("gstRate", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All GST rates</option>
                {filterOptions.gstRates.map((rate) => (
                  <option key={rate} value={String(rate)}>
                    {rate}% GST
                  </option>
                ))}
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                Tax Type
              </span>
              <select
                value={filters.taxType}
                onChange={(event) =>
                  updateFilter("taxType", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All tax types</option>
                <option value="INCLUSIVE">Inclusive</option>
                <option value="EXCLUSIVE">Exclusive</option>
              </select>
            </label>

            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                Stock Availability
              </span>
              <select
                value={filters.stockStatus}
                onChange={(event) =>
                  updateFilter("stockStatus", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                <option value="">All stock</option>
                <option value="IN_STOCK">In stock</option>
                <option value="LOW_STOCK">Low stock</option>
                <option value="OUT_OF_STOCK">Out of stock</option>
              </select>
            </label>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800 sm:m-5"
          >
            {error}
          </div>
        )}

        {loading && products.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <RefreshCw size={17} className="animate-spin" />
            Loading products...
          </div>
        ) : !loading && products.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <Boxes size={32} className="mx-auto text-slate-400" />

            <h3 className="mt-3 font-bold text-slate-800">
              No billing products found
            </h3>

            <p className="mt-1 text-sm text-slate-600">
              {debouncedSearch
                ? `No products match “${debouncedSearch}”. Try another keyword, SKU, brand or price.`
                : "Add your first product with its HSN and GST rate."}
            </p>
            {debouncedSearch && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Clear Search
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile and tablet product cards */}
            <div className="grid min-w-0 grid-cols-1 gap-3 p-3 sm:grid-cols-2 sm:p-4 2xl:hidden">
              {products.map((product) => (
                <article
                  key={product._id}
                  className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words text-sm font-bold leading-5 text-slate-900">
                        {product.name}
                      </h3>
                      <p className="mt-1 break-words text-xs leading-5 text-slate-600">
                        {[product.brand, product.category]
                          .filter(Boolean)
                          .join(" · ") || "No brand / category"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700">
                      {product.productType === "SERVICE" ? "SERVICE" : "GOODS"}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-slate-100 pt-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        SKU / Barcode
                      </p>
                      <p className="mt-1 break-all font-medium text-slate-800">
                        {product.sku || "—"}
                      </p>
                      <p className="mt-0.5 break-all text-slate-500">
                        {product.barcode || "No Barcode"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        HSN / SAC
                      </p>
                      <p className="mt-1 break-all font-semibold text-slate-800">
                        {product.hsnSacCode || "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Pack Size / Unit
                      </p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {product.size || "—"} / {product.unit || "PCS"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Current Stock
                      </p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {product.productType === "SERVICE"
                          ? "N/A"
                          : `${formatStock(Number(product.currentStock ?? 0))} ${product.unit || "PCS"}`}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        MRP
                      </p>
                      <p className="mt-1 break-words text-sm font-extrabold tabular-nums text-slate-950">
                        ₹{formatPrice(Number(product.mrp ?? 0))}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        Purchase Price
                      </p>
                      <p className="mt-1 break-words text-sm font-extrabold tabular-nums text-slate-950">
                        ₹{formatPrice(Number(product.purchasePrice ?? 0))}
                      </p>
                    </div>
                    <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                        Selling Price
                      </p>
                      <p className="mt-1 break-words text-sm font-bold tabular-nums text-emerald-800">
                        ₹{formatPrice(Number(product.sellingPrice ?? 0))}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        GST / Tax
                      </p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {product.gstRate}% · {product.taxType}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(product.tags) && product.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                      {product.tags.map((tag) => (
                        <span
                          key={`${product._id}-${tag}`}
                          className="max-w-full break-words rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    {(product.productType ?? "GOODS") === "GOODS" && (
                      <button
                        type="button"
                        title="Adjust Stock"
                        aria-label={`Adjust stock for ${product.name}`}
                        onClick={() => openAdjustment(product)}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-emerald-200 p-2 text-emerald-700 transition hover:bg-emerald-50"
                      >
                        <Warehouse size={16} />
                      </button>
                    )}
                    <Link
                      href={`/admin/distributor/products/${product._id}/edit`}
                      title="Edit Product"
                      aria-label={`Edit ${product.name}`}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-blue-200 p-2 text-blue-700 transition hover:bg-blue-50"
                    >
                      <Pencil size={16} />
                    </Link>
                    <button
                      type="button"
                      title="Delete Product"
                      aria-label={`Delete ${product.name}`}
                      onClick={() => handleDelete(product)}
                      disabled={deletingId === product._id}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-red-200 p-2 text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingId === product._id ? (
                        <RefreshCw size={16} className="animate-spin" />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Wide desktop catalogue table */}
            <div className="hidden overflow-x-auto 2xl:block">
              <table className="w-full min-w-[1300px] text-left text-sm text-slate-700">
                <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                  <tr>
                    <th className="px-5 py-4">Product</th>
                    <th className="px-5 py-4">SKU / Barcode</th>
                    <th className="px-5 py-4">HSN/SAC</th>
                    <th className="px-5 py-4">Pack Size</th>
                    <th className="px-5 py-4">Unit</th>
                    <th className="px-5 py-4">Current Stock</th>
                    <th className="px-5 py-4">MRP</th>
                    <th className="px-5 py-4">Purchase</th>
                    <th className="px-5 py-4">Selling</th>
                    <th className="px-5 py-4">GST</th>
                    <th className="px-5 py-4">Tax Type</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {products.map((product) => (
                    <tr
                      key={product._id}
                      className="text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-800">
                          {product.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {product.brand || "No Brand"} ·{" "}
                          {product.category || "Uncategorized"}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        <p>{product.sku || "—"}</p>

                        <p className="mt-1 text-xs text-slate-400">
                          {product.barcode || "No Barcode"}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-medium text-slate-700">
                        {product.hsnSacCode}
                      </td>

                      <td className="px-5 py-4 font-medium text-slate-700">
                        {product.size || "—"}
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {product.unit || "PCS"}
                      </td>

                      <td className="px-5 py-4">
                        {product.productType === "SERVICE" ? (
                          <span className="text-xs text-slate-400">N/A</span>
                        ) : (
                          <div>
                            <span className="font-bold text-slate-800">
                              {formatStock(Number(product.currentStock ?? 0))}
                            </span>

                            <span className="ml-1 text-xs text-slate-500">
                              {product.unit || "PCS"}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex min-w-20 justify-end rounded-md bg-slate-50 px-2 py-1 font-bold tabular-nums text-slate-950">
                          ₹{formatPrice(Number(product.mrp ?? 0))}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex min-w-20 justify-end rounded-md bg-slate-50 px-2 py-1 font-bold tabular-nums text-slate-950">
                          ₹{formatPrice(Number(product.purchasePrice ?? 0))}
                        </span>
                      </td>

                      <td className="px-5 py-4 font-semibold text-slate-800">
                        ₹{formatPrice(product.sellingPrice)}
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                          {product.gstRate}%
                        </span>
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-600">
                        {product.taxType}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          {(product.productType ?? "GOODS") === "GOODS" && (
                            <button
                              type="button"
                              title="Adjust Stock"
                              onClick={() => openAdjustment(product)}
                              className="rounded-lg border border-emerald-200 p-2 text-emerald-600 hover:bg-emerald-50"
                            >
                              <Warehouse size={16} />
                            </button>
                          )}

                          <Link
                            href={`/admin/distributor/products/${product._id}/edit`}
                            title="Edit Product"
                            className="rounded-lg border border-blue-200 p-2 text-blue-600 hover:bg-blue-50"
                          >
                            <Pencil size={16} />
                          </Link>

                          <button
                            type="button"
                            title="Delete Product"
                            onClick={() => handleDelete(product)}
                            disabled={deletingId === product._id}
                            className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {deletingId === product._id ? (
                              <RefreshCw size={16} className="animate-spin" />
                            ) : (
                              <Trash2 size={16} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination: all matching products remain accessible without loading
            hundreds of records into the browser at once. */}
        <div className="flex flex-col gap-3 border-t border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="font-medium tabular-nums">
              {totalProducts === 0
                ? "Showing 0 products"
                : `Showing ${((page - 1) * pageSize + 1).toLocaleString("en-IN")}–${Math.min(page * pageSize, totalProducts).toLocaleString("en-IN")} of ${totalProducts.toLocaleString("en-IN")}`}
            </span>
            <label className="flex items-center gap-2">
              <span>Per page</span>
              <select
                value={pageSize}
                onChange={(event) => {
                  setPage(1);
                  setPageSize(Number(event.target.value));
                }}
                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500"
                aria-label="Products per page"
              >
                {PRODUCT_PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
            <span className="mr-1 text-xs font-medium text-slate-500">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((previous) => Math.max(1, previous - 1))}
              disabled={loading || page <= 1}
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={15} />
              Previous
            </button>
            <button
              type="button"
              onClick={() =>
                setPage((previous) => Math.min(totalPages, previous + 1))
              }
              disabled={loading || page >= totalPages}
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={15} />
            </button>
            <button
              type="button"
              onClick={() =>
                void fetchProducts(debouncedSearch, page, pageSize, filters)
              }
              disabled={loading}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* Stock Adjustment Modal */}
      {adjustmentProduct && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeAdjustment();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-adjustment-title"
            className="my-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white text-slate-900 shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2
                  id="stock-adjustment-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Stock Adjustment
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {adjustmentProduct.name}
                </p>
              </div>

              <button
                type="button"
                onClick={closeAdjustment}
                disabled={adjustmentLoading}
                aria-label="Close modal"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              {/* Current Stock */}
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                  Current Available Stock
                </p>

                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-blue-900">
                    {formatStock(Number(adjustmentProduct.currentStock ?? 0))}
                  </span>

                  <span className="text-sm font-medium text-blue-700">
                    {adjustmentProduct.unit || "PCS"}
                  </span>
                </div>
              </div>

              {/* Adjustment Type */}
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Adjustment Type
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustmentType("ADJUSTMENT_IN");
                      setAdjustmentError("");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition ${
                      adjustmentType === "ADJUSTMENT_IN"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <ArrowDownToLine size={18} />
                    Stock In (+)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAdjustmentType("ADJUSTMENT_OUT");
                      setAdjustmentError("");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition ${
                      adjustmentType === "ADJUSTMENT_OUT"
                        ? "border-red-500 bg-red-50 text-red-700 ring-1 ring-red-500"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <ArrowUpFromLine size={18} />
                    Stock Out (-)
                  </button>
                </div>
              </div>

              {/* Quantity */}
              <div>
                <label
                  htmlFor="adjustment-quantity"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Adjustment Quantity ({adjustmentProduct.unit || "PCS"})
                </label>

                <input
                  id="adjustment-quantity"
                  type="number"
                  min="0.001"
                  step="0.001"
                  max={
                    adjustmentType === "ADJUSTMENT_OUT"
                      ? Number(adjustmentProduct.currentStock ?? 0)
                      : undefined
                  }
                  required
                  value={adjustmentQuantity}
                  onChange={(event) =>
                    setAdjustmentQuantity(event.target.value)
                  }
                  placeholder="Enter quantity"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {/* Reason */}
              <div>
                <label
                  htmlFor="adjustment-reason"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Adjustment Reason
                </label>

                <textarea
                  id="adjustment-reason"
                  required
                  maxLength={500}
                  rows={3}
                  value={adjustmentReason}
                  onChange={(event) => setAdjustmentReason(event.target.value)}
                  placeholder="Example: Damaged stock, physical stock correction..."
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />

                <p className="mt-1 text-right text-xs text-slate-400">
                  {adjustmentReason.length}/500
                </p>
              </div>

              {/* Estimated Stock */}
              {adjustmentQuantity &&
                Number.isFinite(Number(adjustmentQuantity)) &&
                Number(adjustmentQuantity) > 0 && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                    <p className="text-xs font-semibold uppercase text-blue-700">
                      Estimated New Stock
                    </p>

                    <p className="mt-1 text-xl font-bold text-blue-900">
                      {estimatedStock !== null
                        ? formatStock(estimatedStock)
                        : "—"}{" "}
                      {adjustmentProduct.unit || "PCS"}
                    </p>

                    {adjustmentType === "ADJUSTMENT_OUT" &&
                      estimatedStock !== null &&
                      estimatedStock < 0 && (
                        <p className="mt-1 text-xs text-red-600">
                          Insufficient stock.
                        </p>
                      )}
                  </div>
                )}

              {/* Error */}
              {adjustmentError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700"
                >
                  {adjustmentError}
                </div>
              )}

              {/* Success */}
              {adjustmentSuccess && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-700"
                >
                  {adjustmentSuccess}
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeAdjustment}
                  disabled={adjustmentLoading}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={handleStockAdjustment}
                  disabled={
                    adjustmentLoading ||
                    !adjustmentQuantity ||
                    !adjustmentReason.trim()
                  }
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 ${
                    adjustmentType === "ADJUSTMENT_IN"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-red-600 hover:bg-red-700"
                  }`}
                >
                  {adjustmentLoading ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      Updating Stock...
                    </>
                  ) : (
                    <>
                      <Package size={16} />
                      Confirm Adjustment
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
