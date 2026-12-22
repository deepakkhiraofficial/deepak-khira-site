"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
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
  businessProfileId?: string;
  billingAddress?: { state?: string; stateCode?: string; city?: string };
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  hsnSacCode?: string;
  size?: string;
  mrp?: number;
  sellingPrice: number;
  gstRate: number;
  taxType: "EXCLUSIVE" | "INCLUSIVE";
  unit?: string;
  productType?: "GOODS" | "SERVICE";
};

type InvoiceItem = { productId: string; quantity: number; discount: number };

const money = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const roundMoney = (value: number) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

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
    let cancelled = false;
    async function loadData() {
      try {
        const [pr, cr, prodR] = await Promise.all([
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
        const [pd, cd, prodD] = await Promise.all([
          pr.json(),
          cr.json(),
          prodR.json(),
        ]);
        if (!pr.ok || !pd.success)
          throw new Error(pd.message || "Unable to load profiles.");
        if (!cr.ok || !cd.success)
          throw new Error(cd.message || "Unable to load customers.");
        if (!prodR.ok || !prodD.success)
          throw new Error(prodD.message || "Unable to load products.");

        const profileList: Profile[] = Array.isArray(pd.data) ? pd.data : [];
        if (cancelled) return;
        setProfiles(profileList);
        setCustomers(cd.data?.customers || []);
        setProducts(prodD.data?.products || []);
        const defaultProfile =
          profileList.find((p: any) => p.isDefault) || profileList[0];
        if (defaultProfile) setBusinessProfileId(defaultProfile._id);
      } catch (err) {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Unable to load invoice data."
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProfile = profiles.find((p) => p._id === businessProfileId);
  const selectedCustomer = customers.find((c) => c._id === customerId);
  const isUnregistered = selectedCustomer?.customerType === "UNREGISTERED";
  const intraState =
    !!selectedProfile?.stateCode &&
    !!selectedCustomer?.billingAddress?.stateCode &&
    selectedProfile.stateCode === selectedCustomer.billingAddress.stateCode;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku || "").toLowerCase().includes(q) ||
        (p.hsnSacCode || "").toLowerCase().includes(q) ||
        (p.size || "").toLowerCase().includes(q)
    );
  }, [products, search]);

  const calculations = useMemo(() => {
    const rows = items.map((item) => {
      const product = products.find((p) => p._id === item.productId) || null;
      if (!product)
        return {
          product: null,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
          displayedRate: 0,
        };

      const qty = Math.max(0, Number(item.quantity) || 0);
      const discount = Math.max(0, Number(item.discount) || 0);
      const rate = Math.max(0, Number(product.sellingPrice) || 0);
      const gst = Math.max(0, Number(product.gstRate) || 0);
      const factor = 1 + gst / 100;
      const gross = rate * qty;
      let taxable: number;

      if (isUnregistered) {
        // Unregistered UI discount is GST-inclusive. API discount for an
        // EXCLUSIVE product is converted to pre-tax value during submission.
        taxable =
          product.taxType === "EXCLUSIVE"
            ? gross - discount / factor
            : (gross - discount) / factor;
      } else {
        taxable =
          product.taxType === "INCLUSIVE"
            ? (gross - discount) / factor
            : gross - discount;
      }

      const tax = (taxable * gst) / 100;
      const cgst = intraState ? tax / 2 : 0;
      const sgst = intraState ? tax / 2 : 0;
      const igst = intraState ? 0 : tax;
      const total = taxable + tax;
      const displayedRate =
        isUnregistered && product.taxType === "EXCLUSIVE"
          ? rate * factor
          : rate;

      return {
        product,
        taxable: roundMoney(taxable),
        cgst: roundMoney(cgst),
        sgst: roundMoney(sgst),
        igst: roundMoney(igst),
        total: roundMoney(total),
        displayedRate: roundMoney(displayedRate),
      };
    });

    const subtotal = roundMoney(
      rows.reduce(
        (sum, row, i) =>
          sum +
          (row.product ? row.product.sellingPrice * items[i].quantity : 0),
        0
      )
    );
    const discount = roundMoney(
      items.reduce(
        (sum, item) => sum + Math.max(0, Number(item.discount) || 0),
        0
      )
    );
    const taxable = roundMoney(rows.reduce((sum, row) => sum + row.taxable, 0));
    const cgst = roundMoney(rows.reduce((sum, row) => sum + row.cgst, 0));
    const sgst = roundMoney(rows.reduce((sum, row) => sum + row.sgst, 0));
    const igst = roundMoney(rows.reduce((sum, row) => sum + row.igst, 0));
    const exactTotal = rows.reduce((sum, row) => sum + row.total, 0);
    const grandTotal = Math.round(exactTotal);
    return {
      rows,
      subtotal,
      discount,
      taxable,
      cgst,
      sgst,
      igst,
      roundOff: roundMoney(grandTotal - exactTotal),
      grandTotal,
    };
  }, [items, products, intraState, isUnregistered]);

  const updateItem = (
    index: number,
    field: keyof InvoiceItem,
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };
  const addItem = () =>
    setItems((prev) => [...prev, { productId: "", quantity: 1, discount: 0 }]);
  const removeItem = (index: number) =>
    setItems((prev) => prev.filter((_, i) => i !== index));

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    if (!businessProfileId)
      return setError("Please select a business profile.");
    if (!customerId || !selectedCustomer)
      return setError("Please select a customer.");
    if (items.some((item) => !item.productId))
      return setError("Select a product for every row.");
    if (
      items.some(
        (item) => !Number.isFinite(Number(item.quantity)) || item.quantity <= 0
      )
    )
      return setError("Quantity must be greater than zero.");
    if (
      items.some(
        (item) => !Number.isFinite(Number(item.discount)) || item.discount < 0
      )
    )
      return setError("Discount must be a valid non-negative amount.");

    const exceedsGross = items.some((item, i) => {
      const p = calculations.rows[i].product;
      if (!p) return true;
      const factor = 1 + Math.max(0, Number(p.gstRate) || 0) / 100;
      const gross =
        p.sellingPrice *
        item.quantity *
        (isUnregistered && p.taxType === "EXCLUSIVE" ? factor : 1);
      return item.discount > gross;
    });
    if (exceedsGross)
      return setError("Discount cannot exceed the product's gross amount.");

    setSaving(true);
    try {
      // Server calculateItem expects an EXCLUSIVE product discount before GST.
      // Convert the unregistered customer's inclusive discount to that basis.
      const apiItems = items.map((item) => {
        const p = products.find((product) => product._id === item.productId);
        if (!isUnregistered || !p || p.taxType !== "EXCLUSIVE") return item;
        const factor = 1 + Math.max(0, Number(p.gstRate) || 0) / 100;
        return {
          ...item,
          discount: roundMoney(Number(item.discount) / factor),
        };
      });

      const response = await fetch("/api/admin/billing/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessProfileId,
          customerId,
          invoiceDate,
          dueDate: dueDate || null,
          notes,
          items: apiItems,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success)
        throw new Error(result.message || "Unable to create invoice.");
      alert(`Draft Invoice ${result.data.invoiceNumber} created successfully!`);
      router.push(`/admin/distributor/invoices/${result.data._id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create invoice."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-slate-500">
        <RefreshCw className="animate-spin" size={18} /> Loading invoice data...
      </div>
    );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/distributor/invoices"
          className="rounded-xl border border-slate-200 bg-white p-2"
        >
          <ArrowLeft size={19} />
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Billing / Invoices
          </p>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Create Invoice
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create a draft invoice for a registered or unregistered customer.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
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
                    (c) =>
                      String(c.businessProfileId || "") === businessProfileId
                  )
                  .map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.customerName}
                      {c.customerType !== "UNREGISTERED" && c.gstin
                        ? ` (${c.gstin})`
                        : ""}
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
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-slate-800">
                  {selectedCustomer.customerName}
                </p>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isUnregistered ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-800"}`}
                >
                  {isUnregistered
                    ? "Unregistered Customer"
                    : "Registered Customer"}
                </span>
              </div>
              {selectedCustomer.businessName && (
                <p className="mt-1 text-slate-600">
                  {selectedCustomer.businessName}
                </p>
              )}
              <p className="mt-1 text-slate-500">
                {selectedCustomer.phone}
                {!isUnregistered && selectedCustomer.gstin
                  ? ` • ${selectedCustomer.gstin}`
                  : ""}
              </p>
              <p className="mt-1 text-slate-500">
                Place of Supply: {selectedCustomer.billingAddress?.state || "—"}
              </p>
              {!isUnregistered && (
                <p className="mt-1 font-semibold text-blue-600">
                  {intraState
                    ? "Intra-State Supply (CGST + SGST)"
                    : "Inter-State Supply (IGST)"}
                </p>
              )}
              {isUnregistered && (
                <p className="mt-1 text-xs text-slate-500">
                  Displayed rates include applicable GST. Tax details remain in
                  invoice records.
                </p>
              )}
            </div>
          )}
        </section>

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
                placeholder="Search product name, SKU, weight..."
                className="field pl-10"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  {!isUnregistered && <th className="px-4 py-3">HSN/SAC</th>}
                  <th className="px-4 py-3">Weight</th>
                  <th className="px-4 py-3">MRP</th>
                  <th className="px-4 py-3">
                    {isUnregistered ? "Rate (Incl. GST)" : "Rate"}
                  </th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">
                    {isUnregistered ? "Discount (Incl. GST)" : "Discount"}
                  </th>
                  {!isUnregistered && <th className="px-4 py-3">GST</th>}
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, index) => {
                  const calc = calculations.rows[index];
                  const product = calc.product;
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
                          {filteredProducts.map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.name} — ₹{money(p.sellingPrice)}
                            </option>
                          ))}
                        </select>
                        {product && (
                          <p className="mt-1 text-xs text-slate-400">
                            {product.sku || "No SKU"} • {product.taxType}
                          </p>
                        )}
                      </td>
                      {!isUnregistered && (
                        <td className="px-4 py-3 text-slate-600">
                          {product?.hsnSacCode || "—"}
                        </td>
                      )}
                      <td className="px-4 py-3">{product?.size || "—"}</td>
                      <td className="px-4 py-3">₹{money(product?.mrp || 0)}</td>
                      <td className="px-4 py-3 font-semibold">
                        ₹{money(calc.displayedRate)}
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
                      <td className="w-36 px-4 py-3">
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
                      {!isUnregistered && (
                        <td className="px-4 py-3 text-slate-600">
                          {product?.gstRate ?? 0}%
                        </td>
                      )}
                      <td className="px-4 py-3 font-bold text-slate-800">
                        ₹{money(calc.total)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={items.length === 1}
                          onClick={() => removeItem(index)}
                          aria-label={`Remove item ${index + 1}`}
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
          {products.length > 0 && filteredProducts.length === 0 && search && (
            <p className="px-5 pb-4 text-xs text-slate-500">
              No products match your search.
            </p>
          )}
        </section>

        <section className="flex justify-end">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 font-bold text-slate-900">
              <Calculator size={19} className="text-blue-600" />
              Invoice Summary
            </h2>
            {!isUnregistered && (
              <>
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
              </>
            )}
            <div className="mt-4 flex justify-between border-t border-slate-200 pt-4">
              <span className="font-bold text-slate-900">
                {isUnregistered ? "Final Payable Amount" : "Grand Total"}
              </span>
              <span className="text-2xl font-extrabold text-blue-700">
                ₹{money(calculations.grandTotal)}
              </span>
            </div>
            {isUnregistered && (
              <p className="mt-2 text-xs text-slate-500">
                Final amount includes applicable GST. Tax details are retained
                in invoice records.
              </p>
            )}
          </div>
        </section>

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
            href="/admin/distributor/invoices"
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-600"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={
              saving ||
              products.length === 0 ||
              !businessProfileId ||
              !customerId
            }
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
