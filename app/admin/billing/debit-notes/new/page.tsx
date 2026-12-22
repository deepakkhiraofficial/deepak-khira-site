"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  FileText,
  Package,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

type InvoiceItem = {
  name: string;
  productId?: string;
  productType?: "GOODS" | "SERVICE";
  hsnSacCode?: string;
  quantity: number;
  unit?: string;
  rate: number;
  discount?: number;
  gstRate: number;
  taxType?: "EXCLUSIVE" | "INCLUSIVE";
};

type Invoice = {
  _id: string;
  invoiceNumber: string;
  invoiceDate: string;
  status: string;
  businessProfileId: string;
  customerId: string;
  customerSnapshot?: {
    customerName?: string;
    businessName?: string;
  };
  supplyType: "INTRA_STATE" | "INTER_STATE";
  grandTotal: number;
  items: InvoiceItem[];
};

type Product = {
  _id: string;
  name: string;
  productType?: "GOODS" | "SERVICE";
  hsnSacCode: string;
  unit: string;
  gstRate: number;
  sellingPrice: number;
  taxType: "EXCLUSIVE" | "INCLUSIVE";
};

type DebitItem = {
  invoiceItemIndex: number | null;
  productId: string;
  name: string;
  productType: "GOODS" | "SERVICE";
  hsnSacCode: string;
  quantity: string;
  unit: string;
  rate: string;
  discount: string;
  gstRate: string;
  taxType: "EXCLUSIVE" | "INCLUSIVE";
};

const GST_RATES = [0, 0.1, 0.25, 3, 5, 12, 18, 28];

const REASONS = [
  ["UNDER_BILLING", "Under Billing"],
  ["PRICE_DIFFERENCE", "Price Difference"],
  ["ADDITIONAL_CHARGES", "Additional Charges"],
  ["FREIGHT_CHARGES", "Freight Charges"],
  ["TAX_ADJUSTMENT", "Tax Adjustment"],
  ["OTHER", "Other"],
];

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value || 0);

const emptyItem = (): DebitItem => ({
  invoiceItemIndex: null,
  productId: "",
  name: "",
  productType: "SERVICE",
  hsnSacCode: "",
  quantity: "1",
  unit: "PCS",
  rate: "0",
  discount: "0",
  gstRate: "18",
  taxType: "EXCLUSIVE",
});

