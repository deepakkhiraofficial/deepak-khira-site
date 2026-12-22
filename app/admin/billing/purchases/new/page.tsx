"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  RefreshCw,
  Save,
  ShoppingCart,
  AlertCircle,
  Truck,
} from "lucide-react";

type Business = {
  _id: string;
  businessName?: string;
  legalName?: string;
  tradeName?: string;
  name?: string;
  gstin?: string;
  state?: string;
  stateCode?: string | number;
  isActive?: boolean;
};

type Supplier = {
  _id: string;
  supplierName: string;
  companyName?: string;
  gstin?: string;
  state?: string;
  stateCode?: string | number;
  isActive?: boolean;
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  hsnSacCode?: string;
  unit?: string;
  purchasePrice?: number;
  gstRate: number;
  taxType: "INCLUSIVE" | "EXCLUSIVE";
  productType?: string;
  isActive?: boolean;
};

type Line = {
  id: string;
  productId: string;
  quantity: string;
  rate: string;
  discount: string;
};

const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

const newLine = (): Line => ({
  id: `${Date.now()}-${Math.random()}`,
  productId: "",
  quantity: "1",
  rate: "",
  discount: "0",
});

function getList<T>(json: any, keys: string[]): T[] {
  if (Array.isArray(json?.data)) return json.data;

  for (const key of keys) {
    if (Array.isArray(json?.data?.[key])) return json.data[key];
    if (Array.isArray(json?.[key])) return json[key];
  }

  return [];
}

