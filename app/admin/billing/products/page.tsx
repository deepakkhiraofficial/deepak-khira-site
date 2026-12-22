"use client";

import { useCallback, useEffect, useState } from "react";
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
} from "lucide-react";

type AdjustmentType = "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";

type BillingProduct = {
  _id: string;
  name: string;
  brand?: string;
  sku?: string;
  barcode?: string;
  hsnSacCode: string;
  category?: string;
  size?: string;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

  // Fetch products
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        search,
        page: "1",
        limit: "100",
      });

      const response = await fetch(`/api/admin/billing/products?${params}`, {
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch products.");
      }

      setProducts(result.data?.products || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load products.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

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
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            GST Billing / Products
          </p>

          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Products & HSN
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage billing products, HSN codes and GST rates.
          </p>
        </div>

        <Link
          href="/admin/distributor/products/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700"
        >
          <Plus size={17} />
          Add Product
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">Total Products</p>

          <p className="mt-2 text-2xl font-bold text-slate-900">
            {products.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">GST Categories</p>

          <p className="mt-2 text-2xl font-bold text-slate-900">
            {new Set(products.map((product) => product.gstRate)).size}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm text-slate-500">HSN / SAC Entries</p>

          <p className="mt-2 text-2xl font-bold text-slate-900">
            {new Set(products.map((product) => product.hsnSacCode)).size}
          </p>
        </div>
      </div>

      {/* Product Catalogue */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">
              Billing Product Catalogue
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Search by name, SKU, barcode or HSN/SAC code.
            </p>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="m-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <RefreshCw size={17} className="animate-spin" />
            Loading products...
          </div>
        ) : products.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <Boxes size={32} className="mx-auto text-slate-400" />

            <h3 className="mt-3 font-bold text-slate-800">
              No billing products found
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Add your first product with its HSN and GST rate.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1550px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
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
                  <tr key={product._id} className="hover:bg-slate-50">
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
                      ₹{formatPrice(product.mrp ?? 0)}
                    </td>

                    <td className="px-5 py-4">
                      ₹{formatPrice(product.purchasePrice)}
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
        )}

        {/* Refresh */}
        <div className="flex justify-end border-t border-slate-100 p-4">
          <button
            type="button"
            onClick={fetchProducts}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </section>

      {/* Stock Adjustment Modal */}
      {adjustmentProduct && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"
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
            className="my-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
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
    </div>
  );
}
