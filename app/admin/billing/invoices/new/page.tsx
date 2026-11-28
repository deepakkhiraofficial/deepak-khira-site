"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  Search,
  FileText,
  Calculator,
} from "lucide-react";
import Link from "next/link";

type Profile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  state?: string;
  stateCode?: string;
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  gstin?: string;
  phone: string;
  customerType: string;
  billingAddress?: {
    state?: string;
    stateCode?: string;
    city?: string;
  };
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  hsnSacCode?: string;
  sellingPrice: number;
  gstRate: number;
  taxType: "EXCLUSIVE" | "INCLUSIVE";
  unit?: string;
  productType?: "GOODS" | "SERVICE";
};

type InvoiceItem = {
  productId: string;
  quantity: number;
  discount: number;
};

const money = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function CreateInvoicePage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [businessProfileId, setBusinessProfileId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(
    new Date().toLocaleDateString("en-CA")
  );
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<InvoiceItem[]>([
    { productId: "", quantity: 1, discount: 0 },
  ]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadData() {
      try {
        const [profileRes, customerRes, productRes] = await Promise.all([
          fetch("/api/admin/billing/business-profile", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/admin/billing/customers?limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/admin/billing/products?limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
        ]);

        const [profileData, customerData, productData] = await Promise.all([
          profileRes.json(),
          customerRes.json(),
          productRes.json(),
        ]);

        if (!profileRes.ok || !profileData.success) {
          throw new Error(profileData.message || "Unable to load profiles.");
        }

        if (!customerRes.ok || !customerData.success) {
          throw new Error(customerData.message || "Unable to load customers.");
        }

        if (!productRes.ok || !productData.success) {
          throw new Error(productData.message || "Unable to load products.");
        }

        const profileList = Array.isArray(profileData.data)
          ? profileData.data
          : [];

        const customerList = customerData.data?.customers || [];
        const productList = productData.data?.products || [];

        setProfiles(profileList);
        setCustomers(customerList);
        setProducts(productList);

        const defaultProfile =
          profileList.find((p: any) => p.isDefault) || profileList[0];

        if (defaultProfile) {
          setBusinessProfileId(defaultProfile._id);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load invoice data."
        );
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  const selectedProfile = profiles.find((p) => p._id === businessProfileId);

  const selectedCustomer = customers.find((c) => c._id === customerId);

  const intraState =
    !!selectedProfile?.stateCode &&
    !!selectedCustomer?.billingAddress?.stateCode &&
    selectedProfile.stateCode === selectedCustomer.billingAddress.stateCode;

  const filteredProducts = products.filter((product) => {
    const value = search.toLowerCase();
    return (
      product.name.toLowerCase().includes(value) ||
      (product.sku || "").toLowerCase().includes(value) ||
      (product.hsnSacCode || "").toLowerCase().includes(value)
    );
  });

  const calculations = useMemo(() => {
    const rows = items.map((item) => {
      const product = products.find((p) => p._id === item.productId);

      if (!product) {
        return {
          product: null,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
        };
      }

      const quantity = Math.max(0, Number(item.quantity) || 0);
      const discount = Math.max(0, Number(item.discount) || 0);
      const rate = Number(product.sellingPrice) || 0;
      const gst = Number(product.gstRate) || 0;
      const gross = rate * quantity;

      const taxable =
        product.taxType === "INCLUSIVE"
          ? (gross - discount) / (1 + gst / 100)
          : gross - discount;

      const tax = (taxable * gst) / 100;

      const cgst = intraState ? tax / 2 : 0;
      const sgst = intraState ? tax / 2 : 0;
      const igst = intraState ? 0 : tax;

      return {
        product,
        taxable,
        cgst,
        sgst,
        igst,
        total: taxable + cgst + sgst + igst,
      };
    });

    const subtotal = rows.reduce((sum, row, index) => {
      const item = items[index];
      const product = products.find((p) => p._id === item.productId);
      return sum + (product ? product.sellingPrice * item.quantity : 0);
    }, 0);

    const discount = items.reduce(
      (sum, item) => sum + Math.max(0, Number(item.discount) || 0),
      0
    );

    const taxable = rows.reduce((sum, row) => sum + row.taxable, 0);
    const cgst = rows.reduce((sum, row) => sum + row.cgst, 0);
    const sgst = rows.reduce((sum, row) => sum + row.sgst, 0);
    const igst = rows.reduce((sum, row) => sum + row.igst, 0);

    const exactTotal = taxable + cgst + sgst + igst;
    const grandTotal = Math.round(exactTotal);

    return {
      rows,
      subtotal,
      discount,
      taxable,
      cgst,
      sgst,
      igst,
      roundOff: grandTotal - exactTotal,
      grandTotal,
    };
  }, [items, products, intraState]);

  const updateItem = (
    index: number,
    field: keyof InvoiceItem,
    value: string | number
  ) => {
    setItems((previous) =>
      previous.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  const addItem = () => {
    setItems((previous) => [
      ...previous,
      { productId: "", quantity: 1, discount: 0 },
    ]);
  };

  const removeItem = (index: number) => {
    setItems((previous) => previous.filter((_, i) => i !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!businessProfileId) {
      setError("Please select a business profile.");
      return;
    }

    if (!customerId) {
      setError("Please select a customer.");
      return;
    }

    if (items.some((item) => !item.productId || item.quantity <= 0)) {
      setError("Select a product and valid quantity for every row.");
      return;
    }

    if (items.some((item) => item.discount < 0)) {
      setError("Discount cannot be negative.");
      return;
    }

    if (
      items.some((item, index) => {
        const row = calculations.rows[index];
        const gross = row.product
          ? row.product.sellingPrice * item.quantity
          : 0;
        return item.discount > gross;
      })
    ) {
      setError("Discount cannot exceed the product amount.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/billing/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessProfileId,
          customerId,
          invoiceDate,
          dueDate,
          notes,
          items,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create invoice.");
      }

      alert(`Draft Invoice ${result.data.invoiceNumber} created successfully!`);

      router.push(`/admin/billing/invoices/${result.data._id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create invoice."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-slate-500">
        <RefreshCw className="animate-spin" size={18} />
        Loading invoice data...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/billing/invoices"
          className="rounded-xl border border-slate-200 bg-white p-2"
        >
          <ArrowLeft size={19} />
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            GST Billing / Invoices
          </p>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Create GST Invoice
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create a new draft tax invoice.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Invoice Details */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-5 flex items-center gap-2 font-bold text-slate-900">
            <FileText size={19} className="text-blue-600" />
            Invoice Information
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Business Profile">
              <select
                required
                value={businessProfileId}
                onChange={(e) => {
                  setBusinessProfileId(e.target.value);
                  setCustomerId("");
                  setItems([{ productId: "", quantity: 1, discount: 0 }]);
                }}
                className="field"
              >
                <option value="">Select Business</option>
                {profiles.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.tradeName || p.legalName}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Customer">
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="field"
              >
                <option value="">Select Customer</option>
                {customers
                  .filter(
                    (c: any) =>
                      String(c.businessProfileId) === businessProfileId
                  )
                  .map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.customerName} {c.gstin ? `(${c.gstin})` : ""}
                    </option>
                  ))}
              </select>
            </Field>

            <Field label="Invoice Date">
              <input
                required
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="field"
              />
            </Field>

            <Field label="Due Date">
              <input
                type="date"
                min={invoiceDate}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="field"
              />
            </Field>
          </div>

          {selectedCustomer && (
            <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm">
              <p className="font-semibold text-slate-800">
                {selectedCustomer.customerName}
              </p>
              <p className="mt-1 text-slate-500">
                {selectedCustomer.phone}{" "}
                {selectedCustomer.gstin ? `• ${selectedCustomer.gstin}` : ""}
              </p>
              <p className="mt-1 text-slate-500">
                Place of Supply: {selectedCustomer.billingAddress?.state || "—"}
              </p>
              <p className="mt-1 font-semibold text-blue-600">
                {intraState
                  ? "Intra-State Supply (CGST + SGST)"
                  : "Inter-State Supply (IGST)"}
              </p>
            </div>
          )}
        </section>

        {/* Product Items */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-900">Invoice Items</h2>
              <p className="mt-1 text-xs text-slate-500">
                Select products from your Billing Product catalogue.
              </p>
            </div>

            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Plus size={17} />
              Add Item
            </button>
          </div>

          <div className="border-b border-slate-100 p-4">
            <div className="relative max-w-sm">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products..."
                className="field pl-10"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">HSN/SAC</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">GST</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {items.map((item, index) => {
                  const calculation = calculations.rows[index];
                  const product = calculation.product;

                  const availableProducts = products.filter((p) => {
                    const q = search.toLowerCase();
                    return (
                      p.name.toLowerCase().includes(q) ||
                      (p.sku || "").toLowerCase().includes(q) ||
                      (p.hsnSacCode || "").toLowerCase().includes(q)
                    );
                  });

                  return (
                    <tr key={index}>
                      <td className="min-w-[220px] px-4 py-3">
                        <select
                          required
                          value={item.productId}
                          onChange={(e) =>
                            updateItem(index, "productId", e.target.value)
                          }
                          className="field"
                        >
                          <option value="">Select Product</option>
                          {availableProducts.map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.name} — ₹{p.sellingPrice}
                            </option>
                          ))}
                        </select>
                        {product && (
                          <p className="mt-1 text-xs text-slate-400">
                            {product.sku || "No SKU"} • {product.taxType}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {product?.hsnSacCode || "—"}
                      </td>

                      <td className="px-4 py-3 font-semibold">
                        ₹{money(product?.sellingPrice || 0)}
                      </td>

                      <td className="w-24 px-4 py-3">
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "quantity",
                              Number(e.target.value)
                            )
                          }
                          className="field"
                        />
                      </td>

                      <td className="w-28 px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.discount}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "discount",
                              Number(e.target.value)
                            )
                          }
                          className="field"
                        />
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {product?.gstRate ?? 0}%
                      </td>

                      <td className="px-4 py-3 font-bold text-slate-800">
                        ₹{money(calculation.total)}
                      </td>

                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={items.length === 1}
                          onClick={() => removeItem(index)}
                          className="rounded-lg p-2 text-red-500 hover:bg-red-50 disabled:opacity-30"
                        >
                          <Trash2 size={17} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {products.length === 0 && (
            <p className="p-5 text-sm text-amber-700">
              No active billing products found. Add products before creating an
              invoice.
            </p>
          )}

          {filteredProducts.length === 0 && search && (
            <p className="px-5 pb-4 text-xs text-slate-500">
              No products match your search.
            </p>
          )}
        </section>

        {/* Totals */}
        <section className="flex justify-end">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
              <Calculator size={19} className="text-blue-600" />
              Invoice Summary
            </h2>

            <TotalRow label="Subtotal" value={calculations.subtotal} />
            <TotalRow label="Discount" value={calculations.discount} />
            <TotalRow label="Taxable Amount" value={calculations.taxable} />

            {intraState ? (
              <>
                <TotalRow label="CGST" value={calculations.cgst} />
                <TotalRow label="SGST" value={calculations.sgst} />
              </>
            ) : (
              <TotalRow label="IGST" value={calculations.igst} />
            )}

            <TotalRow label="Round Off" value={calculations.roundOff} />

            <div className="mt-4 flex justify-between border-t border-slate-200 pt-4">
              <span className="font-bold text-slate-900">Grand Total</span>
              <span className="text-2xl font-extrabold text-blue-700">
                ₹{money(calculations.grandTotal)}
              </span>
            </div>
          </div>
        </section>

        {/* Notes */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <Field label="Notes">
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional invoice notes..."
              className="field"
            />
          </Field>
        </section>

        <div className="flex flex-wrap justify-end gap-3">
          <Link
            href="/admin/billing/invoices"
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-600"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving || products.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Saving Invoice..." : "Save Draft Invoice"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-800">₹{money(value)}</span>
    </div>
  );
}
