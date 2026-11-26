"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  Plus,
  Trash2,
  Save,
  FileText,
  ShoppingBag,
  MapPin,
} from "lucide-react";

import CustomerSelector from "./CustomerSelector";
import InvoicePreview from "./InvoicePreview";

interface Line {
  productId: string;
  productName: string;
  hsnCode: string;
  quantity: number;
  rate: number;
  gstRate: number;
  discount: number;
}

interface StateOption {
  name: string;
  code: string;
}

const INDIAN_STATES: StateOption[] = [
  { name: "Jammu and Kashmir", code: "01" },
  { name: "Himachal Pradesh", code: "02" },
  { name: "Punjab", code: "03" },
  { name: "Chandigarh", code: "04" },
  { name: "Uttarakhand", code: "05" },
  { name: "Haryana", code: "06" },
  { name: "Delhi", code: "07" },
  { name: "Rajasthan", code: "08" },
  { name: "Uttar Pradesh", code: "09" },
  { name: "Bihar", code: "10" },
  { name: "Sikkim", code: "11" },
  { name: "Arunachal Pradesh", code: "12" },
  { name: "Nagaland", code: "13" },
  { name: "Manipur", code: "14" },
  { name: "Mizoram", code: "15" },
  { name: "Tripura", code: "16" },
  { name: "Meghalaya", code: "17" },
  { name: "Assam", code: "18" },
  { name: "West Bengal", code: "19" },
  { name: "Jharkhand", code: "20" },
  { name: "Odisha", code: "21" },
  { name: "Chhattisgarh", code: "22" },
  { name: "Madhya Pradesh", code: "23" },
  { name: "Gujarat", code: "24" },
  { name: "Dadra and Nagar Haveli and Daman and Diu", code: "26" },
  { name: "Maharashtra", code: "27" },
  { name: "Andhra Pradesh", code: "37" },
  { name: "Karnataka", code: "29" },
  { name: "Goa", code: "30" },
  { name: "Lakshadweep", code: "31" },
  { name: "Kerala", code: "32" },
  { name: "Tamil Nadu", code: "33" },
  { name: "Puducherry", code: "34" },
  { name: "Andaman and Nicobar Islands", code: "35" },
  { name: "Telangana", code: "36" },
  { name: "Ladakh", code: "38" },
  { name: "Other Territory", code: "97" },
];

const SALE_CHANNELS = [
  { label: "Manual Sale", value: "MANUAL" },
  { label: "Retail Sale", value: "RETAIL" },
  { label: "Wholesale Sale", value: "WHOLESALE" },
  { label: "Online Sale", value: "ONLINE" },
];

const newLine = (): Line => ({
  productId: "",
  productName: "",
  hsnCode: "",
  quantity: 1,
  rate: 0,
  gstRate: 18,
  discount: 0,
});

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const labelClass = "block text-sm font-medium text-slate-700";

