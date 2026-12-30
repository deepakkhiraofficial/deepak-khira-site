"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BadgeIndianRupee,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Package,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

type StockProduct = {
  id: string;
  name: string;
  brand: string;
  sku: string;
  barcode: string;
  size: string;
  unit: string;
  hsnSacCode: string;
  mrp: number;
  sellingPrice: number;
  currentStock: number;
};

type ApiResponse<T> = {
  success?: boolean;
  message?: string;
} & T;

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

const PAGE_SIZE = 20;
const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function readError(value: unknown, fallback: string) {
  if (value instanceof Error && value.message) return value.message;
  return fallback;
}

export default function SalesmanMrpUpdatePage() {
  const [products, setProducts] = useState<StockProduct[]>([]);
  const [assignedBrands, setAssignedBrands] = useState<string[]>([]);
  const [businessName, setBusinessName] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadProducts = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(pagination.page),
          limit: String(PAGE_SIZE),
        });
        if (search) params.set("q", search);

        const response = await fetch(
          `/api/salesman/stock/mrp-update?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: { Accept: "application/json" },
          }
        );
        const result = (await response.json()) as ApiResponse<{
          products?: StockProduct[];
          assignedBrands?: string[];
          businessProfile?: { legalName?: string; tradeName?: string };
          pagination?: Pagination;
        }>;

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load assigned products."
          );
        }

        const nextProducts = Array.isArray(result.products)
          ? result.products
          : [];
        setProducts(nextProducts);
        setAssignedBrands(
          Array.isArray(result.assignedBrands) ? result.assignedBrands : []
        );
        setBusinessName(
          result.businessProfile?.tradeName ||
            result.businessProfile?.legalName ||
            ""
        );
        setPagination((current) => ({
          ...current,
          ...(result.pagination || {}),
          page: result.pagination?.page ?? current.page,
        }));
        setDrafts((current) => {
          const next = { ...current };
          for (const product of nextProducts) {
            if (!(product.id in next))
              next[product.id] = String(product.mrp ?? 0);
          }
          const visibleIds = new Set(nextProducts.map((product) => product.id));
          for (const id of Object.keys(next)) {
            if (visibleIds.has(id)) next[id] = String(next[id] ?? "");
          }
          return next;
        });
      } catch (err) {
        setProducts([]);
        setError(readError(err, "Unable to load assigned products."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [pagination.page, search]
  );

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPagination((current) => ({ ...current, page: 1 }));
      setSearch(searchInput.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const changedCount = useMemo(
    () =>
      products.filter((product) => {
        const raw = drafts[product.id] ?? String(product.mrp ?? 0);
        const value = Number(raw);
        return (
          raw.trim() !== "" &&
          Number.isFinite(value) &&
          Math.abs(value - product.mrp) > 0.000001
        );
      }).length,
    [drafts, products]
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    setNotice(null);
    await loadProducts({ silent: true });
  };

  const handleSave = async (product: StockProduct) => {
    const raw = drafts[product.id] ?? "";
    const mrp = Number(raw);

    if (
      raw.trim() === "" ||
      !Number.isFinite(mrp) ||
      mrp < 0 ||
      mrp > 1_000_000_000
    ) {
      setNotice({ type: "error", text: "Enter a valid non-negative MRP." });
      return;
    }
    if (Math.abs(mrp * 100 - Math.round(mrp * 100)) > 0.000001) {
      setNotice({
        type: "error",
        text: "MRP can have up to 2 decimal places.",
      });
      return;
    }
    if (Math.abs(mrp - product.mrp) < 0.000001) {
      setNotice({ type: "success", text: "MRP is already up to date." });
      return;
    }

    try {
      setSavingId(product.id);
      setNotice(null);
      const response = await fetch("/api/salesman/stock/mrp-update", {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ productId: product.id, mrp }),
      });
      const result = (await response.json()) as ApiResponse<{
        product?: { id: string; mrp: number };
      }>;

      if (!response.ok || !result.success || !result.product) {
        throw new Error(result.message || "MRP update failed.");
      }

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id
            ? { ...item, mrp: Number(result.product?.mrp ?? mrp) }
            : item
        )
      );
      setDrafts((current) => ({
        ...current,
        [product.id]: String(result.product?.mrp ?? mrp),
      }));
      setNotice({
        type: "success",
        text: `${product.name}: MRP updated successfully.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: readError(err, "Unable to update MRP."),
      });
    } finally {
      setSavingId(null);
    }
  };

  const setPage = (nextPage: number) => {
    setPagination((current) => ({
      ...current,
      page: Math.min(Math.max(1, nextPage), current.totalPages),
    }));
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-5 sm:py-6 lg:px-7">
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <Link
            href="/salesman/stock"
            aria-label="Back to My Stock"
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-700">
              <BadgeIndianRupee size={15} /> My Stock
            </div>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
              MRP Update
            </h1>
            <p className="mt-1 truncate text-xs text-slate-500 sm:text-sm">
              {businessName || "Assigned business"}
              {assignedBrands.length
                ? ` · ${assignedBrands.join(", ")}`
                : " · No brand assigned"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={loading || refreshing}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />{" "}
          Refresh
        </button>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">
            Assigned products
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-950">
            {pagination.total}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Current page</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-slate-950">
            {products.length}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-blue-100 bg-blue-50 p-4 shadow-sm sm:col-span-1">
          <p className="text-xs font-semibold text-blue-700">Pending changes</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-blue-950">
            {changedCount}
          </p>
        </div>
      </section>

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${notice.type === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}
        >
          {notice.type === "error" ? (
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
          )}
          <span className="min-w-0 flex-1">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="rounded-md p-1 hover:bg-black/5"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            onClick={() => void loadProducts()}
            className="shrink-0 font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-950">
              Assigned products
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Only products from your assigned brand(s) are available.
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
              placeholder="Search product, SKU, barcode, HSN..."
              aria-label="Search assigned products"
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 text-sm font-medium text-slate-500">
            <RefreshCw size={18} className="animate-spin text-blue-600" />{" "}
            Loading assigned products...
          </div>
        ) : products.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 text-center">
            <Package size={28} className="text-slate-300" />
            <h3 className="mt-3 text-sm font-bold text-slate-800">
              No assigned products found
            </h3>
            <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">
              {assignedBrands.length === 0
                ? "No brand is currently assigned to your account. Please contact your admin."
                : "Try a different search, or ask your admin to check the brand assignment and active product catalogue."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[850px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <th className="rounded-l-lg px-3 py-3">Product</th>
                    <th className="px-3 py-3">SKU / HSN</th>
                    <th className="px-3 py-3 text-right">Stock</th>
                    <th className="px-3 py-3 text-right">Selling Price</th>
                    <th className="px-3 py-3 text-right">Current MRP</th>
                    <th className="px-3 py-3">New MRP</th>
                    <th className="rounded-r-lg px-3 py-3 text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => {
                    const nextMrp = Number(drafts[product.id] ?? product.mrp);
                    const changed =
                      Number.isFinite(nextMrp) &&
                      Math.abs(nextMrp - product.mrp) > 0.000001;
                    return (
                      <tr
                        key={product.id}
                        className="border-b border-slate-100 text-sm last:[&>td]:border-b-0"
                      >
                        <td className="border-b border-slate-100 px-3 py-3">
                          <p className="font-bold text-slate-900">
                            {product.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {product.brand}
                            {product.size ? ` · ${product.size}` : ""}
                          </p>
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-xs text-slate-600">
                          <p>{product.sku || "—"}</p>
                          <p className="mt-0.5 text-slate-400">
                            HSN {product.hsnSacCode || "—"}
                          </p>
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right font-semibold tabular-nums text-slate-800">
                          {product.currentStock} {product.unit}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right font-semibold tabular-nums text-slate-700">
                          {money(product.sellingPrice)}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                          {money(product.mrp)}
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3">
                          <input
                            type="number"
                            min="0"
                            max="1000000000"
                            step="0.01"
                            inputMode="decimal"
                            value={drafts[product.id] ?? String(product.mrp)}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [product.id]: event.target.value,
                              }))
                            }
                            aria-label={`New MRP for ${product.name}`}
                            className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          />
                        </td>
                        <td className="border-b border-slate-100 px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleSave(product)}
                            disabled={!changed || savingId === product.id}
                            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                          >
                            {savingId === product.id ? (
                              <RefreshCw size={14} className="animate-spin" />
                            ) : (
                              <Save size={14} />
                            )}
                            Save
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 md:hidden">
              {products.map((product) => {
                const nextMrp = Number(drafts[product.id] ?? product.mrp);
                const changed =
                  Number.isFinite(nextMrp) &&
                  Math.abs(nextMrp - product.mrp) > 0.000001;
                return (
                  <article
                    key={product.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-extrabold text-slate-950">
                          {product.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {product.brand}
                          {product.size ? ` · ${product.size}` : ""}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          SKU: {product.sku || "—"} · HSN:{" "}
                          {product.hsnSacCode || "—"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold tabular-nums text-slate-700">
                        {product.currentStock} {product.unit}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Selling Price
                        </p>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {money(product.sellingPrice)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Current MRP
                        </p>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {money(product.mrp)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-[1fr_auto] items-end gap-2">
                      <label className="min-w-0">
                        <span className="mb-1 block text-xs font-bold text-slate-700">
                          New MRP
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="1000000000"
                          step="0.01"
                          inputMode="decimal"
                          value={drafts[product.id] ?? String(product.mrp)}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [product.id]: event.target.value,
                            }))
                          }
                          aria-label={`New MRP for ${product.name}`}
                          className={INPUT_CLASS}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleSave(product)}
                        disabled={!changed || savingId === product.id}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        {savingId === product.id ? (
                          <RefreshCw size={15} className="animate-spin" />
                        ) : (
                          <Save size={15} />
                        )}
                        Save
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs font-medium text-slate-500">
                Showing{" "}
                {pagination.total === 0
                  ? 0
                  : (pagination.page - 1) * pagination.limit + 1}
                –
                {Math.min(pagination.page * pagination.limit, pagination.total)}{" "}
                of {pagination.total}
              </p>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPage(pagination.page - 1)}
                  disabled={!pagination.hasPreviousPage || loading}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <span className="min-w-20 text-center text-xs font-semibold text-slate-600">
                  Page {pagination.page} / {pagination.totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage(pagination.page + 1)}
                  disabled={!pagination.hasNextPage || loading}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <aside className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">
        <ShieldCheck size={18} className="mt-0.5 shrink-0" />
        <p>
          <strong>Access scope:</strong> You can update MRP only for products in
          your assigned brand and business profile. Selling price, purchase
          price, stock and product ownership are not changed. MRP changes apply
          to the product catalogue for future transactions.
        </p>
      </aside>
    </main>
  );
}
