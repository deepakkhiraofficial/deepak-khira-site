"use client";

import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-toastify";

// ============================================================
// TYPES
// ============================================================

type ProductForm = {
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  images: string[];
  featured: boolean;
  status: "active" | "draft";
};

type ApiResponse<T = unknown> = {
  success?: boolean;
  message?: string;
  product?: T;
  url?: string;
};

type ApiProduct = {
  name?: string;
  description?: string;
  category?: string;
  price?: number | string;
  stock?: number | string;
  images?: string[];
  featured?: boolean;
  status?: string;
};

// ============================================================
// CONSTANTS
// ============================================================

const initialProduct: ProductForm = {
  name: "",
  description: "",
  category: "",
  price: 0,
  stock: 0,
  images: [],
  featured: false,
  status: "active",
};

const inputClassName =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 caret-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-[#3A3324] dark:bg-[#0B0B0B] dark:text-white dark:caret-white dark:placeholder:text-slate-500 dark:disabled:bg-[#242019]";

const labelClassName =
  "mb-2 block text-sm font-medium text-slate-700 dark:text-[#C6C6C6]";

const cardClassName =
  "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-[#3A3324] dark:bg-[#111111]";

const buttonSecondaryClassName =
  "rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#3A3324] dark:bg-[#0B0B0B] dark:text-white dark:hover:bg-[#242019]";

// ============================================================
// HELPERS
// ============================================================

async function readApiResponse<T>(response: Response): Promise<ApiResponse<T>> {
  try {
    return (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error("Invalid server response. Please try again.");
  }
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

// ============================================================
// PAGE
// ============================================================

export default function EditProductPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const id = typeof params?.id === "string" ? params.id : "";

  // ==========================================================
  // STATE
  // ==========================================================

  const [product, setProduct] = useState<ProductForm>(initialProduct);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  // ==========================================================
  // FETCH PRODUCT
  // ==========================================================

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    const fetchProduct = async () => {
      try {
        setLoading(true);

        const response = await fetch(`/api/admin/products/${id}`, {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        });

        const data = await readApiResponse<ApiProduct>(response);

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Failed to load product.");
        }

        if (!data.product) {
          throw new Error("Product data not found.");
        }

        if (cancelled) return;

        setProduct({
          name: data.product.name || "",
          description: data.product.description || "",
          category: data.product.category || "",
          price: Number(data.product.price) || 0,
          stock: Number(data.product.stock) || 0,
          images: Array.isArray(data.product.images) ? data.product.images : [],
          featured: Boolean(data.product.featured),
          status: data.product.status === "draft" ? "draft" : "active",
        });
      } catch (error: unknown) {
        console.error("EDIT PRODUCT FETCH ERROR:", error);

        if (!cancelled) {
          toast.error(getErrorMessage(error, "Failed to load product."));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchProduct();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // ==========================================================
  // FIELD UPDATE
  // ==========================================================

  const updateField = <K extends keyof ProductForm>(
    field: K,
    value: ProductForm[K]
  ) => {
    setProduct((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  // ==========================================================
  // IMAGE UPLOAD
  // ==========================================================

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again.
    event.target.value = "";

    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    if (!allowedTypes.includes(file.type)) {
      toast.error("Only JPG, PNG, WEBP and GIF images are allowed.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size must be less than 5MB.");
      return;
    }

    try {
      setUploading(true);

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/products/upload", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });

      const data = await readApiResponse(response);

      if (!response.ok || !data.url || typeof data.url !== "string") {
        throw new Error(data.message || "Image upload failed.");
      }

      setProduct((previous) => ({
        ...previous,
        images: [...previous.images, data.url as string],
      }));

      toast.success("Image uploaded successfully.");
    } catch (error: unknown) {
      console.error("EDIT IMAGE UPLOAD ERROR:", error);
      toast.error(getErrorMessage(error, "Image upload failed."));
    } finally {
      setUploading(false);
    }
  };

  // ==========================================================
  // REMOVE IMAGE
  // ==========================================================

  const removeImage = (index: number) => {
    setProduct((previous) => ({
      ...previous,
      images: previous.images.filter((_, imageIndex) => imageIndex !== index),
    }));
  };

  // ==========================================================
  // DELETE PRODUCT
  // ==========================================================

  const handleDeleteProduct = async () => {
    if (!id) {
      toast.error("Product ID is missing.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this product?"
    );

    if (!confirmed) return;

    try {
      setSaving(true);

      const response = await fetch(`/api/admin/products/${id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });

      const data = await readApiResponse(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to delete product.");
      }

      toast.success(data.message || "Product deleted successfully.");

      router.push("/admin/products");
      router.refresh();
    } catch (error: unknown) {
      console.error("DELETE PRODUCT ERROR:", error);
      toast.error(getErrorMessage(error, "Failed to delete product."));
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // UPDATE PRODUCT
  // ==========================================================

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!id) {
      toast.error("Product ID is missing.");
      return;
    }

    const name = product.name.trim();
    const description = product.description.trim();
    const category = product.category.trim();
    const price = Number(product.price);
    const stock = Number(product.stock);

    // --------------------------------------------------------
    // VALIDATION
    // --------------------------------------------------------

    if (name.length < 2) {
      toast.error("Product name must be at least 2 characters.");
      return;
    }

    if (name.length > 200) {
      toast.error("Product name cannot exceed 200 characters.");
      return;
    }

    if (description.length < 10) {
      toast.error("Product description must be at least 10 characters.");
      return;
    }

    if (category.length < 2) {
      toast.error("Product category is required.");
      return;
    }

    if (!Number.isFinite(price) || price < 0) {
      toast.error("Please enter a valid non-negative product price.");
      return;
    }

    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
      toast.error("Stock must be a valid non-negative whole number.");
      return;
    }

    if (
      product.images.some((image) => typeof image !== "string" || !image.trim())
    ) {
      toast.error("One or more product images are invalid.");
      return;
    }

    if (product.status !== "active" && product.status !== "draft") {
      toast.error("Please select a valid product status.");
      return;
    }

    // --------------------------------------------------------
    // UPDATE
    // --------------------------------------------------------

    try {
      setSaving(true);

      const payload: ProductForm = {
        name,
        description,
        category,
        price,
        stock,
        images: product.images,
        featured: Boolean(product.featured),
        status: product.status,
      };

      const response = await fetch(`/api/admin/products/${id}`, {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await readApiResponse(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to update product.");
      }

      toast.success(data.message || "Product updated successfully.");

      router.push("/admin/products");
      router.refresh();
    } catch (error: unknown) {
      console.error("UPDATE PRODUCT ERROR:", error);
      toast.error(getErrorMessage(error, "Failed to update product."));
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-[#D4AF37] dark:border-[#3A3324] dark:border-t-[#D4AF37]" />

          <p className="text-sm text-slate-600 dark:text-[#C6C6C6]">
            Loading product...
          </p>
        </div>
      </div>
    );
  }

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-8">
      {/* HEADER */}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-white">
            Edit Product
          </h1>

          <p className="mt-1 text-sm text-slate-500 dark:text-[#C6C6C6]">
            Update your product information, pricing, stock and images.
          </p>
        </div>

        <button
          type="button"
          disabled={saving || uploading}
          onClick={() => router.push("/admin/products")}
          className={buttonSecondaryClassName}
        >
          ← Back to Products
        </button>
      </div>

      {/* FORM */}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* BASIC INFORMATION */}

        <section className={cardClassName}>
          <h2 className="mb-5 text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
            Basic Information
          </h2>

          <div className="space-y-5">
            <div>
              <label className={labelClassName}>Product Name</label>

              <input
                type="text"
                value={product.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="Enter product name"
                maxLength={200}
                disabled={saving}
                className={inputClassName}
              />

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {product.name.length}/200 characters
              </p>
            </div>

            <div>
              <label className={labelClassName}>Description</label>

              <textarea
                value={product.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                placeholder="Enter product description"
                rows={6}
                disabled={saving}
                className={`${inputClassName} resize-y`}
              />

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {product.description.length} characters
              </p>
            </div>

            <div>
              <label className={labelClassName}>Category</label>

              <input
                type="text"
                value={product.category}
                onChange={(event) =>
                  updateField("category", event.target.value)
                }
                placeholder="e.g. Electronics"
                disabled={saving}
                className={inputClassName}
              />
            </div>
          </div>
        </section>

        {/* PRICING & INVENTORY */}

        <section className={cardClassName}>
          <h2 className="mb-5 text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
            Pricing & Inventory
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClassName}>Price (₹)</label>

              <input
                type="number"
                min="0"
                step="0.01"
                value={product.price}
                onChange={(event) =>
                  updateField(
                    "price",
                    event.target.value === "" ? 0 : Number(event.target.value)
                  )
                }
                disabled={saving}
                className={inputClassName}
              />
            </div>

            <div>
              <label className={labelClassName}>Stock Quantity</label>

              <input
                type="number"
                min="0"
                step="1"
                value={product.stock}
                onChange={(event) =>
                  updateField(
                    "stock",
                    event.target.value === "" ? 0 : Number(event.target.value)
                  )
                }
                disabled={saving}
                className={inputClassName}
              />

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {product.stock > 0
                  ? "Product is in stock"
                  : "Product is out of stock"}
              </p>
            </div>
          </div>
        </section>

        {/* PRODUCT IMAGES */}

        <section className={cardClassName}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
                Product Images
              </h2>

              <p className="text-sm text-slate-500 dark:text-[#C6C6C6]">
                Upload and manage product images.
              </p>
            </div>

            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-[#242019] dark:text-[#D4AF37]">
              {product.images.length} image
              {product.images.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* IMAGE GRID */}

          {product.images.length > 0 && (
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4">
              {product.images.map((image, index) => (
                <div
                  key={`${image}-${index}`}
                  className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-[#3A3324] dark:bg-[#0B0B0B]"
                >
                  <img
                    src={image}
                    alt={`Product image ${index + 1}`}
                    className="aspect-square w-full object-cover"
                  />

                  <button
                    type="button"
                    disabled={saving || uploading}
                    onClick={() => removeImage(index)}
                    className="absolute right-2 top-2 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white opacity-100 shadow transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    Remove
                  </button>

                  {index === 0 && (
                    <span className="absolute bottom-2 left-2 rounded-lg bg-black/75 px-2 py-1 text-xs text-white">
                      Main Image
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* IMAGE UPLOAD */}

          <label
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center text-slate-900 transition hover:border-[#D4AF37] hover:bg-amber-50 dark:border-[#3A3324] dark:bg-[#0B0B0B] dark:text-white dark:hover:bg-[#242019] ${
              uploading || saving
                ? "pointer-events-none cursor-not-allowed opacity-60"
                : "cursor-pointer"
            }`}
          >
            <span className="mb-3 text-3xl">📷</span>

            <span className="font-semibold text-slate-800 dark:text-white">
              {uploading ? "Uploading..." : "Upload Product Image"}
            </span>

            <span className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              JPG, PNG, WEBP or GIF · Maximum 5MB
            </span>

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploading || saving}
              onChange={handleImageUpload}
            />
          </label>
        </section>

        {/* PRODUCT SETTINGS */}

        <section className={cardClassName}>
          <h2 className="mb-5 text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
            Product Settings
          </h2>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClassName}>Product Status</label>

              <select
                value={product.status}
                onChange={(event) =>
                  updateField(
                    "status",
                    event.target.value as "active" | "draft"
                  )
                }
                disabled={saving}
                className={inputClassName}
              >
                <option
                  value="active"
                  className="bg-white text-slate-900 dark:bg-[#0B0B0B] dark:text-white"
                >
                  Active
                </option>

                <option
                  value="draft"
                  className="bg-white text-slate-900 dark:bg-[#0B0B0B] dark:text-white"
                >
                  Draft
                </option>
              </select>
            </div>

            <div className="flex items-center">
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-4 dark:border-[#3A3324]">
                <input
                  type="checkbox"
                  checked={product.featured}
                  onChange={(event) =>
                    updateField("featured", event.target.checked)
                  }
                  disabled={saving}
                  className="h-5 w-5 accent-[#D4AF37]"
                />

                <span>
                  <span className="block font-medium text-slate-900 dark:text-white">
                    Featured Product
                  </span>

                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Show this product in featured sections.
                  </span>
                </span>
              </label>
            </div>
          </div>
        </section>

        {/* ACTIONS */}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            disabled={saving || uploading}
            onClick={handleDeleteProduct}
            className="rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400 dark:hover:bg-red-950/60"
          >
            Delete Product
          </button>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={saving || uploading}
              onClick={() => router.push("/admin/products")}
              className={buttonSecondaryClassName}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || uploading}
              className="rounded-xl bg-[#D4AF37] px-6 py-3 text-sm font-bold text-black shadow-sm transition hover:bg-[#c49e27] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving Changes..." : "Save Changes"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
