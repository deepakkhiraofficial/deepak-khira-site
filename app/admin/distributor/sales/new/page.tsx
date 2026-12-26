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
  ShoppingCart,
} from "lucide-react";

type Profile = {
  _id: string;
  legalName: string;
  tradeName?: string;
  state?: string;
  stateCode?: string;
  isDefault?: boolean;
  invoiceSettings?: { terms?: string };
};

type Customer = {
  _id: string;
  customerName: string;
  businessName?: string;
  gstin?: string;
  phone?: string;
  email?: string;
  customerType?: string;
  businessProfileId?: string;
  billingAddress?: {
    state?: string;
    stateCode?: string;
    city?: string;
    addressLine1?: string;
  };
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

type OrderItem = {
  productId: string;
  quantity: number;
  discount: number;
};

const money = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const roundMoney = (value: number) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const today = () => {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export default function CreateSalesOrderPage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [businessProfileId, setBusinessProfileId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [orderDate, setOrderDate] = useState(today());
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [items, setItems] = useState<OrderItem[]>([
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
        const [profileResponse, customerResponse, productResponse] =
          await Promise.all([
            fetch("/api/admin/billing/business-profile", {
              credentials: "include",
              cache: "no-store",
            }),
            fetch("/api/admin/billing/customers?limit=100", {
              credentials: "include",
              cache: "no-store",
            }),
            fetch(
              "/api/admin/billing/products?purpose=distributor-sales&limit=100",
              {
                credentials: "include",
                cache: "no-store",
              }
            ),
          ]);

        const [profileData, customerData, productData] = await Promise.all([
          profileResponse.json(),
          customerResponse.json(),
          productResponse.json(),
        ]);

        if (!profileResponse.ok || !profileData.success) {
          throw new Error(
            profileData.message || "Unable to load business profiles."
          );
        }
        if (!customerResponse.ok || !customerData.success) {
          throw new Error(customerData.message || "Unable to load customers.");
        }
        if (!productResponse.ok || !productData.success) {
          throw new Error(productData.message || "Unable to load products.");
        }

        const profileList: Profile[] = Array.isArray(profileData.data)
          ? profileData.data
          : [];

        if (cancelled) return;

        setProfiles(profileList);
        setCustomers(customerData.data?.customers || []);
        setProducts(productData.data?.products || []);

        const defaultProfile =
          profileList.find((profile: Profile) => profile.isDefault) ||
          profileList[0];

        if (defaultProfile) {
          setBusinessProfileId(defaultProfile._id);
          setTerms(defaultProfile.invoiceSettings?.terms || "");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load sales order data."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedProfile = profiles.find(
    (profile) => profile._id === businessProfileId
  );
  const selectedCustomer = customers.find(
    (customer) => customer._id === customerId
  );

  const customerList = customers.filter(
    (customer) => String(customer.businessProfileId || "") === businessProfileId
  );

  const sellerStateCode = String(selectedProfile?.stateCode || "").trim();
  const customerStateCode = String(
    selectedCustomer?.billingAddress?.stateCode || ""
  ).trim();

  const hasValidStateCodes =
    /^[0-9]{2}$/.test(sellerStateCode) && /^[0-9]{2}$/.test(customerStateCode);

  const intraState =
    hasValidStateCodes && sellerStateCode === customerStateCode;

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;

    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(query) ||
        (product.sku || "").toLowerCase().includes(query) ||
        (product.hsnSacCode || "").toLowerCase().includes(query) ||
        (product.size || "").toLowerCase().includes(query)
    );
  }, [products, search]);

  const calculations = useMemo(() => {
    const rows = items.map((item) => {
      const product =
        products.find((entry) => entry._id === item.productId) || null;

      if (!product) {
        return {
          product: null,
          gross: 0,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
        };
      }

      const quantity = Math.max(0, Number(item.quantity) || 0);
      const discount = Math.max(0, Number(item.discount) || 0);
      const rate = Math.max(0, Number(product.sellingPrice) || 0);
      const gstRate = Math.max(0, Number(product.gstRate) || 0);
      const gross = roundMoney(rate * quantity);
      const discountedAmount = Math.max(0, gross - discount);

      let taxable: number;
      let tax: number;

      if (product.taxType === "INCLUSIVE") {
        taxable =
          gstRate === 0
            ? discountedAmount
            : discountedAmount / (1 + gstRate / 100);
        tax = discountedAmount - taxable;
      } else {
        taxable = discountedAmount;
        tax = (taxable * gstRate) / 100;
      }

      taxable = roundMoney(taxable);
      tax = roundMoney(tax);

      const cgst = intraState ? roundMoney(tax / 2) : 0;
      const sgst = intraState ? roundMoney(tax - cgst) : 0;
      const igst = intraState ? 0 : tax;
      const total = roundMoney(taxable + cgst + sgst + igst);

      return {
        product,
        gross,
        taxable,
        cgst,
        sgst,
        igst,
        total,
      };
    });

    const subtotal = roundMoney(rows.reduce((sum, row) => sum + row.gross, 0));
    const totalDiscount = roundMoney(
      items.reduce(
        (sum, item) => sum + Math.max(0, Number(item.discount) || 0),
        0
      )
    );
    const taxableAmount = roundMoney(
      rows.reduce((sum, row) => sum + row.taxable, 0)
    );
    const totalCgst = roundMoney(rows.reduce((sum, row) => sum + row.cgst, 0));
    const totalSgst = roundMoney(rows.reduce((sum, row) => sum + row.sgst, 0));
    const totalIgst = roundMoney(rows.reduce((sum, row) => sum + row.igst, 0));
    const exactTotal = roundMoney(
      taxableAmount + totalCgst + totalSgst + totalIgst
    );
    const grandTotal = Math.round(exactTotal);

    return {
      rows,
      subtotal,
      totalDiscount,
      taxableAmount,
      totalCgst,
      totalSgst,
      totalIgst,
      roundOff: roundMoney(grandTotal - exactTotal),
      grandTotal,
    };
  }, [items, products, intraState]);

  const updateItem = (
    index: number,
    field: keyof OrderItem,
    value: string | number
  ) => {
    setItems((previous) =>
      previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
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
    setItems((previous) =>
      previous.filter((_, itemIndex) => itemIndex !== index)
    );
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!businessProfileId || !selectedProfile) {
      setError("Please select a business profile.");
      return;
    }

    if (!customerId || !selectedCustomer) {
      setError("Please select a customer.");
      return;
    }

    if (!hasValidStateCodes) {
      setError(
        "Seller and customer state codes are required. Please check the business profile and customer's billing address."
      );
      return;
    }

    if (!orderDate) {
      setError("Please select an order date.");
      return;
    }

    if (expectedDeliveryDate && expectedDeliveryDate < orderDate) {
      setError("Expected delivery date cannot be before order date.");
      return;
    }

    if (items.length === 0 || items.some((item) => !item.productId)) {
      setError("Select a product for every row.");
      return;
    }

    if (
      items.some(
        (item) =>
          !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0
      )
    ) {
      setError("Quantity must be greater than zero.");
      return;
    }

    if (
      items.some(
        (item) =>
          !Number.isFinite(Number(item.discount)) || Number(item.discount) < 0
      )
    ) {
      setError("Discount must be a valid non-negative amount.");
      return;
    }

    const exceedsGross = items.some((item, index) => {
      const row = calculations.rows[index];
      return !row.product || Number(item.discount) > row.gross;
    });

    if (exceedsGross) {
      setError("Discount cannot exceed the product's gross amount.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/distributor/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          businessProfileId,
          customerId,
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || null,
          notes,
          terms,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: Number(item.quantity),
            discount: roundMoney(Number(item.discount)),
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to create sales order.");
      }

      alert(
        `Draft Sales Order ${result.data.orderNumber} created successfully!`
      );
      router.push(`/admin/distributor/sales/${result.data._id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create sales order."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-2 text-slate-500">
        <RefreshCw className="animate-spin" size={18} />
        Loading sales order data...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/distributor/sales"
          className="rounded-xl border border-slate-200 bg-white p-2 transition hover:bg-slate-50"
          aria-label="Back to sales orders"
        >
          <ArrowLeft size={19} />
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Distributor / Sales Orders
          </p>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Create Sales Order
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Prepare a draft order for a registered or unregistered customer.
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
            Order Information
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Business Profile">
              <select
                required
                value={businessProfileId}
                onChange={(event) => {
                  const nextProfileId = event.target.value;
                  const profile = profiles.find(
                    (entry) => entry._id === nextProfileId
                  );
                  setBusinessProfileId(nextProfileId);
                  setCustomerId("");
                  setItems([{ productId: "", quantity: 1, discount: 0 }]);
                  setTerms(profile?.invoiceSettings?.terms || "");
                }}
                className="field"
              >
                <option value="">Select Business</option>
                {profiles.map((profile) => (
                  <option key={profile._id} value={profile._id}>
                    {profile.tradeName || profile.legalName}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Customer">
              <select
                required
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                className="field"
                disabled={!businessProfileId}
              >
                <option value="">Select Customer</option>
                {customerList.map((customer) => (
                  <option key={customer._id} value={customer._id}>
                    {customer.customerName}
                    {customer.businessName ? ` — ${customer.businessName}` : ""}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Order Date">
              <input
                required
                type="date"
                value={orderDate}
                onChange={(event) => setOrderDate(event.target.value)}
                className="field"
              />
            </Field>

            <Field label="Expected Delivery Date">
              <input
                type="date"
                min={orderDate}
                value={expectedDeliveryDate}
                onChange={(event) =>
                  setExpectedDeliveryDate(event.target.value)
                }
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
                <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">
                  {selectedCustomer.customerType === "UNREGISTERED"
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
                {[selectedCustomer.phone, selectedCustomer.email]
                  .filter(Boolean)
                  .join(" • ") || "Contact details not available"}
              </p>
              <p className="mt-1 text-slate-500">
                Place of Supply: {selectedCustomer.billingAddress?.state || "—"}
                {customerStateCode ? ` (${customerStateCode})` : ""}
              </p>
              <p className="mt-1 text-slate-500">
                Seller State Code: {sellerStateCode || "Missing"}
              </p>
              {hasValidStateCodes ? (
                <p className="mt-2 font-semibold text-blue-600">
                  {intraState
                    ? "Intra-State Supply (CGST + SGST)"
                    : "Inter-State Supply (IGST)"}
                </p>
              ) : (
                <p className="mt-2 font-medium text-amber-700">
                  State codes are required by the Sales Order API for GST
                  calculation.
                </p>
              )}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 font-bold text-slate-900">
                <ShoppingCart size={18} className="text-blue-600" />
                Sales Order Items
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Select products from your Billing Product catalogue.
              </p>
            </div>
            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700"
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
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search product name, SKU, weight..."
                className="field pl-10"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">HSN/SAC</th>
                  <th className="px-4 py-3">Weight</th>
                  <th className="px-4 py-3">MRP</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">GST</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, index) => {
                  const calculation = calculations.rows[index];
                  const product = calculation.product;

                  return (
                    <tr key={index}>
                      <td className="min-w-[230px] px-4 py-3">
                        <select
                          required
                          value={item.productId}
                          onChange={(event) =>
                            updateItem(index, "productId", event.target.value)
                          }
                          className="field"
                        >
                          <option value="">Select Product</option>
                          {filteredProducts.map((entry) => (
                            <option key={entry._id} value={entry._id}>
                              {entry.name} — ₹{money(entry.sellingPrice)}
                            </option>
                          ))}
                        </select>
                        {product && (
                          <p className="mt-1 text-xs text-slate-400">
                            {product.sku || "No SKU"} • {product.taxType} •{" "}
                            {product.productType || "GOODS"}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {product?.hsnSacCode || "—"}
                      </td>
                      <td className="px-4 py-3">{product?.size || "—"}</td>
                      <td className="px-4 py-3">₹{money(product?.mrp || 0)}</td>
                      <td className="px-4 py-3 font-semibold">
                        ₹{money(product?.sellingPrice || 0)}
                      </td>
                      <td className="w-28 px-4 py-3">
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={item.quantity}
                          onChange={(event) =>
                            updateItem(
                              index,
                              "quantity",
                              Number(event.target.value)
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
                          onChange={(event) =>
                            updateItem(
                              index,
                              "discount",
                              Number(event.target.value)
                            )
                          }
                          className="field"
                        />
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {product ? `${product.gstRate || 0}%` : "—"}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800">
                        ₹{money(calculation.total)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={items.length === 1}
                          onClick={() => removeItem(index)}
                          aria-label={`Remove item ${index + 1}`}
                          className="rounded-lg p-2 text-red-500 transition hover:bg-red-50 disabled:opacity-30"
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
              No active billing products found. Add products before creating a
              sales order.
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
              Order Summary
            </h2>
            <TotalRow label="Subtotal" value={calculations.subtotal} />
            <TotalRow label="Discount" value={calculations.totalDiscount} />
            <TotalRow
              label="Taxable Amount"
              value={calculations.taxableAmount}
            />
            {intraState ? (
              <>
                <TotalRow label="CGST" value={calculations.totalCgst} />
                <TotalRow label="SGST" value={calculations.totalSgst} />
              </>
            ) : (
              <TotalRow label="IGST" value={calculations.totalIgst} />
            )}
            <TotalRow label="Round Off" value={calculations.roundOff} />
            <div className="mt-4 flex justify-between gap-4 border-t border-slate-200 pt-4">
              <span className="font-bold text-slate-900">Grand Total</span>
              <span className="text-2xl font-extrabold text-blue-700">
                ₹{money(calculations.grandTotal)}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Final tax and amount are recalculated and validated by the server
              when you save the draft.
            </p>
          </div>
        </section>

        <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2">
          <Field label="Notes">
            <textarea
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Additional order notes..."
              className="field"
            />
          </Field>
          <Field label="Terms & Conditions">
            <textarea
              rows={4}
              value={terms}
              onChange={(event) => setTerms(event.target.value)}
              placeholder="Order terms and conditions..."
              className="field"
            />
          </Field>
        </section>

        <div className="flex flex-wrap justify-end gap-3">
          <Link
            href="/admin/distributor/sales"
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={
              saving ||
              products.length === 0 ||
              !businessProfileId ||
              !customerId ||
              !hasValidStateCodes
            }
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <RefreshCw size={17} className="animate-spin" />
            ) : (
              <Save size={17} />
            )}
            {saving ? "Saving Draft..." : "Save Draft Sales Order"}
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
