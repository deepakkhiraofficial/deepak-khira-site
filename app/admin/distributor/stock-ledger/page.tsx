"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  Package,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  registrationType: string;
  isDefault?: boolean;
  isActive?: boolean;
};

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  brand?: string;
  unit?: string;
  currentStock?: number;
  productType?: string;
};

type LedgerRecord = {
  _id: string;
  product: {
    _id: string;
    name: string;
    sku?: string;
    brand?: string;
    unit?: string;
  };
  movementType: string;
  referenceModel?: string;
  referenceId?: string | null;
  referenceNumber?: string;
  quantityIn: number;
  quantityOut: number;
  balanceAfter: number;
  unit: string;
  movementDate: string;
  notes?: string;
  createdAt?: string;
};

type Pagination = {
  page: number;
  limit: number;
  totalRecords: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type LedgerData = {
  businessProfile: {
    id: string;
    legalName: string;
    tradeName?: string;
    registrationType: string;
  };
  filters: {
    productId: string | null;
    movementType: string | null;
    from: string | null;
    to: string | null;
    search: string | null;
  };
  pagination: Pagination;
  summary: {
    recordsOnPage: number;
  };
  records: LedgerRecord[];
};

const MOVEMENT_TYPES = [
  "OPENING",
  "PURCHASE",
  "SALE",
  "PURCHASE_RETURN",
  "SALE_RETURN",
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
];

const movementLabels: Record<string, string> = {
  OPENING: "Opening Stock",
  PURCHASE: "Purchase",
  SALE: "Sale",
  PURCHASE_RETURN: "Purchase Return",
  SALE_RETURN: "Sale Return",
  ADJUSTMENT_IN: "Adjustment In",
  ADJUSTMENT_OUT: "Adjustment Out",
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 3,
  }).format(Number(value || 0));
}

function formatDate(value: string) {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function movementStyle(type: string) {
  if (["PURCHASE", "OPENING", "SALE_RETURN", "ADJUSTMENT_IN"].includes(type)) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }

  return "bg-rose-50 text-rose-700 border-rose-200";
}

function getReferenceHref(
  record: LedgerRecord,
  profileId: string
): string | null {
  if (!record.referenceId) return null;

  switch (record.referenceModel) {
    case "BillingPurchase":
      return `/admin/distributor/purchases/${record.referenceId}`;

    case "BillingInvoice":
      return `/admin/distributor/invoices/${record.referenceId}`;

    case "BillingPurchaseReturn":
      return `/admin/distributor/purchase-returns/${record.referenceId}`;

    case "BillingCreditNote":
      return `/admin/distributor/sales-returns/${record.referenceId}`;

    case "MANUAL":
      if (
        record.movementType === "ADJUSTMENT_IN" ||
        record.movementType === "ADJUSTMENT_OUT"
      ) {
        return `/admin/distributor/stock-adjustments/${record.referenceId}?businessProfileId=${encodeURIComponent(profileId)}`;
      }

      return null;

    default:
      return null;
  }
}

