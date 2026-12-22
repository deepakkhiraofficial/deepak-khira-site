"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save, Package, Loader2 } from "lucide-react";

type BusinessProfile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  gstin: string;
};


const initialForm = {
  businessProfileId: "",
  name: "",
  brand: "",
  sku: "",
  barcode: "",
  description: "",
  productType: "GOODS",
  hsnSacCode: "",
  category: "",
  size: "",
  unit: "PCS",
  manufacturer: "",
  countryOfOrigin: "India",
  gstRate: "18",
  mrp: "",
  purchasePrice: "",
  sellingPrice: "",
  taxType: "EXCLUSIVE",
  openingStock: "0",
  minimumStockLevel: "0",
  lowStockAlertEnabled: "true",
  tags: "",
};


export default function NewBillingProductPage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const fetchProfiles = async () => {
      try {
        const response = await fetch("/api/admin/billing/business-profile");
        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Profiles load nahi hue");
        }

        const list = Array.isArray(result.data)
          ? result.data
          : result.data?.profiles || [];

        setProfiles(list);

        const defaultProfile =
          list.find((profile: any) => profile.isDefault) || list[0];

        if (defaultProfile) {
          setForm((prev) => ({
            ...prev,
            businessProfileId: defaultProfile._id,
          }));
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Business profiles load nahi hue"
        );
      } finally {
        setProfilesLoading(false);
      }
    };

    fetchProfiles();
  }, []);

  const updateField = (field: keyof typeof initialForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!form.businessProfileId) {
      setError("Please select a Business Profile.");
      return;
    }

    if (!form.name.trim()) {
      setError("Product name required hai.");
      return;
    }

    if (form.brand.trim().length > 100) {
      setError("Brand name maximum 100 characters ka hona chahiye.");
      return;
    }

    if (!/^\d{4,8}$/.test(form.hsnSacCode)) {
      setError("HSN/SAC Code 4 se 8 digits ka hona chahiye.");
      return;
    }

    if (form.productType === "SERVICE" && !/^\d{6}$/.test(form.hsnSacCode)) {
      setError("Service ke liye 6-digit SAC Code enter karein.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/admin/billing/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({
          ...form,
          brand: form.brand.trim(),
          gstRate: Number(form.gstRate),
          mrp: Number(form.mrp || 0),
          purchasePrice: Number(form.purchasePrice || 0),
          sellingPrice: Number(form.sellingPrice || 0),
          openingStock: Number(form.openingStock || 0),
          minimumStockLevel: Number(form.minimumStockLevel || 0),
          lowStockAlertEnabled: form.lowStockAlertEnabled === "true",
          tags: form.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Product save nahi hua.");
      }

      setSuccess("Product successfully save ho gaya!");

      setTimeout(() => {
        router.push("/admin/distributor/products");
        router.refresh();
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const fieldClass =
    "mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "text-sm font-medium text-gray-700";

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/distributor/products"
          className="rounded-lg border p-2 hover:bg-gray-50"
        >
          <ArrowLeft size={19} />
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-gray-900">Add New Product</h1>
          <p className="text-sm text-gray-500">
            GST Product & HSN/SAC Management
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

      {profilesLoading ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          <Loader2 className="mx-auto mb-2 animate-spin" />
          Loading Business Profiles...
        </div>
      ) : profiles.length === 0 ? (
        <div className="rounded-xl border bg-white p-6 text-center">
          <p className="font-medium text-gray-800">
            Business Profile nahi mila.
          </p>
          <Link
            href="/admin/gst/business-profiles"
            className="mt-3 inline-block text-sm text-blue-600 hover:underline"
          >
            Create Business Profile
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 font-semibold text-gray-900">
              <Package size={19} />
              Business & Product Information
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className={labelClass}>Business Profile *</label>
                <select
                  className={fieldClass}
                  value={form.businessProfileId}
                  onChange={(e) =>
                    updateField("businessProfileId", e.target.value)
                  }
                  required
                >
                  <option value="">Select Business Profile</option>
                  {profiles.map((profile) => (
                    <option key={profile._id} value={profile._id}>
                      {profile.tradeName || profile.legalName} — {profile.gstin}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass}>Product Name *</label>
                <input
                  className={fieldClass}
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="e.g. Herbal Shampoo 200ml"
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
                <p className="mt-1 text-xs text-gray-500">
                  Salesman ko assigned brands ke products hi dikhaye jayenge.
                </p>
              </div>

              <div>
                <label className={labelClass}>SKU / Product Code</label>
                <input
                  className={fieldClass}
                  value={form.sku}
                  onChange={(e) => updateField("sku", e.target.value)}
                  placeholder="e.g. KHIRA-SHAMPOO-200"
                />
              </div>

              <div>
                <label className={labelClass}>Barcode</label>
                <input
                  className={fieldClass}
                  value={form.barcode}
                  onChange={(e) =>
                    updateField("barcode", e.target.value.slice(0, 100))
                  }
                  placeholder="Enter product barcode"
                  maxLength={100}
                />
              </div>

              <div>
                <label className={labelClass}>Product Size / Pack Size</label>
                <input
                  className={fieldClass}
                  value={form.size}
                  onChange={(e) =>
                    updateField("size", e.target.value.slice(0, 100))
                  }
                  placeholder="e.g. 100 ml, 200 g, 1 L"
                  maxLength={100}
                />
              </div>

              <div>
                <label className={labelClass}>Manufacturer</label>
                <input
                  className={fieldClass}
                  value={form.manufacturer}
                  onChange={(e) =>
                    updateField("manufacturer", e.target.value.slice(0, 150))
                  }
                  placeholder="Manufacturer name"
                  maxLength={150}
                />
              </div>

              <div>
                <label className={labelClass}>Country of Origin</label>
                <input
                  className={fieldClass}
                  value={form.countryOfOrigin}
                  onChange={(e) =>
                    updateField("countryOfOrigin", e.target.value.slice(0, 100))
                  }
                  placeholder="India"
                  maxLength={100}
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
                  placeholder={
                    form.productType === "SERVICE"
                      ? "6 digit SAC code"
                      : "4 to 8 digit HSN code"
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
                  placeholder="e.g. Cosmetics"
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
                  placeholder="Product description..."
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-gray-900">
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
                placeholder="Enter printed MRP"
              />
              <p className="mt-1 text-xs text-gray-500">
                Printed Maximum Retail Price. Selling price is entered
                separately.
              </p>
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
                  placeholder="0.00"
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
                  placeholder="0.00"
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
                  placeholder="0"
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
                  placeholder="e.g. 10"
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
                  placeholder="Cosmetics, Personal Care, Hair Care"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Enter multiple tags separated by commas.
                </p>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap justify-end gap-3">
            <Link
              href="/admin/distributor/products"
              className="rounded-lg border px-5 py-2.5 text-sm font-medium hover:bg-gray-50"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Save size={17} />
              )}
              {loading ? "Saving..." : "Save Product"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