export default function InvoiceForm() {
  const router = useRouter();

  // ---------------------------------------
  // FORM STATES
  // ---------------------------------------

  const [customerId, setCustomerId] = useState("");
  const [businessProfileId, setBusinessProfileId] = useState("");

  const [saleChannel, setSaleChannel] = useState("MANUAL");

  const [invoiceDate, setInvoiceDate] = useState(() => {
    const date = new Date();
    const localDate = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000
    );
    return localDate.toISOString().slice(0, 10);
  });

  const [dueDate, setDueDate] = useState("");

  const [placeOfSupplyState, setPlaceOfSupplyState] =
    useState("Madhya Pradesh");

  const [lines, setLines] = useState<Line[]>([newLine()]);

  const [notes, setNotes] = useState("");
  const [termsAndConditions, setTermsAndConditions] = useState("");

  const [saving, setSaving] = useState(false);

  // ---------------------------------------
  // STATE CODE
  // ---------------------------------------

  const selectedState = INDIAN_STATES.find(
    (state) => state.name === placeOfSupplyState
  );

  const placeOfSupplyStateCode = selectedState?.code || "";

  // ---------------------------------------
  // INVOICE PREVIEW
  // ---------------------------------------

  const preview = useMemo(() => {
    return lines.map((line) => {
      const gross = line.quantity * line.rate;

      const taxable = Math.max(0, gross - line.discount);

      const tax = (taxable * line.gstRate) / 100;

      return {
        productName: line.productName || "New Product",
        taxable,
        tax,
        total: taxable + tax,
      };
    });
  }, [lines]);

  const previewTotals = useMemo(() => {
    return preview.reduce(
      (acc, item) => ({
        taxable: acc.taxable + item.taxable,
        tax: acc.tax + item.tax,
        total: acc.total + item.total,
      }),
      {
        taxable: 0,
        tax: 0,
        total: 0,
      }
    );
  }, [preview]);

  // ---------------------------------------
  // UPDATE PRODUCT LINE
  // ---------------------------------------

  function updateLine(index: number, patch: Partial<Line>) {
    setLines((old) =>
      old.map((line, i) => (i === index ? { ...line, ...patch } : line))
    );
  }

  function addLine() {
    setLines((old) => [...old, newLine()]);
  }

  function removeLine(index: number) {
    if (lines.length === 1) {
      toast.error("At least one product is required");
      return;
    }

    setLines((old) => old.filter((_, i) => i !== index));
  }

  // ---------------------------------------
  // FORM SUBMIT
  // ---------------------------------------

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (saving) return;

    if (!businessProfileId.trim()) {
      toast.error("Business Profile ID is required");
      return;
    }

    if (!customerId) {
      toast.error("Please select a customer");
      return;
    }

    if (!saleChannel) {
      toast.error("Please select sale channel");
      return;
    }

    if (!invoiceDate) {
      toast.error("Invoice date is required");
      return;
    }

    if (!placeOfSupplyStateCode) {
      toast.error("Please select a valid place of supply");
      return;
    }

    if (dueDate && dueDate < invoiceDate) {
      toast.error("Due date cannot be before invoice date");
      return;
    }

    if (lines.length === 0) {
      toast.error("At least one product is required");
      return;
    }

    const invalidLine = lines.some((line) => {
      return (
        !line.productId.trim() ||
        !Number.isFinite(line.quantity) ||
        line.quantity <= 0 ||
        !Number.isFinite(line.rate) ||
        line.rate < 0 ||
        !Number.isFinite(line.discount) ||
        line.discount < 0 ||
        line.discount > line.quantity * line.rate
      );
    });

    if (invalidLine) {
      toast.error("Please check all product details");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        businessProfileId: businessProfileId.trim(),

        customerId,

        saleChannel,

        invoiceDate,

        ...(dueDate ? { dueDate } : {}),

        placeOfSupplyState,

        placeOfSupplyStateCode,

        roundOffMode: "NONE",

        notes: notes.trim(),

        termsAndConditions: termsAndConditions.trim(),

        items: lines.map((line) => ({
          productId: line.productId.trim(),
          quantity: Number(line.quantity),
          rate: Number(line.rate),
          discount: Number(line.discount),
          priceIncludesGST: false,
        })),
      };

      const response = await fetch("/api/invoices", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        credentials: "include",

        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Invoice creation failed");
      }

      const invoice = data.invoice || data.data || data;

      const invoiceId = invoice._id || invoice.id;

      if (!invoiceId) {
        throw new Error("Invoice created, but invoice ID was not returned");
      }

      toast.success("Draft invoice created successfully!");

      router.push(`/dashboard/billing/${invoiceId}`);

      router.refresh();
    } catch (error) {
      console.error("INVOICE CREATE ERROR:", error);

      toast.error(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  }

  // ---------------------------------------
  // UI
  // ---------------------------------------

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]"
    >
      <div className="min-w-0 space-y-6">
        {/* INVOICE INFORMATION */}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
              <FileText size={21} />
            </div>

            <div>
              <h2 className="font-semibold text-slate-900">
                Invoice Information
              </h2>

              <p className="text-xs text-slate-500">
                Enter customer and invoice details
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* CUSTOMER */}

            <div>
              <CustomerSelector value={customerId} onChange={setCustomerId} />
            </div>

            {/* BUSINESS PROFILE */}

            <label className={labelClass}>
              Business Profile ID *
              <input
                required
                value={businessProfileId}
                onChange={(e) => setBusinessProfileId(e.target.value)}
                placeholder="Enter Business Profile ID"
                className={inputClass}
              />
            </label>

            {/* SALE CHANNEL */}

            <label className={labelClass}>
              Sale Channel *
              <select
                required
                value={saleChannel}
                onChange={(e) => setSaleChannel(e.target.value)}
                className={inputClass}
              >
                {SALE_CHANNELS.map((channel) => (
                  <option key={channel.value} value={channel.value}>
                    {channel.label}
                  </option>
                ))}
              </select>
            </label>

            {/* INVOICE DATE */}

            <label className={labelClass}>
              Invoice Date *
              <input
                required
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className={inputClass}
              />
            </label>

            {/* DUE DATE */}

            <label className={labelClass}>
              Due Date
              <input
                type="date"
                min={invoiceDate}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputClass}
              />
            </label>

            {/* PLACE OF SUPPLY */}

            <label className={labelClass}>
              <span className="flex items-center gap-2">
                <MapPin size={15} />
                Place of Supply *
              </span>

              <select
                required
                value={placeOfSupplyState}
                onChange={(e) => setPlaceOfSupplyState(e.target.value)}
                className={inputClass}
              >
                {INDIAN_STATES.map((state) => (
                  <option key={state.code} value={state.name}>
                    {state.name} ({state.code})
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded-xl bg-blue-50 p-3 md:col-span-2">
              <p className="text-xs text-blue-700">
                Place of Supply State Code
              </p>

              <p className="mt-1 font-semibold text-blue-900">
                {placeOfSupplyStateCode || "Not selected"}
              </p>
            </div>
          </div>
        </section>

        {/* PRODUCT ITEMS */}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <ShoppingBag size={21} />
              </div>

              <div>
                <h2 className="font-semibold text-slate-900">Product Items</h2>

                <p className="text-xs text-slate-500">
                  Add products to your invoice
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 px-4 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
            >
              <Plus size={17} />
              Add Item
            </button>
          </div>

          <div className="space-y-4">
            {lines.map((line, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-800">
                      Item {index + 1}
                    </p>

                    <p className="text-xs text-slate-400">
                      Product details and pricing
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeLine(index)}
                    disabled={lines.length === 1}
                    className="rounded-lg p-2 text-rose-500 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
                    title="Remove item"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <label className={labelClass}>
                    Product ID *
                    <input
                      required
                      value={line.productId}
                      onChange={(e) =>
                        updateLine(index, {
                          productId: e.target.value,
                        })
                      }
                      placeholder="MongoDB Product ID"
                      className={inputClass}
                    />
                  </label>

                  <label className={labelClass}>
                    Product Name
                    <input
                      value={line.productName}
                      onChange={(e) =>
                        updateLine(index, {
                          productName: e.target.value,
                        })
                      }
                      placeholder="Product name"
                      className={inputClass}
                    />
                  </label>

                  <label className={labelClass}>
                    HSN Code
                    <input
                      value={line.hsnCode}
                      onChange={(e) =>
                        updateLine(index, {
                          hsnCode: e.target.value,
                        })
                      }
                      placeholder="HSN code"
                      className={inputClass}
                    />
                  </label>

                  <label className={labelClass}>
                    Quantity *
                    <input
                      type="number"
                      required
                      min="0.001"
                      step="0.001"
                      value={line.quantity}
                      onChange={(e) =>
                        updateLine(index, {
                          quantity: Number(e.target.value),
                        })
                      }
                      className={inputClass}
                    />
                  </label>

                  <label className={labelClass}>
                    Rate (₹) *
                    <input
                      type="number"
                      required
                      min="0"
                      step="0.01"
                      value={line.rate}
                      onChange={(e) =>
                        updateLine(index, {
                          rate: Number(e.target.value),
                        })
                      }
                      className={inputClass}
                    />
                  </label>

                  <label className={labelClass}>
                    Discount (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.discount}
                      onChange={(e) =>
                        updateLine(index, {
                          discount: Number(e.target.value),
                        })
                      }
                      className={inputClass}
                    />
                  </label>

                  <label className={labelClass}>
                    GST % (Preview)
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={line.gstRate}
                      onChange={(e) =>
                        updateLine(index, {
                          gstRate: Number(e.target.value),
                        })
                      }
                      className={inputClass}
                    />
                    <span className="mt-1 block text-xs font-normal text-slate-400">
                      Final GST is calculated by the server from product data.
                    </span>
                  </label>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white p-3">
                  <div>
                    <p className="text-xs text-slate-400">Taxable</p>

                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      ₹
                      {Math.max(
                        0,
                        line.quantity * line.rate - line.discount
                      ).toFixed(2)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">GST Preview</p>

                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      ₹
                      {(
                        (Math.max(
                          0,
                          line.quantity * line.rate - line.discount
                        ) *
                          line.gstRate) /
                        100
                      ).toFixed(2)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">Total Preview</p>

                    <p className="mt-1 text-sm font-bold text-blue-700">
                      ₹
                      {(
                        Math.max(0, line.quantity * line.rate - line.discount) *
                        (1 + line.gstRate / 100)
                      ).toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* NOTES */}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-semibold text-slate-900">
            Additional Information
          </h2>

          <div className="space-y-4">
            <label className={labelClass}>
              Notes
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter invoice notes..."
                className={inputClass}
              />
            </label>

            <label className={labelClass}>
              Terms and Conditions
              <textarea
                rows={3}
                value={termsAndConditions}
                onChange={(e) => setTermsAndConditions(e.target.value)}
                placeholder="Enter terms and conditions..."
                className={inputClass}
              />
            </label>
          </div>
        </section>

        {/* SUBMIT */}

        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            disabled={saving}
            className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Save size={18} />

            {saving ? "Creating Invoice..." : "Save as Draft"}
          </button>
        </div>
      </div>

      {/* INVOICE PREVIEW */}

      <aside className="min-w-0 xl:sticky xl:top-6 xl:self-start">
        <InvoicePreview lines={preview} />

        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-slate-900">
            Invoice Summary Preview
          </h3>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Taxable Value</span>
              <span>₹{previewTotals.taxable.toFixed(2)}</span>
            </div>

            <div className="flex justify-between text-slate-600">
              <span>Estimated GST</span>
              <span>₹{previewTotals.tax.toFixed(2)}</span>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <div className="flex justify-between font-bold text-slate-900">
                <span>Estimated Total</span>

                <span className="text-lg text-blue-700">
                  ₹{previewTotals.total.toFixed(2)}
                </span>
              </div>
            </div>

            <p className="text-xs leading-5 text-slate-400">
              This is a frontend estimate. Final invoice totals, GST breakup and
              rounding are calculated by the server.
            </p>
          </div>
        </div>
      </aside>
    </form>
  );
}