export default function DistributorStockLedgerPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");

  const [products, setProducts] = useState<Product[]>([]);
  const [records, setRecords] = useState<LedgerRecord[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [movementType, setMovementType] = useState("");
  const [productId, setProductId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [page, setPage] = useState(1);

  const [profilesLoading, setProfilesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [productsLoading, setProductsLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const selectedProfile = profiles.find(
    (profile) => profile._id === selectedProfileId
  );

  // Load active business profiles.
  const loadProfiles = useCallback(async () => {
    try {
      setProfilesLoading(true);
      setError("");

      const response = await fetch("/api/admin/billing/business-profile", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const result: ApiResponse<BusinessProfile[]> = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load business profiles.");
      }

      const activeProfiles = (result.data || []).filter(
        (profile) => profile.isActive !== false
      );

      setProfiles(activeProfiles);

      setSelectedProfileId((current) => {
        if (
          current &&
          activeProfiles.some((profile) => profile._id === current)
        ) {
          return current;
        }

        const defaultProfile = activeProfiles.find(
          (profile) => profile.isDefault
        );

        return defaultProfile?._id || activeProfiles[0]?._id || "";
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load business profiles."
      );
    } finally {
      setProfilesLoading(false);
    }
  }, []);

  // Load products belonging to the selected business profile.
  const loadProducts = useCallback(async (profileId: string) => {
    if (!profileId) {
      setProducts([]);
      return;
    }

    try {
      setProductsLoading(true);

      const params = new URLSearchParams({
        businessProfileId: profileId,
        page: "1",
        limit: "100",
      });

      const response = await fetch(
        `/api/admin/billing/products?${params.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load products.");
      }

      const list: Product[] = result.data?.products || [];

      setProducts(list.filter((product) => product.productType !== "SERVICE"));
    } catch (err) {
      setProducts([]);
      setError(err instanceof Error ? err.message : "Unable to load products.");
    } finally {
      setProductsLoading(false);
    }
  }, []);

  // Load stock ledger records.
  const loadLedger = useCallback(
    async (profileId: string) => {
      if (!profileId) {
        setRecords([]);
        setPagination(null);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          businessProfileId: profileId,
          page: String(page),
          limit: "20",
        });

        if (productId) params.set("productId", productId);
        if (movementType) params.set("movementType", movementType);
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        if (search.trim()) params.set("search", search.trim());

        const response = await fetch(
          `/api/admin/distributor/stock-ledger?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const result: ApiResponse<LedgerData> = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load stock ledger.");
        }

        setRecords(result.data?.records || []);
        setPagination(result.data?.pagination || null);
        setLastUpdated(new Date().toISOString());
      } catch (err) {
        setRecords([]);
        setPagination(null);
        setError(
          err instanceof Error ? err.message : "Unable to load stock ledger."
        );
      } finally {
        setLoading(false);
      }
    },
    [page, productId, movementType, from, to, search]
  );

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    if (!selectedProfileId) {
      setRecords([]);
      setProducts([]);
      setPagination(null);
      return;
    }

    setPage(1);
    setProductId("");
    void loadProducts(selectedProfileId);
  }, [selectedProfileId, loadProducts]);

  useEffect(() => {
    if (selectedProfileId) {
      void loadLedger(selectedProfileId);
    }
  }, [selectedProfileId, loadLedger]);

  const totalIn = useMemo(
    () =>
      records.reduce((sum, record) => sum + Number(record.quantityIn || 0), 0),
    [records]
  );

  const totalOut = useMemo(
    () =>
      records.reduce((sum, record) => sum + Number(record.quantityOut || 0), 0),
    [records]
  );

  function applySearch() {
    setPage(1);
    setSearch(searchInput.trim());
  }

  function resetFilters() {
    setMovementType("");
    setProductId("");
    setFrom("");
    setTo("");
    setSearch("");
    setSearchInput("");
    setPage(1);
  }

  const hasFilters = Boolean(movementType || productId || from || to || search);

  return (
    <main className="min-h-screen min-w-0 w-full bg-slate-50 p-3 sm:p-6 lg:p-8">
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-5 sm:space-y-6">
        {/* Header */}
        <header className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-blue-600">
              <Package size={17} />
              Distributor Management
            </div>

            <h1 className="mt-2 break-words text-xl font-bold tracking-tight text-slate-900 min-[375px]:text-2xl sm:text-3xl">
              Stock Ledger
            </h1>

            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 sm:text-sm">
              Complete product-wise stock movement history.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (selectedProfileId) {
                void loadLedger(selectedProfileId);
              }
            }}
            disabled={loading || !selectedProfileId}
            className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </header>

        {/* Business Profile */}
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
          <label className="mb-2 block text-sm font-semibold text-slate-700">
            Business Profile
          </label>

          {profilesLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 size={16} className="animate-spin" />
              Loading business profiles...
            </div>
          ) : (
            <select
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(e.target.value)}
              className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-xl sm:text-sm"
            >
              <option value="">Select Business Profile</option>
              {profiles.map((profile) => (
                <option key={profile._id} value={profile._id}>
                  {profile.tradeName || profile.legalName}
                  {" — "}
                  {profile.registrationType}
                </option>
              ))}
            </select>
          )}

          {selectedProfile && (
            <p className="mt-2 text-xs text-slate-500">
              Showing records for:{" "}
              <strong className="text-slate-700">
                {selectedProfile.tradeName || selectedProfile.legalName}
              </strong>
            </p>
          )}
        </section>

        {/* Error */}
        {error && (
          <div className="min-w-0 break-words rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Summary */}
        <section className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Records on Page
              </p>
              <Activity className="text-blue-600" size={21} />
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">
              {pagination?.totalRecords ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total matching ledger records
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">Stock In</p>
              <ArrowDownRight className="text-emerald-600" size={21} />
            </div>
            <p className="mt-3 text-3xl font-bold text-emerald-700">
              {formatNumber(totalIn)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Current page quantity received
            </p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">Stock Out</p>
              <ArrowUpRight className="text-rose-600" size={21} />
            </div>
            <p className="mt-3 text-3xl font-bold text-rose-700">
              {formatNumber(totalOut)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Current page quantity issued
            </p>
          </div>
        </section>

        {/* Filters */}
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Filter size={18} className="text-blue-600" />
            <h2 className="font-semibold text-slate-900">
              Filter Stock Movements
            </h2>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <select
              value={productId}
              onChange={(e) => {
                setPage(1);
                setProductId(e.target.value);
              }}
              disabled={productsLoading}
              className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            >
              <option value="">
                {productsLoading ? "Loading products..." : "All Products"}
              </option>
              {products.map((product) => (
                <option key={product._id} value={product._id}>
                  {product.name}
                  {product.sku ? ` (${product.sku})` : ""}
                </option>
              ))}
            </select>

            <select
              value={movementType}
              onChange={(e) => {
                setPage(1);
                setMovementType(e.target.value);
              }}
              className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
            >
              <option value="">All Movement Types</option>
              {MOVEMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {movementLabels[type]}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={from}
              onChange={(e) => {
                setPage(1);
                setFrom(e.target.value);
              }}
              className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              aria-label="From date"
            />

            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setPage(1);
                setTo(e.target.value);
              }}
              className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 px-3 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
              aria-label="To date"
            />

            <div className="flex min-w-0 flex-col gap-2 min-[420px]:flex-row sm:col-span-2 lg:col-span-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applySearch();
                  }}
                  placeholder="Search product, SKU, reference..."
                  className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 py-3 pl-10 pr-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm"
                />
              </div>

              <button
                type="button"
                onClick={applySearch}
                className="min-h-11 w-full shrink-0 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 min-[420px]:w-auto"
              >
                Search
              </button>
            </div>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-rose-600 hover:text-rose-700"
            >
              <X size={15} />
              Clear Filters
            </button>
          )}
        </section>

        {/* Ledger Table */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex min-w-0 flex-col justify-between gap-2 border-b border-slate-200 p-3.5 sm:flex-row sm:items-center sm:p-4">
            <div>
              <h2 className="font-semibold text-slate-900">
                Stock Movement History
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {pagination?.totalRecords ?? 0} matching records
              </p>
            </div>

            {lastUpdated && (
              <p className="break-words text-xs text-slate-400">
                Updated: {formatDate(lastUpdated)}
              </p>
            )}
          </div>

          {loading ? (
            <div className="flex min-h-56 items-center justify-center gap-3 px-4 text-center text-sm text-slate-500 sm:min-h-64">
              <Loader2 className="animate-spin text-blue-600" size={22} />
              Loading stock ledger...
            </div>
          ) : records.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-4 text-center sm:min-h-64">
              <Package size={38} className="text-slate-300" />
              <p className="mt-3 font-semibold text-slate-700">
                No stock movements found
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Try changing your filters or selecting another profile.
              </p>
            </div>
          ) : (
            <>
              {/* MOBILE STOCK MOVEMENT CARDS */}
              <div className="space-y-3 p-3 md:hidden">
                {records.map((record) => {
                  const referenceHref = getReferenceHref(
                    record,
                    selectedProfileId
                  );
                  const movementLabel =
                    movementLabels[record.movementType] || record.movementType;

                  return (
                    <article
                      key={record._id}
                      className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-semibold leading-snug text-slate-900">
                            {record.product?.name || "Unknown Product"}
                          </p>
                          <p className="mt-1 break-words text-xs leading-relaxed text-slate-500">
                            {record.product?.sku || "No SKU"}
                            {record.product?.brand
                              ? ` • ${record.product.brand}`
                              : ""}
                          </p>
                        </div>

                        <span
                          className={`inline-flex max-w-[48%] shrink-0 whitespace-normal break-words rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-snug ${movementStyle(
                            record.movementType
                          )}`}
                        >
                          {movementLabel}
                        </span>
                      </div>

                      <div className="mt-3 border-t border-slate-100 pt-3">
                        <p className="break-words text-xs leading-relaxed text-slate-500">
                          <span className="font-medium text-slate-600">
                            Date:{" "}
                          </span>
                          {formatDate(record.movementDate)}
                        </p>

                        <div className="mt-2 min-w-0">
                          <p className="text-xs font-medium text-slate-500">
                            Reference
                          </p>
                          {referenceHref && record.referenceNumber ? (
                            <Link
                              href={referenceHref}
                              className="mt-1 inline-block max-w-full break-all text-sm font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                              title="Open reference document"
                            >
                              {record.referenceNumber}
                            </Link>
                          ) : (
                            <p className="mt-1 break-words text-sm font-medium text-slate-800">
                              {record.referenceNumber || "—"}
                            </p>
                          )}
                          <p className="mt-0.5 break-words text-[11px] text-slate-400">
                            {record.referenceModel || "—"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                        <div className="min-w-0 rounded-lg bg-emerald-50 p-2.5">
                          <p className="text-xs text-emerald-700">Stock In</p>
                          <p className="mt-1 break-words text-sm font-bold text-emerald-700">
                            {Number(record.quantityIn) > 0
                              ? `+${formatNumber(record.quantityIn)}`
                              : "—"}
                          </p>
                        </div>

                        <div className="min-w-0 rounded-lg bg-rose-50 p-2.5">
                          <p className="text-xs text-rose-700">Stock Out</p>
                          <p className="mt-1 break-words text-sm font-bold text-rose-700">
                            {Number(record.quantityOut) > 0
                              ? `-${formatNumber(record.quantityOut)}`
                              : "—"}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex min-w-0 items-center justify-between gap-3 rounded-lg bg-slate-50 p-2.5">
                        <span className="text-xs text-slate-500">
                          Balance After
                        </span>
                        <span className="min-w-0 break-words text-right text-sm font-bold text-slate-900">
                          {formatNumber(record.balanceAfter)}{" "}
                          {record.unit || record.product?.unit || ""}
                        </span>
                      </div>

                      <div className="mt-2 min-w-0">
                        <p className="text-xs font-medium text-slate-500">
                          Notes
                        </p>
                        <p className="mt-1 break-words text-sm leading-relaxed text-slate-600">
                          {record.notes || "—"}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* DESKTOP STOCK MOVEMENT TABLE */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1050px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-4">Date</th>
                      <th className="px-4 py-4">Product</th>
                      <th className="px-4 py-4">Movement</th>
                      <th className="px-4 py-4">Reference</th>
                      <th className="px-4 py-4 text-right">Stock In</th>
                      <th className="px-4 py-4 text-right">Stock Out</th>
                      <th className="px-4 py-4 text-right">Balance After</th>
                      <th className="px-4 py-4">Notes</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {records.map((record) => (
                      <tr
                        key={record._id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                          {formatDate(record.movementDate)}
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-semibold text-slate-900">
                            {record.product?.name || "Unknown Product"}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {record.product?.sku || "No SKU"}
                            {record.product?.brand
                              ? ` • ${record.product.brand}`
                              : ""}
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${movementStyle(
                              record.movementType
                            )}`}
                          >
                            {movementLabels[record.movementType] ||
                              record.movementType}
                          </span>
                        </td>

                        <td className="px-4 py-4">
                          {(() => {
                            const referenceHref = getReferenceHref(
                              record,
                              selectedProfileId
                            );
                            return (
                              <>
                                {referenceHref && record.referenceNumber ? (
                                  <Link
                                    href={referenceHref}
                                    className="inline-flex items-center gap-1 font-semibold text-blue-600 transition hover:text-blue-800 hover:underline"
                                    title="Open reference document"
                                  >
                                    {record.referenceNumber}
                                  </Link>
                                ) : (
                                  <p className="font-medium text-slate-800">
                                    {record.referenceNumber || "—"}
                                  </p>
                                )}

                                <p className="mt-1 text-xs text-slate-400">
                                  {record.referenceModel || "—"}
                                </p>
                              </>
                            );
                          })()}
                        </td>

                        <td className="px-4 py-4 text-right font-semibold text-emerald-700">
                          {Number(record.quantityIn) > 0
                            ? `+${formatNumber(record.quantityIn)}`
                            : "—"}
                        </td>

                        <td className="px-4 py-4 text-right font-semibold text-rose-700">
                          {Number(record.quantityOut) > 0
                            ? `-${formatNumber(record.quantityOut)}`
                            : "—"}
                        </td>

                        <td className="px-4 py-4 text-right">
                          <span className="font-bold text-slate-900">
                            {formatNumber(record.balanceAfter)}
                          </span>
                          <span className="ml-1 text-xs text-slate-500">
                            {record.unit || record.product?.unit || ""}
                          </span>
                        </td>

                        <td className="max-w-xs px-4 py-4 text-slate-500">
                          <span className="line-clamp-2">
                            {record.notes || "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex min-w-0 flex-col justify-between gap-3 border-t border-slate-200 p-3.5 sm:flex-row sm:items-center sm:p-4">
                <p className="break-words text-xs text-slate-500 sm:text-sm">
                  Page {pagination?.page ?? page} of{" "}
                  {pagination?.totalPages ?? 1}
                  {" • "}
                  {pagination?.totalRecords ?? 0} records
                </p>

                <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
                  <button
                    type="button"
                    disabled={!pagination?.hasPreviousPage || loading}
                    onClick={() =>
                      setPage((current) => Math.max(1, current - 1))
                    }
                    className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-lg border border-slate-300 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 sm:text-sm"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  <button
                    type="button"
                    disabled={!pagination?.hasNextPage || loading}
                    onClick={() => setPage((current) => current + 1)}
                    className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1 rounded-lg border border-slate-300 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 sm:text-sm"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