export default function NewPurchasePage() {
  const router = useRouter();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [businessProfileId, setBusinessProfileId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState("");

  const [purchaseDate, setPurchaseDate] = useState(today());
  const [dueDate, setDueDate] = useState("");

  const [otherCharges, setOtherCharges] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "mb-1.5 block text-sm font-medium text-gray-700";

  // LOAD BUSINESS, SUPPLIERS AND PRODUCTS
  const loadOptions = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const responses = await Promise.all([
        fetch("/api/admin/billing/business-profile", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/billing/suppliers?limit=100&page=1", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/admin/billing/products?limit=100&page=1", {
          credentials: "include",
          cache: "no-store",
        }),
      ]);

      const results = await Promise.all(responses.map((r) => r.json()));

      const names = ["Business profiles", "Suppliers", "Products"];

      for (let i = 0; i < results.length; i++) {
        if (!responses[i].ok || !results[i].success) {
          throw new Error(
            results[i].message || `${names[i]} could not be loaded.`
          );
        }
      }

      const businessList = getList<Business>(results[0], [
        "businesses",
        "profiles",
      ]);

      const supplierList = getList<Supplier>(results[1], ["suppliers"]);

      const productList = getList<Product>(results[2], ["products"]);

      const activeBusinesses = businessList.filter((x) => x.isActive !== false);

      setBusinesses(activeBusinesses);

      setSuppliers(supplierList.filter((x) => x.isActive !== false));

      setProducts(
        productList.filter(
          (x) =>
            x.isActive !== false &&
            (!x.productType || x.productType === "GOODS")
        )
      );

      setBusinessProfileId((old) => old || activeBusinesses[0]?._id || "");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load purchase data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  const selectedBusiness = businesses.find((x) => x._id === businessProfileId);

  const selectedSupplier = suppliers.find((x) => x._id === supplierId);

  const intraState =
    !!selectedBusiness?.stateCode &&
    !!selectedSupplier?.stateCode &&
    String(selectedBusiness.stateCode).padStart(2, "0") ===
      String(selectedSupplier.stateCode).padStart(2, "0");

  // GST CALCULATION
  const totals = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxableTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    const rows = lines.map((line) => {
      const product = products.find((p) => p._id === line.productId);

      const quantity = Math.max(0, Number(line.quantity) || 0);
      const rate = Math.max(0, Number(line.rate) || 0);
      const gross = quantity * rate;

      const discount = Math.min(Math.max(0, Number(line.discount) || 0), gross);

      const afterDiscount = gross - discount;
      const gstRate = Number(product?.gstRate) || 0;

      const taxable =
        product?.taxType === "INCLUSIVE"
          ? afterDiscount / (1 + gstRate / 100)
          : afterDiscount;

      const tax = (taxable * gstRate) / 100;

      const cgst = intraState ? tax / 2 : 0;
      const sgst = intraState ? tax - cgst : 0;
      const igst = intraState ? 0 : tax;

      const lineTotal =
        product?.taxType === "INCLUSIVE" ? afterDiscount : taxable + tax;

      subtotal += gross;
      discountTotal += discount;
      taxableTotal += taxable;
      cgstTotal += cgst;
      sgstTotal += sgst;
      igstTotal += igst;

      return {
        id: line.id,
        product,
        quantity,
        rate,
        discount,
        taxable,
        gstRate,
        tax,
        lineTotal,
      };
    });

    const other = Math.max(0, Number(otherCharges) || 0);
    const totalTax = cgstTotal + sgstTotal + igstTotal;

    // Same formula as the existing Purchase POST API.
    const grandTotal = taxableTotal + totalTax + other;

    return {
      rows,
      subtotal,
      discountTotal,
      taxableTotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalTax,
      other,
      grandTotal,
    };
  }, [lines, products, intraState, otherCharges]);

  // UPDATE PRODUCT ROW
  const updateLine = (id: string, patch: Partial<Line>) => {
    setLines((old) =>
      old.map((line) => {
        if (line.id !== id) return line;

        const updated = { ...line, ...patch };

        if (patch.productId) {
          const product = products.find((p) => p._id === patch.productId);

          updated.rate = String(product?.purchasePrice ?? 0);
        }

        return updated;
      })
    );
  };

  const addLine = () => {
    setLines((old) => [...old, newLine()]);
  };

  const removeLine = (id: string) => {
    setLines((old) =>
      old.length === 1 ? old : old.filter((x) => x.id !== id)
    );
  };

  // CREATE PURCHASE DRAFT
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!businessProfileId) {
      setError("Please select a business profile.");
      return;
    }

    if (!supplierId) {
      setError("Please select a supplier.");
      return;
    }

    if (!supplierInvoiceNumber.trim()) {
      setError("Supplier invoice number is required.");
      return;
    }

    if (lines.some((x) => !x.productId)) {
      setError("Please select a product in every row.");
      return;
    }

    if (
      lines.some(
        (x) =>
          !Number.isFinite(Number(x.quantity)) ||
          Number(x.quantity) <= 0 ||
          !Number.isFinite(Number(x.rate)) ||
          Number(x.rate) < 0 ||
          !Number.isFinite(Number(x.discount)) ||
          Number(x.discount) < 0
      )
    ) {
      setError("Please check quantity, rate and discount.");
      return;
    }

    if (
      lines.some(
        (x) => Number(x.discount) > Number(x.quantity) * Number(x.rate)
      )
    ) {
      setError("Discount cannot exceed the item amount.");
      return;
    }

    if (dueDate && dueDate < purchaseDate) {
      setError("Due date cannot be earlier than purchase date.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/billing/purchases", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          businessProfileId,
          supplierId,
          supplierInvoiceNumber: supplierInvoiceNumber.trim(),
          purchaseDate,
          dueDate: dueDate || undefined,
          items: lines.map((line) => ({
            productId: line.productId,
            quantity: Number(line.quantity),
            rate: Number(line.rate),
            discount: Number(line.discount || 0),
          })),
          otherCharges: Number(otherCharges || 0),
          notes: notes.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Purchase creation failed.");
      }

      const created = result.data?.purchase || result.data;

      if (created?._id) {
        router.push(`/admin/distributor/purchases/${created._id}`);
      } else {
        router.push("/admin/distributor/purchases");
      }

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create purchase."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[350px] items-center justify-center gap-3 text-sm text-gray-500">
        <RefreshCw size={22} className="animate-spin text-blue-600" />
        Loading purchase form...
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      {/* HEADER */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/admin/distributor/purchases"
            className="mb-3 inline-flex items-center gap-2 text-sm text-gray-500 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Purchases
          </Link>

          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <ShoppingCart size={24} />
            </div>

            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Create Purchase Bill
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Add supplier invoice and purchase products.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadOptions()}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700"
        >
          <RefreshCw size={16} />
          Reload Data
        </button>
      </header>

      {/* ERROR */}
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {!businesses.length && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active business profile found. Please activate a profile in Billing
          Settings.
        </div>
      )}

      {!suppliers.length && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active suppliers found.{" "}
          <Link
            href="/admin/distributor/suppliers/new"
            className="font-semibold underline"
          >
            Add Supplier
          </Link>
        </div>
      )}

      {!products.length && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          No active goods products found. Add products in Billing Products.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* SUPPLIER DETAILS */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Truck size={19} className="text-blue-600" />
            <h2 className="font-semibold text-gray-900">
              Supplier & Invoice Details
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className={labelClass}>Business Profile *</label>
              <select
                required
                value={businessProfileId}
                onChange={(e) => setBusinessProfileId(e.target.value)}
                className={inputClass}
              >
                <option value="">Select Business</option>
                {businesses.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.businessName ||
                      b.tradeName ||
                      b.legalName ||
                      b.name ||
                      b.gstin ||
                      "Business"}
                  </option>
                ))}
              </select>
              {selectedBusiness?.gstin && (
                <p className="mt-1 text-xs text-gray-500">
                  GSTIN: {selectedBusiness.gstin}
                </p>
              )}
            </div>

            <div>
              <label className={labelClass}>Supplier *</label>
              <select
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className={inputClass}
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.supplierName || s.companyName}
                  </option>
                ))}
              </select>
              {selectedSupplier && (
                <p className="mt-1 text-xs text-gray-500">
                  {selectedSupplier.gstin || "Unregistered"} ·{" "}
                  {selectedSupplier.state || "State not set"}
                </p>
              )}
            </div>

            <div>
              <label className={labelClass}>Supplier Invoice Number *</label>
              <input
                required
                value={supplierInvoiceNumber}
                onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                placeholder="e.g. SUP-INV-1001"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Purchase Date *</label>
              <input
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Due Date</label>
              <input
                type="date"
                min={purchaseDate}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>GST Supply Type</label>
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm font-medium text-gray-700">
                {selectedBusiness && selectedSupplier
                  ? intraState
                    ? "Intra-State · CGST + SGST"
                    : "Inter-State · IGST"
                  : "Select business and supplier"}
              </div>
            </div>
          </div>
        </section>

        {/* PURCHASE ITEMS */}
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold text-gray-900">Purchase Items</h2>
              <p className="mt-1 text-xs text-gray-500">
                GST rate and tax type are taken from Billing Products.
              </p>
            </div>

            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Plus size={16} />
              Add Product
            </button>
          </div>

          <div className="space-y-4 p-5">
            {lines.map((line, index) => {
              const calc = totals.rows.find((x) => x.id === line.id);

              return (
                <div
                  key={line.id}
                  className="rounded-xl border border-gray-200 p-4"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-800">
                      Item {index + 1}
                    </h3>

                    <button
                      type="button"
                      onClick={() => removeLine(line.id)}
                      disabled={lines.length === 1}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-600 disabled:opacity-40"
                    >
                      <Trash2 size={14} />
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div className="sm:col-span-2 lg:col-span-2">
                      <label className={labelClass}>Product *</label>
                      <select
                        required
                        value={line.productId}
                        onChange={(e) =>
                          updateLine(line.id, {
                            productId: e.target.value,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="">Select Product</option>
                        {products.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name}
                            {p.sku ? ` (${p.sku})` : ""}
                          </option>
                        ))}
                      </select>

                      {calc?.product && (
                        <p className="mt-1 text-xs text-gray-500">
                          HSN: {calc.product.hsnSacCode || "-"} · GST:{" "}
                          {calc.gstRate}% · {calc.product.taxType}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className={labelClass}>Quantity *</label>
                      <input
                        type="number"
                        min="0.001"
                        step="0.001"
                        required
                        value={line.quantity}
                        onChange={(e) =>
                          updateLine(line.id, { quantity: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Rate (₹) *</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={line.rate}
                        onChange={(e) =>
                          updateLine(line.id, { rate: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Discount (₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.discount}
                        onChange={(e) =>
                          updateLine(line.id, { discount: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-gray-50 p-3 text-xs sm:grid-cols-4">
                    <div>
                      <span className="text-gray-500">Taxable Value</span>
                      <p className="mt-1 font-semibold">
                        {money(calc?.taxable || 0)}
                      </p>
                    </div>
                    <div>
                      <span className="text-gray-500">
                        {intraState ? "CGST + SGST" : "IGST"}
                      </span>
                      <p className="mt-1 font-semibold">
                        {money(calc?.tax || 0)}
                      </p>
                    </div>
                    <div>
                      <span className="text-gray-500">GST Rate</span>
                      <p className="mt-1 font-semibold">
                        {calc?.gstRate || 0}%
                      </p>
                    </div>
                    <div>
                      <span className="text-gray-500">Line Total</span>
                      <p className="mt-1 font-semibold text-blue-700">
                        {money(calc?.lineTotal || 0)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* OTHER CHARGES AND SUMMARY */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-gray-900">
              Additional Details
            </h2>

            <label className={labelClass}>Other Charges (₹)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={otherCharges}
              onChange={(e) => setOtherCharges(e.target.value)}
              className={inputClass}
            />

            <p className="mt-1 text-xs text-gray-500">
              Current API adds other charges directly without separate GST.
            </p>

            <div className="mt-4">
              <label className={labelClass}>Notes (Optional)</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Purchase remarks..."
                className={inputClass}
              />
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-semibold text-gray-900">
              Purchase Summary
            </h2>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Subtotal</span>
                <span>{money(totals.subtotal)}</span>
              </div>

              <div className="flex justify-between">
                <span className="text-gray-500">Discount</span>
                <span>{money(totals.discountTotal)}</span>
              </div>

              <div className="flex justify-between">
                <span className="text-gray-500">Taxable Value</span>
                <span>{money(totals.taxableTotal)}</span>
              </div>

              {intraState ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-gray-500">CGST</span>
                    <span>{money(totals.cgstTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">SGST</span>
                    <span>{money(totals.sgstTotal)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span className="text-gray-500">IGST</span>
                  <span>{money(totals.igstTotal)}</span>
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-gray-500">Total GST</span>
                <span>{money(totals.totalTax)}</span>
              </div>

              <div className="flex justify-between">
                <span className="text-gray-500">Other Charges</span>
                <span>{money(totals.other)}</span>
              </div>

              <div className="mt-3 flex justify-between border-t border-gray-200 pt-3 text-base font-bold">
                <span>Grand Total</span>
                <span className="text-blue-700">
                  {money(totals.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ACTIONS */}
        <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
          <Link
            href="/admin/distributor/purchases"
            className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-700"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={
              saving ||
              !businesses.length ||
              !suppliers.length ||
              !products.length
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Creating..." : "Save Purchase Draft"}
          </button>
        </div>
      </form>
    </div>
  );
}
