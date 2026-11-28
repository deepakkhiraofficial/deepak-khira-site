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
} from "lucide-react";

type BillingProduct = {
  _id: string;
  name: string;
  sku?: string;
  hsnSacCode: string;
  category?: string;
  unit: string;
  gstRate: number;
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

  const formatPrice = (price: number) => Number(price || 0).toFixed(2);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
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
          href="/admin/billing/products/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700"
        >
          <Plus size={17} />
          Add Product
        </Link>
      </div>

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

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold text-slate-900">
              Billing Product Catalogue
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Search by name, SKU or HSN/SAC code.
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
          <div className="m-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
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
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Product</th>
                  <th className="px-5 py-4">SKU</th>
                  <th className="px-5 py-4">HSN/SAC</th>
                  <th className="px-5 py-4">GST</th>
                  <th className="px-5 py-4">Purchase</th>
                  <th className="px-5 py-4">Selling</th>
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
                        {product.category || "Uncategorized"} · {product.unit}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {product.sku || "—"}
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">
                      {product.hsnSacCode}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                        {product.gstRate}%
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      ₹{formatPrice(product.purchasePrice)}
                    </td>

                    <td className="px-5 py-4 font-semibold">
                      ₹{formatPrice(product.sellingPrice)}
                    </td>

                    <td className="px-5 py-4 text-xs text-slate-600">
                      {product.taxType}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/billing/products/${product._id}/edit`}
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
    </div>
  );
}
