"use client";

import { useEffect, useState, FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Loader2, Package } from "lucide-react";
type ProductForm = {
  name: string;
  brand: string;
  sku: string;
  barcode: string;
  size: string;
  manufacturer: string;
  countryOfOrigin: string;
  description: string;
  productType: string;
  hsnSacCode: string;
  category: string;
  unit: string;
  gstRate: string;
  mrp: string;
  purchasePrice: string;
  sellingPrice: string;
  taxType: string;
  openingStock: string;
  minimumStockLevel: string;
  lowStockAlertEnabled: string;
  tags: string;
};

const initialForm: ProductForm = {
  name: "",
  brand: "",
  sku: "",
  barcode: "",
  size: "",
  manufacturer: "",
  countryOfOrigin: "India",
  description: "",
  productType: "GOODS",
  hsnSacCode: "",
  category: "",
  unit: "PCS",
  gstRate: "18",
  mrp: "0",
  purchasePrice: "0",
  sellingPrice: "0",
  taxType: "EXCLUSIVE",
  openingStock: "0",
  minimumStockLevel: "0",
  lowStockAlertEnabled: "true",
  tags: "",
};

export default function EditBillingProductPage() {
  const params = useParams();
  const router = useRouter();

  const productId = params.id as string;

  const [form, setForm] = useState<ProductForm>(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!productId) return;

    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `/api/admin/billing/products/${productId}`,
          {
            credentials: "include",
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Product load nahi hua.");
        }

        const product = result.data;

        setForm({
          name: product.name || "",
          brand: product.brand || "",
          sku: product.sku || "",
          barcode: product.barcode || "",
          size: product.size || "",
          manufacturer: product.manufacturer || "",
          countryOfOrigin: product.countryOfOrigin || "India",
          description: product.description || "",
          productType: product.productType || "GOODS",
          hsnSacCode: product.hsnSacCode || "",
          category: product.category || "",
          unit: product.unit || "PCS",
          gstRate: String(product.gstRate ?? 18),
          mrp: String(product.mrp ?? 0),
          purchasePrice: String(product.purchasePrice ?? 0),
          sellingPrice: String(product.sellingPrice ?? 0),
          taxType: product.taxType || "EXCLUSIVE",
          openingStock: String(product.openingStock ?? 0),
          minimumStockLevel: String(product.minimumStockLevel ?? 0),
          lowStockAlertEnabled: String(product.lowStockAlertEnabled ?? true),
          tags: Array.isArray(product.tags) ? product.tags.join(", ") : "",
        });

      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load product."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [productId]);

  const updateField = (field: keyof ProductForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError("Product name is required.");
      return;
    }

    if (form.brand.trim().length > 100) {
      setError("Brand name cannot exceed 100 characters.");
      return;
    }

    if (!/^\d{4,8}$/.test(form.hsnSacCode)) {
      setError("HSN/SAC code must contain 4 to 8 digits.");
      return;
    }

    if (form.productType === "SERVICE" && !/^\d{6}$/.test(form.hsnSacCode)) {
      setError("Service ke liye 6-digit SAC code required hai.");
      return;
    }

    const numbers = [
      form.mrp,
      form.purchasePrice,
      form.sellingPrice,
      form.openingStock,
      form.minimumStockLevel,
    ];

    if (
      numbers.some(
        (value) =>
          value.trim() === "" ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0
      )
    ) {
      setError("Prices and stock must be valid non-negative numbers.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`/api/admin/billing/products/${productId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          name: form.name.trim(),
          brand: form.brand.trim(),
          sku: form.sku.trim(),
          barcode: form.barcode.trim(),
          size: form.size.trim(),
          manufacturer: form.manufacturer.trim(),
          countryOfOrigin: form.countryOfOrigin.trim(),

          gstRate: Number(form.gstRate),
          mrp: Number(form.mrp),
          purchasePrice: Number(form.purchasePrice),
          sellingPrice: Number(form.sellingPrice),
          openingStock: Number(form.openingStock),
          minimumStockLevel: Number(form.minimumStockLevel),

          lowStockAlertEnabled: form.lowStockAlertEnabled === "true",

          tags: form.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Product update nahi hua.");
      }

      setSuccess("Product updated successfully!");

      setTimeout(() => {
        router.push("/admin/distributor/products");
        router.refresh();
      }, 700);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update product."
      );
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "text-sm font-medium text-slate-700";

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 size={20} className="animate-spin" />
        Loading product details...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/distributor/products"
          className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"
        >
          <ArrowLeft size={19} />
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">Edit Product</h1>
          <p className="text-sm text-slate-500">
            Update Brand, GST, HSN/SAC and product details.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-5 flex items-center gap-2 font-semibold text-slate-900">
            <Package size={19} />
            Product Information
          </h2>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass}>Product Name *</label>
              <input
                className={fieldClass}
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Brand Name</label>
              <input
                className={fieldClass}
                value={form.brand}
                onChange={(e) =>
                  updateField("brand", e.target.value.slice(0, 100))
                }
                placeholder="e.g. Nature's Essence"
                maxLength={100}
              />
              <p className="mt-1 text-xs text-slate-500">
                Maximum 100 characters. Brand optional hai.
              </p>
            </div>

            <div>
              <label className={labelClass}>SKU / Product Code</label>
              <input
                className={fieldClass}
                value={form.sku}
                onChange={(e) => updateField("sku", e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass}>Barcode / EAN</label>
              <input
                className={fieldClass}
                value={form.barcode}
                onChange={(e) => updateField("barcode", e.target.value)}
                placeholder="Enter barcode"
              />
            </div>

            <div>
              <label className={labelClass}>Size / Variant</label>
              <input
                className={fieldClass}
                value={form.size}
                onChange={(e) => updateField("size", e.target.value)}
                placeholder="e.g. 100ml, 500g, Large"
              />
            </div>

            <div>
              <label className={labelClass}>Manufacturer</label>
              <input
                className={fieldClass}
                value={form.manufacturer}
                onChange={(e) => updateField("manufacturer", e.target.value)}
                placeholder="Manufacturer name"
              />
            </div>

            <div>
              <label className={labelClass}>Country of Origin</label>
              <input
                className={fieldClass}
                value={form.countryOfOrigin}
                onChange={(e) => updateField("countryOfOrigin", e.target.value)}
                placeholder="India"
              />
            </div>

            <div>
              <label className={labelClass}>Product Type *</label>
              <select
                className={fieldClass}
                value={form.productType}
                onChange={(e) => {
                  const productType = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    productType,
                    hsnSacCode: "",
                    unit: productType === "SERVICE" ? "SERVICE" : "PCS",
                  }));
                }}
              >
                <option value="GOODS">Goods</option>
                <option value="SERVICE">Services</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>
                {form.productType === "SERVICE" ? "SAC Code *" : "HSN Code *"}
              </label>
              <input
                className={fieldClass}
                value={form.hsnSacCode}
                onChange={(e) =>
                  updateField(
                    "hsnSacCode",
                    e.target.value.replace(/\D/g, "").slice(0, 8)
                  )
                }
                inputMode="numeric"
                required
              />
            </div>

            <div>
              <label className={labelClass}>Category</label>
              <input
                className={fieldClass}
                value={form.category}
                onChange={(e) => updateField("category", e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass}>Unit</label>
              <select
                className={fieldClass}
                value={form.unit}
                onChange={(e) => updateField("unit", e.target.value)}
              >
                <option value="PCS">Pieces (PCS)</option>
                <option value="BOX">Box</option>
                <option value="KG">Kilogram (KG)</option>
                <option value="GM">Gram (GM)</option>
                <option value="LTR">Litre (LTR)</option>
                <option value="ML">Millilitre (ML)</option>
                <option value="MTR">Metre (MTR)</option>
                <option value="SET">Set</option>
                <option value="SERVICE">Service</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Description</label>
              <textarea
                className={fieldClass}
                rows={3}
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-5 font-semibold text-slate-900">
            GST & Pricing Details
          </h2>

          <div>
            <label className={labelClass}>MRP (₹)</label>
            <input
              className={fieldClass}
              type="number"
              min="0"
              step="0.01"
              value={form.mrp}
              onChange={(e) => updateField("mrp", e.target.value)}
              placeholder="Maximum Retail Price"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass}>GST Rate *</label>
              <select
                className={fieldClass}
                value={form.gstRate}
                onChange={(e) => updateField("gstRate", e.target.value)}
              >
                <option value="0">0%</option>
                <option value="0.1">0.1%</option>
                <option value="0.25">0.25%</option>
                <option value="3">3%</option>
                <option value="5">5%</option>
                <option value="12">12%</option>
                <option value="18">18%</option>
                <option value="28">28%</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Tax Type *</label>
              <select
                className={fieldClass}
                value={form.taxType}
                onChange={(e) => updateField("taxType", e.target.value)}
              >
                <option value="EXCLUSIVE">Tax Exclusive</option>
                <option value="INCLUSIVE">Tax Inclusive</option>
              </select>
            </div>

            <div>
              <label className={labelClass}>Purchase Price (₹)</label>
              <input
                className={fieldClass}
                type="number"
                min="0"
                step="0.01"
                value={form.purchasePrice}
                onChange={(e) => updateField("purchasePrice", e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass}>Selling Price (₹) *</label>
              <input
                className={fieldClass}
                type="number"
                min="0"
                step="0.01"
                value={form.sellingPrice}
                onChange={(e) => updateField("sellingPrice", e.target.value)}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Opening Stock</label>
              <input
                className={fieldClass}
                type="number"
                min="0"
                step="0.001"
                value={form.openingStock}
                onChange={(e) => updateField("openingStock", e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass}>Minimum Stock Alert Level</label>
              <input
                className={fieldClass}
                type="number"
                min="0"
                step="0.001"
                value={form.minimumStockLevel}
                onChange={(e) =>
                  updateField("minimumStockLevel", e.target.value)
                }
              />
            </div>

            <div>
              <label className={labelClass}>Low Stock Alert</label>
              <select
                className={fieldClass}
                value={form.lowStockAlertEnabled}
                onChange={(e) =>
                  updateField("lowStockAlertEnabled", e.target.value)
                }
              >
                <option value="true">Enabled</option>
                <option value="false">Disabled</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Product Tags</label>
              <input
                className={fieldClass}
                value={form.tags}
                onChange={(e) => updateField("tags", e.target.value)}
                placeholder="Cosmetics, Face Wash, Herbal"
              />
              <p className="mt-1 text-xs text-slate-500">
                Multiple tags comma se separate karein.
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap justify-end gap-3">
          <Link
            href="/admin/distributor/products"
            className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium hover:bg-slate-50"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Updating..." : "Update Product"}
          </button>
        </div>
      </form>
    </div>
  );
}