export default function CreateDebitNotePage() {
  const router = useRouter();

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoice, setInvoice] = useState<Invoice | null>(null);

  const [invoiceId, setInvoiceId] = useState("");
  const [productId, setProductId] = useState("");

  const [debitNoteDate, setDebitNoteDate] = useState(today());
  const [reason, setReason] = useState("UNDER_BILLING");
  const [reasonDescription, setReasonDescription] = useState("");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<DebitItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fieldClass =
    "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        setLoading(true);
        setError("");

        const [invoiceResponse, productResponse] = await Promise.all([
          fetch("/api/admin/billing/invoices?page=1&limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/admin/billing/products?page=1&limit=100", {
            credentials: "include",
            cache: "no-store",
          }),
        ]);

        const invoiceResult = await invoiceResponse.json();
        const productResult = await productResponse.json();

        if (!invoiceResponse.ok || !invoiceResult.success) {
          throw new Error(
            invoiceResult.message || "Invoices load nahi ho sake."
          );
        }

        if (!productResponse.ok || !productResult.success) {
          throw new Error(
            productResult.message || "Products load nahi ho sake."
          );
        }

        setInvoices(
          (invoiceResult.data?.invoices || []).filter(
            (item: Invoice) => item.status === "ISSUED"
          )
        );

        setProducts(productResult.data?.products || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Data load nahi hua.");
      } finally {
        setLoading(false);
      }
    };

    loadInitialData();
  }, []);

  const loadInvoice = async (id: string) => {
    setInvoiceId(id);
    setInvoice(null);
    setItems([]);
    setError("");

    if (!id) return;

    try {
      setInvoiceLoading(true);

      const response = await fetch(`/api/admin/billing/invoices/${id}`, {
        credentials: "include",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Invoice load nahi hua.");
      }

      const selectedInvoice = result.data as Invoice;

      if (selectedInvoice.status !== "ISSUED") {
        throw new Error("Debit Note ke liye ISSUED invoice select karein.");
      }

      setInvoice(selectedInvoice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invoice load nahi hua.");
    } finally {
      setInvoiceLoading(false);
    }
  };

  const addInvoiceItem = (item: InvoiceItem, index: number) => {
    if (!invoice) return;

    setItems((previous) => [
      ...previous,
      {
        invoiceItemIndex: index,
        productId: "",
        name: item.name || "",
        productType: item.productType || "GOODS",
        hsnSacCode: item.hsnSacCode || "",
        quantity: String(item.quantity || 1),
        unit: item.unit || "PCS",
        rate: String(item.rate || 0),
        discount: String(item.discount || 0),
        gstRate: String(item.gstRate ?? 18),
        taxType: item.taxType || "EXCLUSIVE",
      },
    ]);
  };

  const addProduct = () => {
    const product = products.find((item) => item._id === productId);

    if (!product) {
      setError("Please select a product.");
      return;
    }

    setItems((previous) => [
      ...previous,
      {
        invoiceItemIndex: null,
        productId: product._id,
        name: product.name,
        productType: product.productType || "GOODS",
        hsnSacCode: product.hsnSacCode || "",
        quantity: "1",
        unit: product.unit || "PCS",
        rate: String(product.sellingPrice || 0),
        discount: "0",
        gstRate: String(product.gstRate ?? 18),
        taxType: product.taxType || "EXCLUSIVE",
      },
    ]);

    setProductId("");
    setError("");
  };

  const addCustomItem = () => {
    setItems((previous) => [...previous, emptyItem()]);
  };

  const updateItem = (index: number, field: keyof DebitItem, value: string) => {
    setItems((previous) =>
      previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  };

  const removeItem = (index: number) => {
    setItems((previous) =>
      previous.filter((_, itemIndex) => itemIndex !== index)
    );
  };

  const calculations = useMemo(() => {
    const rows = items.map((item) => {
      const quantity = Number(item.quantity) || 0;
      const rate = Number(item.rate) || 0;
      const discount = Number(item.discount) || 0;
      const gstRate = Number(item.gstRate) || 0;

      const subtotal = quantity * rate;
      const afterDiscount = Math.max(0, subtotal - discount);

      const taxable =
        item.taxType === "INCLUSIVE"
          ? afterDiscount / (1 + gstRate / 100)
          : afterDiscount;

      const tax = afterDiscount - taxable;

      const cgst = invoice?.supplyType === "INTRA_STATE" ? tax / 2 : 0;

      const sgst = invoice?.supplyType === "INTRA_STATE" ? tax - cgst : 0;

      const igst = invoice?.supplyType === "INTER_STATE" ? tax : 0;

      return {
        subtotal,
        discount,
        taxable,
        cgst,
        sgst,
        igst,
        total: taxable + cgst + sgst + igst,
      };
    });

    const subtotal = rows.reduce((sum, row) => sum + row.subtotal, 0);
    const discount = rows.reduce((sum, row) => sum + row.discount, 0);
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
      exactTotal,
      grandTotal,
      roundOff: grandTotal - exactTotal,
    };
  }, [items, invoice]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!invoiceId || !invoice) {
      setError("Please select an invoice.");
      return;
    }

    if (!debitNoteDate) {
      setError("Debit Note date required hai.");
      return;
    }

    if (reason === "OTHER" && !reasonDescription.trim()) {
      setError("Other reason ke liye description required hai.");
      return;
    }

    if (items.length === 0) {
      setError("Kam se kam ek item add karein.");
      return;
    }

    for (const item of items) {
      if (!item.name.trim()) {
        setError("Item name required hai.");
        return;
      }

      if (
        !Number.isFinite(Number(item.quantity)) ||
        Number(item.quantity) <= 0 ||
        !Number.isFinite(Number(item.rate)) ||
        Number(item.rate) < 0 ||
        !Number.isFinite(Number(item.discount)) ||
        Number(item.discount) < 0 ||
        Number(item.discount) > Number(item.quantity) * Number(item.rate)
      ) {
        setError(`Quantity, rate ya discount check karein: ${item.name}`);
        return;
      }

      if (!GST_RATES.includes(Number(item.gstRate))) {
        setError(`Invalid GST rate: ${item.name}`);
        return;
      }

      if (item.productType === "GOODS" && !item.hsnSacCode.trim()) {
        setError(`Goods item ke liye HSN code required hai: ${item.name}`);
        return;
      }

      if (item.productType === "SERVICE" && !item.hsnSacCode.trim()) {
        setError(`Service item ke liye SAC code required hai: ${item.name}`);
        return;
      }
    }

    const payload = {
      invoiceId,
      debitNoteDate,
      reason,
      reasonDescription: reasonDescription.trim(),
      notes: notes.trim(),
      items: items.map((item) => ({
        invoiceItemIndex: item.invoiceItemIndex,
        productId: item.productId || undefined,
        name: item.name.trim(),
        productType: item.productType,
        hsnSacCode: item.hsnSacCode.trim(),
        quantity: Number(item.quantity),
        unit: item.unit.trim() || "PCS",
        rate: Number(item.rate),
        discount: Number(item.discount),
        gstRate: Number(item.gstRate),
        taxType: item.taxType,
      })),
    };

    try {
      setSaving(true);

      const response = await fetch("/api/admin/billing/debit-notes", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Debit Note save nahi hua.");
      }

      setSuccess("Debit Note draft successfully created.");

      const createdId = result.data?.debitNote?._id || result.data?._id;

      setTimeout(() => {
        if (createdId) {
          router.push(`/admin/distributor/debit-notes/${createdId}`);
        } else {
          router.push("/admin/distributor/debit-notes");
        }

        router.refresh();
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="animate-spin" size={20} />
        Loading Debit Note Form...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-10">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/admin/distributor/debit-notes"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Debit Notes
          </Link>

          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            GST Billing / Debit Notes
          </p>

          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Create Debit Note
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Create a debit note against an issued invoice.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700">
          <FileText size={18} />
          New Draft
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-700">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-5 text-lg font-bold text-slate-900">
            1. Invoice & Debit Note Details
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className={labelClass}>Select Original Invoice *</label>
              <select
                className={fieldClass}
                value={invoiceId}
                onChange={(e) => loadInvoice(e.target.value)}
                required
              >
                <option value="">Select an issued invoice</option>
                {invoices.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.invoiceNumber} —{" "}
                    {item.customerSnapshot?.businessName ||
                      item.customerSnapshot?.customerName ||
                      "Customer"}{" "}
                    — {money(item.grandTotal)}
                  </option>
                ))}
              </select>

              {invoices.length === 0 && (
                <p className="mt-2 text-xs text-amber-600">
                  No issued invoices available.
                </p>
              )}
            </div>

            <div>
              <label className={labelClass}>Debit Note Date *</label>
              <input
                type="date"
                className={fieldClass}
                value={debitNoteDate}
                max={today()}
                onChange={(e) => setDebitNoteDate(e.target.value)}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Reason *</label>
              <select
                className={fieldClass}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {REASONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {reason === "OTHER" && (
              <div>
                <label className={labelClass}>Reason Description *</label>
                <input
                  className={fieldClass}
                  value={reasonDescription}
                  onChange={(e) => setReasonDescription(e.target.value)}
                  placeholder="Enter reason"
                  required
                />
              </div>
            )}
          </div>

          {invoiceLoading && (
            <p className="mt-4 text-sm text-blue-600">
              Loading invoice details...
            </p>
          )}

          {invoice && (
            <div className="mt-5 grid gap-4 rounded-xl border border-blue-100 bg-blue-50/60 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Invoice Number</p>
                <p className="mt-1 font-bold text-slate-900">
                  {invoice.invoiceNumber}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Customer</p>
                <p className="mt-1 font-bold text-slate-900">
                  {invoice.customerSnapshot?.businessName ||
                    invoice.customerSnapshot?.customerName ||
                    "Customer"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Original Invoice Total</p>
                <p className="mt-1 font-bold text-slate-900">
                  {money(invoice.grandTotal)}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Supply Type</p>
                <p className="mt-1 font-semibold text-slate-800">
                  {invoice.supplyType === "INTRA_STATE"
                    ? "Intra-State (CGST + SGST)"
                    : "Inter-State (IGST)"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Invoice Date</p>
                <p className="mt-1 font-semibold text-slate-800">
                  {new Date(invoice.invoiceDate).toLocaleDateString("en-IN")}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">Invoice Status</p>
                <span className="mt-1 inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">
                  {invoice.status}
                </span>
              </div>
            </div>
          )}
        </section>

        {invoice && (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    2. Add Items & Charges
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Original invoice items, products or additional charges.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addCustomItem}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-50"
                >
                  <Plus size={17} />
                  Custom Charge
                </button>
              </div>

              <div className="mb-5 rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center gap-2 font-semibold text-slate-800">
                  <FileText size={17} />
                  Original Invoice Items
                </div>

                <div className="space-y-2">
                  {invoice.items?.map((item, index) => (
                    <div
                      key={index}
                      className="flex flex-col justify-between gap-2 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Qty: {item.quantity} {item.unit || "PCS"} · Rate:{" "}
                          {money(item.rate)} · GST: {item.gstRate}%
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => addInvoiceItem(item, index)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
                      >
                        <Plus size={14} />
                        Add Item
                      </button>
                    </div>
                  ))}

                  {(!invoice.items || invoice.items.length === 0) && (
                    <p className="text-sm text-slate-500">
                      No invoice items found.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center gap-2 font-semibold text-slate-800">
                  <Package size={17} />
                  Add Existing Product
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <select
                    className={fieldClass}
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                  >
                    <option value="">Select product</option>
                    {products.map((product) => (
                      <option key={product._id} value={product._id}>
                        {product.name} — {money(product.sellingPrice)}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={addProduct}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                  >
                    <Plus size={17} />
                    Add Product
                  </button>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                {items.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <p className="font-bold text-slate-800">
                        Item {index + 1}
                        {item.invoiceItemIndex !== null && (
                          <span className="ml-2 text-xs font-medium text-blue-600">
                            Original Invoice Item
                          </span>
                        )}
                      </p>

                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                        aria-label="Remove item"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Item Name *</label>
                        <input
                          className={fieldClass}
                          value={item.name}
                          onChange={(e) =>
                            updateItem(index, "name", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Product Type</label>
                        <select
                          className={fieldClass}
                          value={item.productType}
                          onChange={(e) =>
                            updateItem(index, "productType", e.target.value)
                          }
                        >
                          <option value="GOODS">Goods</option>
                          <option value="SERVICE">Service</option>
                        </select>
                      </div>

                      <div>
                        <label className={labelClass}>HSN / SAC *</label>
                        <input
                          className={fieldClass}
                          value={item.hsnSacCode}
                          onChange={(e) =>
                            updateItem(index, "hsnSacCode", e.target.value)
                          }
                          placeholder="HSN / SAC code"
                          required
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Quantity *</label>
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          className={fieldClass}
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(index, "quantity", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Unit</label>
                        <input
                          className={fieldClass}
                          value={item.unit}
                          onChange={(e) =>
                            updateItem(index, "unit", e.target.value)
                          }
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Rate *</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={fieldClass}
                          value={item.rate}
                          onChange={(e) =>
                            updateItem(index, "rate", e.target.value)
                          }
                          required
                        />
                      </div>

                      <div>
                        <label className={labelClass}>Discount (₹)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className={fieldClass}
                          value={item.discount}
                          onChange={(e) =>
                            updateItem(index, "discount", e.target.value)
                          }
                        />
                      </div>

                      <div>
                        <label className={labelClass}>GST Rate</label>
                        <select
                          className={fieldClass}
                          value={item.gstRate}
                          onChange={(e) =>
                            updateItem(index, "gstRate", e.target.value)
                          }
                        >
                          {GST_RATES.map((rate) => (
                            <option key={rate} value={rate}>
                              {rate}%
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className={labelClass}>Tax Type</label>
                        <select
                          className={fieldClass}
                          value={item.taxType}
                          onChange={(e) =>
                            updateItem(index, "taxType", e.target.value)
                          }
                        >
                          <option value="EXCLUSIVE">Tax Exclusive</option>
                          <option value="INCLUSIVE">Tax Inclusive</option>
                        </select>
                      </div>
                    </div>

                    <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Preview Total</span>
                        <strong className="text-slate-900">
                          {money(calculations.rows?.[index]?.total || 0)}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}

                {items.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
                    No items added. Select an invoice item, product or custom
                    charge.
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-5 text-lg font-bold text-slate-900">
                3. Debit Note Summary
              </h2>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Subtotal</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {money(calculations.subtotal)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Total Discount</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {money(calculations.discount)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Taxable Amount</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {money(calculations.taxable)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">CGST</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {money(calculations.cgst)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">SGST</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {money(calculations.sgst)}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">IGST</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {money(calculations.igst)}
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-blue-50 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-blue-700">
                      Grand Total (Preview)
                    </p>
                    <p className="mt-1 text-xs text-blue-600">
                      Round Off: {money(calculations.roundOff)}
                    </p>
                  </div>

                  <p className="text-2xl font-extrabold text-blue-800">
                    {money(calculations.grandTotal)}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <label className={labelClass}>Additional Notes</label>
                <textarea
                  rows={3}
                  className={fieldClass}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter additional notes..."
                />
              </div>
            </section>

            <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
              <Link
                href="/admin/distributor/debit-notes"
                className="rounded-xl border border-slate-300 px-6 py-3 text-center text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </Link>

              <button
                type="submit"
                disabled={saving || items.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-7 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <RefreshCw className="animate-spin" size={17} />
                ) : (
                  <Save size={17} />
                )}
                {saving ? "Saving..." : "Save Debit Note Draft"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
