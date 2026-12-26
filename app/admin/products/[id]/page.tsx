"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
  type ChangeEvent,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

// ============================================================
// TYPES
// ============================================================

interface Product {
  _id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  images: string[];
  featured: boolean;
  status: "active" | "draft";
}

interface ProductForm {
  name: string;
  description: string;
  category: string;
  price: string;
  stock: string;
  images: string;
  featured: boolean;
  status: "active" | "draft";
}

interface ProductApiResponse {
  success: boolean;
  message?: string;
  product?: Product;
}

interface ImageUploadResponse {
  success: boolean;
  message?: string;
  url?: string;
  publicId?: string;
  width?: number;
  height?: number;
  format?: string;
}

// ============================================================
// CONSTANTS
// ============================================================

const initialForm: ProductForm = {
  name: "",
  description: "",
  category: "",
  price: "",
  stock: "",
  images: "",
  featured: false,
  status: "active",
};

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 caret-slate-900 placeholder:text-slate-400 outline-none transition-all duration-200 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-70 dark:border-[#3A3324] dark:bg-[#0B0B0B] dark:text-white dark:caret-white dark:placeholder:text-slate-500 dark:disabled:bg-[#242019]";

const labelClass =
  "mb-2 block text-sm font-semibold text-slate-700 dark:text-[#C6C6C6]";

const sectionClass =
  "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-[#3A3324] dark:bg-[#111111]";

const textStyle: CSSProperties = {
  WebkitTextFillColor: "currentColor",
};

// ============================================================
// HELPERS
// ============================================================

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function parseImageUrls(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((url) => url.trim())
    .filter(Boolean);
}

function isValidImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

// ============================================================
// REUSABLE COMPONENTS
// ============================================================

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-5 border-b border-slate-200 pb-4 dark:border-[#3A3324]">
      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
        {title}
      </h2>
      {description && (
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </div>
  );
}

function FieldError({ children }: { children?: string }) {
  if (!children) return null;

  return (
    <p
      role="alert"
      className="mt-2 text-xs font-medium text-red-600 dark:text-red-400"
    >
      {children}
    </p>
  );
}

// ============================================================
// PAGE
// ============================================================

export default function EditProduct() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const id = params.id;

  // ==========================================================
  // STATE
  // ==========================================================

  const [form, setForm] = useState<ProductForm>(initialForm);
  const [originalForm, setOriginalForm] = useState<ProductForm>(initialForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loadFailed, setLoadFailed] = useState(false);

  // ==========================================================
  // DERIVED STATE
  // ==========================================================

  const imageUrls = useMemo(() => parseImageUrls(form.images), [form.images]);

  const validImages = useMemo(
    () => imageUrls.filter(isValidImageUrl),
    [imageUrls]
  );

  const invalidImageCount = imageUrls.length - validImages.length;

  const hasChanges = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(originalForm),
    [form, originalForm]
  );

  const stockStatus = useMemo(() => {
    const quantity = Number(form.stock);

    if (!form.stock.trim()) return "Not specified";
    if (quantity === 0) return "Out of stock";
    if (quantity <= 5) return "Low stock";
    return "In stock";
  }, [form.stock]);

  // ==========================================================
  // LOAD PRODUCT
  // ==========================================================

  const loadProduct = useCallback(
    async (signal?: AbortSignal) => {
      if (!id) {
        setError("Product ID is missing.");
        setLoadFailed(true);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");
        setLoadFailed(false);

        const response = await fetch(
          `/api/admin/products/${encodeURIComponent(id)}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );

        const data = (await response.json()) as ProductApiResponse;

        if (!response.ok || !data.success || !data.product) {
          throw new Error(data.message || "Unable to load product.");
        }

        const product = data.product;

        const loadedForm: ProductForm = {
          name: product.name || "",
          description: product.description || "",
          category: product.category || "",
          price: String(product.price ?? ""),
          stock: String(product.stock ?? 0),
          images: (product.images || []).join("\n"),
          featured: Boolean(product.featured),
          status: product.status === "draft" ? "draft" : "active",
        };

        if (signal?.aborted) return;

        setForm(loadedForm);
        setOriginalForm(loadedForm);
        setFieldErrors({});
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(getErrorMessage(err, "Unable to load product."));
        setLoadFailed(true);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadProduct(controller.signal);

    return () => controller.abort();
  }, [loadProduct]);

  // ==========================================================
  // UNSAVED CHANGES WARNING
  // ==========================================================

  useEffect(() => {
    if ((!hasChanges && !uploading) || saving) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasChanges, saving, uploading]);

  // ==========================================================
  // FIELD UPDATE
  // ==========================================================

  function updateField<K extends keyof ProductForm>(
    field: K,
    value: ProductForm[K]
  ) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setFieldErrors((previous) => {
      const updated = { ...previous };
      delete updated[field];
      return updated;
    });

    setError("");
    setSuccess("");
  }

  // ==========================================================
  // IMAGE MANAGEMENT
  // ==========================================================

  function removeImage(index: number) {
    const updatedImages = imageUrls.filter(
      (_, imageIndex) => imageIndex !== index
    );

    updateField("images", updatedImages.join("\n"));
  }

  function moveImage(index: number, direction: "up" | "down") {
    const newIndex = direction === "up" ? index - 1 : index + 1;

    if (newIndex < 0 || newIndex >= imageUrls.length) return;

    const updatedImages = [...imageUrls];

    [updatedImages[index], updatedImages[newIndex]] = [
      updatedImages[newIndex],
      updatedImages[index],
    ];

    updateField("images", updatedImages.join("\n"));
  }

  async function handleImageUpload(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (selectedFiles.length === 0 || uploading || saving) return;

    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
      "image/gif",
    ];
    const maxFileSize = 5 * 1024 * 1024;
    const uploadedUrls: string[] = [];
    const failedFiles: string[] = [];

    setUploading(true);
    setError("");
    setSuccess("");

    try {
      for (const file of selectedFiles) {
        if (!allowedTypes.includes(file.type)) {
          failedFiles.push(`${file.name}: Unsupported image format.`);
          continue;
        }

        if (file.size === 0 || file.size > maxFileSize) {
          failedFiles.push(`${file.name}: Image must be greater than 0 and no more than 5 MB.`);
          continue;
        }

        try {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("folder", "products");

          const response = await fetch("/api/products/upload", {
            method: "POST",
            credentials: "include",
            body: formData,
          });

          const data = (await response.json()) as ImageUploadResponse;

          if (!response.ok || !data.success || !data.url) {
            throw new Error(data.message || "Image upload failed.");
          }

          uploadedUrls.push(data.url);
        } catch (uploadError: unknown) {
          failedFiles.push(
            `${file.name}: ${getErrorMessage(uploadError, "Upload failed.")}`
          );
        }
      }

      if (uploadedUrls.length > 0) {
        setForm((previous) => ({
          ...previous,
          images: [
            ...parseImageUrls(previous.images),
            ...uploadedUrls,
          ].join("\n"),
        }));

        setFieldErrors((previous) => {
          const updated = { ...previous };
          delete updated.images;
          return updated;
        });
      }

      if (failedFiles.length > 0) {
        setError(
          `${uploadedUrls.length} image(s) uploaded. ${failedFiles.length} failed: ${failedFiles.join(" | ")}`
        );
      } else if (uploadedUrls.length > 0) {
        setSuccess(`${uploadedUrls.length} image(s) uploaded successfully.`);
      }
    } finally {
      setUploading(false);
    }
  }

  // ==========================================================
  // VALIDATION
  // ==========================================================

  function validateForm(): boolean {
    const errors: Record<string, string> = {};

    const name = form.name.trim();
    const description = form.description.trim();
    const category = form.category.trim();

    const price = Number(form.price);
    const stock = Number(form.stock);

    if (name.length < 2 || name.length > 200) {
      errors.name = "Product name must be between 2 and 200 characters.";
    }

    if (description.length < 10) {
      errors.description = "Description must contain at least 10 characters.";
    }

    if (category.length < 2) {
      errors.category = "Category must contain at least 2 characters.";
    }

    if (!form.price.trim() || !Number.isFinite(price) || price < 0) {
      errors.price = "Enter a valid non-negative product price.";
    }

    if (!form.stock.trim() || !Number.isInteger(stock) || stock < 0) {
      errors.stock = "Stock must be a non-negative whole number.";
    }

    if (form.status !== "active" && form.status !== "draft") {
      errors.status = "Please select a valid product status.";
    }

    const invalidUrls = imageUrls.filter((url) => !isValidImageUrl(url));

    if (invalidUrls.length > 0) {
      errors.images = "Please enter valid HTTP or HTTPS image URLs.";
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setError("Please correct the highlighted fields before saving.");
      return false;
    }

    setError("");
    return true;
  }

  // ==========================================================
  // SAVE PRODUCT
  // ==========================================================

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving || uploading) return;

    setSuccess("");

    if (!validateForm()) return;

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        price: Number(form.price),
        stock: Number(form.stock),
        images: imageUrls,
        featured: form.featured,
        status: form.status,
      };

      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(id)}`,
        {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const data = (await response.json()) as ProductApiResponse;

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Product update failed.");
      }

      setSuccess("Product updated successfully.");

      setOriginalForm(form);

      router.push("/admin/products");
      router.refresh();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Something went wrong while updating."));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================================
  // NAVIGATION
  // ==========================================================

  function handleBack() {
    if (hasChanges) {
      const confirmed = window.confirm(
        "You have unsaved changes. Are you sure you want to leave this page?"
      );

      if (!confirmed) return;
    }

    router.push("/admin/products");
  }

  // ==========================================================
  // LOADING UI
  // ==========================================================

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-[#D4AF37]/20 border-t-[#D4AF37]" />

          <h2 className="font-semibold text-slate-900 dark:text-white">
            Loading Product
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Please wait while we load product details...
          </p>
        </div>
      </div>
    );
  }

  // ==========================================================
  // LOAD ERROR UI
  // ==========================================================

  if (loadFailed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-900/50 dark:bg-[#111111]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-2xl text-red-600 dark:bg-red-950/40">
            !
          </div>

          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Unable to load product
          </h2>

          <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Button
              type="button"
              onClick={() => void loadProduct()}
              className="bg-[#D4AF37] px-5 py-2.5 font-semibold text-black hover:bg-[#B8962E]"
            >
              Try Again
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/admin/products")}
              className="border-slate-300 bg-white px-5 py-2.5 text-slate-800 hover:bg-slate-100 dark:border-[#3A3324] dark:bg-[#111111] dark:text-white dark:hover:bg-[#242019]"
            >
              Back to Products
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================
  // MAIN UI
  // ==========================================================

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-3 py-5 pb-10 sm:px-6 sm:py-8">
      {/* ======================================================
          HEADER
      ====================================================== */}

      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#D4AF37]" />

            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B8962E] dark:text-[#D4AF37]">
              Product Management
            </p>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Edit Product
          </h1>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage product details, pricing, inventory and images.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleBack}
          disabled={saving || uploading}
          className="w-full border-slate-300 bg-white text-slate-800 hover:bg-slate-100 sm:w-auto dark:border-[#3A3324] dark:bg-[#111111] dark:text-white dark:hover:bg-[#242019]"
        >
          ← Back to Products
        </Button>
      </header>

      {/* ======================================================
          PRODUCT OVERVIEW
      ====================================================== */}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#3A3324] dark:bg-[#111111]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Selling Price
          </p>

          <p className="mt-2 truncate text-lg font-bold text-slate-900 dark:text-white">
            {formatCurrency(Number(form.price) || 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#3A3324] dark:bg-[#111111]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Available Stock
          </p>

          <p className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
            {form.stock || "0"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#3A3324] dark:bg-[#111111]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Stock Status
          </p>

          <p
            className={`mt-2 text-sm font-bold ${
              stockStatus === "In stock"
                ? "text-green-600 dark:text-green-400"
                : stockStatus === "Low stock"
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-red-600 dark:text-red-400"
            }`}
          >
            {stockStatus}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#3A3324] dark:bg-[#111111]">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Product Images
          </p>

          <p className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
            {imageUrls.length}
          </p>
        </div>
      </section>

      {/* ======================================================
          FORM
      ====================================================== */}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {/* BASIC INFORMATION */}

        <section className={sectionClass}>
          <SectionHeading
            title="Basic Information"
            description="Enter the main details of your product."
          />

          <div className="space-y-5">
            {/* NAME */}

            <div>
              <label htmlFor="product-name" className={labelClass}>
                Product Name <span className="text-red-500">*</span>
              </label>

              <input
                id="product-name"
                type="text"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                maxLength={200}
                required
                disabled={saving}
                placeholder="Enter product name"
                className={inputClass}
                style={textStyle}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby="name-error"
              />

              <div className="mt-2 flex justify-between gap-2">
                <FieldError>{fieldErrors.name}</FieldError>

                <p className="ml-auto text-xs text-slate-400">
                  {form.name.length}/200
                </p>
              </div>
            </div>

            {/* DESCRIPTION */}

            <div>
              <label htmlFor="product-description" className={labelClass}>
                Description <span className="text-red-500">*</span>
              </label>

              <textarea
                id="product-description"
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                rows={5}
                required
                disabled={saving}
                placeholder="Write a detailed product description..."
                className={`${inputClass} min-h-32 resize-y`}
                style={textStyle}
                aria-invalid={Boolean(fieldErrors.description)}
              />

              <div className="mt-2 flex flex-wrap justify-between gap-2">
                <FieldError>{fieldErrors.description}</FieldError>

                <p className="ml-auto text-xs text-slate-400">
                  {form.description.length} characters
                </p>
              </div>
            </div>

            {/* CATEGORY */}

            <div>
              <label htmlFor="product-category" className={labelClass}>
                Category <span className="text-red-500">*</span>
              </label>

              <input
                id="product-category"
                type="text"
                value={form.category}
                onChange={(event) =>
                  updateField("category", event.target.value)
                }
                required
                disabled={saving}
                placeholder="e.g. Electronics, Fashion, Home & Kitchen"
                className={inputClass}
                style={textStyle}
                aria-invalid={Boolean(fieldErrors.category)}
              />

              <FieldError>{fieldErrors.category}</FieldError>
            </div>
          </div>
        </section>

        {/* PRICING AND INVENTORY */}

        <section className={sectionClass}>
          <SectionHeading
            title="Pricing & Inventory"
            description="Manage your product selling price and available stock."
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="product-price" className={labelClass}>
                Selling Price (₹) <span className="text-red-500">*</span>
              </label>

              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-slate-500">
                  ₹
                </span>

                <input
                  id="product-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(event) => updateField("price", event.target.value)}
                  required
                  disabled={saving}
                  placeholder="0.00"
                  className={`${inputClass} pl-9`}
                  style={textStyle}
                  aria-invalid={Boolean(fieldErrors.price)}
                />
              </div>

              <FieldError>{fieldErrors.price}</FieldError>
            </div>

            <div>
              <label htmlFor="product-stock" className={labelClass}>
                Stock Quantity <span className="text-red-500">*</span>
              </label>

              <input
                id="product-stock"
                type="number"
                min="0"
                step="1"
                value={form.stock}
                onChange={(event) => updateField("stock", event.target.value)}
                required
                disabled={saving}
                placeholder="0"
                className={inputClass}
                style={textStyle}
                aria-invalid={Boolean(fieldErrors.stock)}
              />

              <FieldError>{fieldErrors.stock}</FieldError>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-4 dark:bg-[#D4AF37]/10">
            <p className="text-sm font-semibold text-slate-800 dark:text-white">
              Inventory Information
            </p>

            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Product in-stock availability is synchronized automatically with
              the stock quantity by the existing Product model.
            </p>
          </div>
        </section>

        {/* PRODUCT IMAGES */}

        <section className={sectionClass}>
          <SectionHeading
            title="Product Images"
            description="Manage image URLs and preview your product images."
          />

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="product-images" className={labelClass}>
                Image URLs
              </label>

              <span className="rounded-full bg-[#D4AF37]/10 px-3 py-1 text-xs font-semibold text-[#9A7410] dark:text-[#D4AF37]">
                {imageUrls.length} Images
              </span>
            </div>

            <div className="mb-4 rounded-xl border border-dashed border-[#D4AF37]/50 bg-[#D4AF37]/5 p-4 dark:bg-[#D4AF37]/10">
              <label
                htmlFor="product-image-upload"
                className="mb-2 block text-sm font-bold text-slate-900 dark:text-white"
              >
                Upload Product Images
              </label>

              <input
                id="product-image-upload"
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                multiple
                onChange={handleImageUpload}
                disabled={saving || uploading}
                className="block w-full cursor-pointer text-sm text-slate-700 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#D4AF37] file:px-4 file:py-2.5 file:font-bold file:text-black hover:file:bg-[#B8962E] disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-300"
              />

              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                JPG, PNG, WEBP and GIF supported. Maximum 5 MB per image. You can select multiple images.
              </p>

              {uploading && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-3 flex items-center gap-2 text-sm font-semibold text-[#9A7410] dark:text-[#D4AF37]"
                >
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D4AF37]/30 border-t-[#D4AF37]" />
                  Uploading images to Cloudinary...
                </div>
              )}
            </div>

            <textarea
              id="product-images"
              value={form.images}
              onChange={(event) => updateField("images", event.target.value)}
              rows={5}
              disabled={saving || uploading}
              placeholder={
                "https://example.com/product-image-1.jpg\nhttps://example.com/product-image-2.jpg"
              }
              className={`${inputClass} resize-y`}
              style={textStyle}
              aria-invalid={Boolean(fieldErrors.images)}
            />

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Enter one HTTP or HTTPS image URL per line. The first image will
              be treated as the main image.
            </p>

            <FieldError>{fieldErrors.images}</FieldError>
          </div>

          {invalidImageCount > 0 && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
              {invalidImageCount} invalid image URL(s) found. Please correct
              them before saving.
            </div>
          )}

          {/* IMAGE PREVIEW */}

          {imageUrls.length > 0 && (
            <div className="mt-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Image Preview
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  First image = Main image
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {imageUrls.map((image, index) => (
                  <div
                    key={`${image}-${index}`}
                    className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-[#3A3324] dark:bg-[#0B0B0B]"
                  >
                    <div className="relative aspect-square">
                      {isValidImageUrl(image) ? (
                        <img
                          src={image}
                          alt={`Product image ${index + 1}`}
                          loading="lazy"
                          className="h-full w-full object-contain"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                          <span className="text-2xl text-amber-500">!</span>
                          <span className="mt-2 break-all text-xs text-red-500">
                            Invalid URL
                          </span>
                        </div>
                      )}

                      {index === 0 && (
                        <span className="absolute left-2 top-2 rounded-md bg-[#D4AF37] px-2 py-1 text-[10px] font-bold text-black">
                          MAIN IMAGE
                        </span>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-slate-200 p-2 dark:border-[#3A3324]">
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        Image {index + 1}
                      </p>

                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(index, "up")}
                          disabled={saving || uploading || index === 0}
                          title="Move image up"
                          className="rounded-md border border-slate-200 py-2 text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-30 dark:border-[#3A3324] dark:text-white dark:hover:bg-[#242019]"
                        >
                          ↑
                        </button>

                        <button
                          type="button"
                          onClick={() => moveImage(index, "down")}
                          disabled={saving || uploading || index === imageUrls.length - 1}
                          title="Move image down"
                          className="rounded-md border border-slate-200 py-2 text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-30 dark:border-[#3A3324] dark:text-white dark:hover:bg-[#242019]"
                        >
                          ↓
                        </button>

                        <button
                          type="button"
                          onClick={() => removeImage(index)}
                          disabled={saving || uploading}
                          title="Remove image"
                          className="rounded-md border border-red-200 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {imageUrls.length === 0 && (
            <div className="mt-4 rounded-xl border-2 border-dashed border-slate-300 px-4 py-10 text-center dark:border-[#3A3324]">
              <div className="text-3xl">🖼️</div>

              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-white">
                No product images
              </p>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add image URLs above to see previews.
              </p>
            </div>
          )}
        </section>

        {/* PUBLISH SETTINGS */}

        <section className={sectionClass}>
          <SectionHeading
            title="Publishing Settings"
            description="Control the visibility and featured status of your product."
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {/* STATUS */}

            <div>
              <label htmlFor="product-status" className={labelClass}>
                Product Status
              </label>

              <select
                id="product-status"
                value={form.status}
                onChange={(event) =>
                  updateField(
                    "status",
                    event.target.value as ProductForm["status"]
                  )
                }
                disabled={saving}
                className={inputClass}
                style={textStyle}
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
              </select>

              <FieldError>{fieldErrors.status}</FieldError>

              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Choose whether the product should be active or remain a draft.
              </p>
            </div>

            {/* FEATURED */}

            <div className="flex items-center">
              <label className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-[#D4AF37] dark:border-[#3A3324]">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(event) =>
                    updateField("featured", event.target.checked)
                  }
                  disabled={saving}
                  className="h-5 w-5 shrink-0 accent-[#D4AF37]"
                />

                <span>
                  <span className="block text-sm font-bold text-slate-900 dark:text-white">
                    Featured Product
                  </span>

                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    Display this product in featured sections.
                  </span>
                </span>
              </label>
            </div>
          </div>
        </section>

        {/* FEEDBACK */}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-400"
          >
            <div className="flex items-start gap-2">
              <span className="font-bold">!</span>
              <p>{error}</p>
            </div>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-xl border border-green-300 bg-green-50 p-4 text-sm font-medium text-green-700 dark:border-green-900/50 dark:bg-green-950/20 dark:text-green-400"
          >
            {success}
          </div>
        )}

        {/* ====================================================
            ACTIONS
        ==================================================== */}

        <div className="sticky bottom-0 z-10 -mx-3 border-t border-slate-200 bg-white/95 p-3 backdrop-blur-md dark:border-[#3A3324] dark:bg-[#0B0B0B]/95 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none dark:sm:bg-transparent">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {hasChanges ? (
                <span className="font-semibold text-amber-600 dark:text-[#D4AF37]">
                  ● Unsaved changes
                </span>
              ) : (
                <span>All changes saved</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={saving || uploading}
                className="w-full border-slate-300 bg-white text-slate-800 hover:bg-slate-100 sm:w-auto dark:border-[#3A3324] dark:bg-[#111111] dark:text-white dark:hover:bg-[#242019]"
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={saving || uploading || !hasChanges}
                className="w-full bg-[#D4AF37] font-bold text-black shadow-sm transition hover:bg-[#B8962E] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {saving ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                    Saving...
                  </span>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
