"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Printer,
  RefreshCw,
  CheckCircle2,
  Building2,
  Package,
  CalendarDays,
  FileText,
} from "lucide-react";

type SalesOrderItem = {
  productId: string;
  name: string;
  description?: string;
  sku?: string;
  hsnSacCode?: string;
  productType?: string;
  quantity: number;
  unit: string;
  rate: number;
  discount: number;
  gstRate: number;
  taxType: string;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
};

type SalesOrder = {
  _id: string;
  invoiceId?: string | null;
  orderNumber: string;
  orderDate: string;
  expectedDeliveryDate?: string;
  customerSnapshot: any;
  placeOfSupply: string;
  placeOfSupplyStateCode: string;
  supplyType: string;
  items: SalesOrderItem[];
  subtotal: number;
  totalDiscount: number;
  taxableAmount: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  roundOff: number;
  grandTotal: number;
  status: "DRAFT" | "CONFIRMED" | "INVOICED" | "CANCELLED";
  confirmedAt?: string | null;
  invoiceNumber?: string;
  notes?: string;
  terms?: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const number = (value: unknown) => Number(value) || 0;

const dateFormat = (date?: string | null) =>
  date
    ? new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

const addressText = (address: any = {}) =>
  [
    address.addressLine1,
    address.addressLine2,
    address.city,
    address.district,
    address.state,
    address.pincode,
    address.country,
  ]
    .filter(Boolean)
    .join(", ") || "—";

export default function SalesOrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orderId = params.id;

  const [order, setOrder] = useState<SalesOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusError, setStatusError] = useState("");

  // Fetch Sales Order
  const fetchOrder = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(`/api/admin/distributor/sales/${orderId}`, {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Sales order fetch failed.");
      }

      setOrder(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (orderId) fetchOrder();
  }, [orderId, fetchOrder]);

  // Confirm Sales Order
  const handleConfirm = async () => {
    if (!order || updating || order.status !== "DRAFT") return;

    const confirmed = window.confirm(
      `Are you sure you want to confirm Sales Order ${order.orderNumber}?`
    );

    if (!confirmed) return;

    try {
      setUpdating(true);
      setStatusError("");
      setStatusMessage("");

      const response = await fetch(
        `/api/admin/distributor/sales/${orderId}/confirm`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to confirm sales order.");
      }

      setStatusMessage(result.message || "Sales order confirmed successfully.");

      await fetchOrder();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdating(false);
    }
  };

  // Generate Invoice from Confirmed Sales Order
  const handleGenerateInvoice = async () => {
    if (!order || updating || order.status !== "CONFIRMED") return;

    const confirmed = window.confirm(
      `Generate invoice for Sales Order ${order.orderNumber}?`
    );

    if (!confirmed) return;

    try {
      setUpdating(true);
      setStatusError("");
      setStatusMessage("");

      const response = await fetch(
        `/api/admin/distributor/sales/${orderId}/invoice`,
        {
          method: "POST",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to generate invoice.");
      }

      setStatusMessage(result.message || "Invoice generated successfully.");

      await fetchOrder();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-600">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
        Loading sales order...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-5">
          <p className="font-semibold text-red-700">
            {error || "Sales order not found."}
          </p>

          <button
            onClick={() => router.back()}
            className="mt-4 rounded-lg bg-white px-4 py-2 text-sm font-medium"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const customer = order.customerSnapshot || {};
  const billingAddress = customer.billingAddress || {};
  const shippingAddress = customer.shippingAddress || {};
  const isIntraState = order.supplyType === "INTRA_STATE";

  const statusStyles: Record<string, string> = {
    DRAFT: "bg-amber-100 text-amber-700",
    CONFIRMED: "bg-blue-100 text-blue-700",
    INVOICED: "bg-green-100 text-green-700",
    CANCELLED: "bg-red-100 text-red-700",
  };

  const taxGroups = order.items.reduce<
    Record<
      string,
      {
        rate: number;
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
      }
    >
  >((acc, item) => {
    const key = String(number(item.gstRate));

    if (!acc[key]) {
      acc[key] = {
        rate: number(item.gstRate),
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
      };
    }

    acc[key].taxable += number(item.taxableValue);
    acc[key].cgst += number(item.cgstAmount);
    acc[key].sgst += number(item.sgstAmount);
    acc[key].igst += number(item.igstAmount);

    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-6">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
          body { background: white !important; }
          .no-print { display: none !important; }
          .sales-order-paper {
            max-width: none !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: 0 !important;
            box-shadow: none !important;
          }
          .sales-order-paper tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      {/* Page Header */}
      <div className="no-print mx-auto mb-5 flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <div>
          <button
            onClick={() => router.push("/admin/distributor/sales")}
            className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700"
          >
            <ArrowLeft size={16} />
            Back to Sales Orders
          </button>

          <h1 className="text-2xl font-bold text-slate-900">
            Sales Order Details
          </h1>

          <p className="text-sm text-slate-500">{order.orderNumber}</p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer size={17} />
            Print / Save PDF
          </button>

          {/* DRAFT: Confirm Order */}
          {order.status === "DRAFT" && (
            <button
              onClick={handleConfirm}
              disabled={updating}
              className="flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {updating ? (
                <RefreshCw size={17} className="animate-spin" />
              ) : (
                <CheckCircle2 size={17} />
              )}

              {updating ? "Confirming..." : "Confirm Order"}
            </button>
          )}

          {/* CONFIRMED: Generate Invoice */}
          {order.status === "CONFIRMED" && (
            <button
              onClick={handleGenerateInvoice}
              disabled={updating}
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {updating ? (
                <RefreshCw size={17} className="animate-spin" />
              ) : (
                <FileText size={17} />
              )}

              {updating ? "Generating..." : "Generate Invoice"}
            </button>
          )}

          {/* INVOICED: View Invoice */}
          {order.status === "INVOICED" && order.invoiceId && (
            <button
              onClick={() =>
                router.push(`/admin/distributor/invoices/${order.invoiceId}`)
              }
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <FileText size={17} />
              View Invoice
            </button>
          )}
        </div>
      </div>

      {/* Success / Error Message */}
      {(statusMessage || statusError) && (
        <div
          className={`no-print mx-auto mb-4 max-w-5xl rounded-lg p-3 text-sm ${
            statusError
              ? "bg-red-50 text-red-700"
              : "bg-green-50 text-green-700"
          }`}
        >
          {statusError || statusMessage}
        </div>
      )}

      {/* Sales Order Document */}
      <main className="sales-order-paper mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white p-5 text-[12px] text-slate-900 shadow-sm md:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-700">
              KhiraMart Distributor
            </p>

            <h2 className="mt-2 text-2xl font-extrabold">SALES ORDER</h2>

            <p className="mt-1 text-sm text-slate-500">
              Order No:{" "}
              <strong className="text-slate-900">{order.orderNumber}</strong>
            </p>
          </div>

          <div className="text-right">
            <span
              className={`inline-flex rounded-full px-3 py-1.5 text-xs font-bold ${
                statusStyles[order.status] || "bg-slate-100 text-slate-700"
              }`}
            >
              {order.status}
            </span>

            <p className="mt-3">
              <strong>Order Date:</strong> {dateFormat(order.orderDate)}
            </p>

            <p className="mt-1">
              <strong>Expected Delivery:</strong>{" "}
              {dateFormat(order.expectedDeliveryDate)}
            </p>

            {/* Linked Invoice Information */}
            {order.status === "INVOICED" && (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-left">
                <p className="text-xs font-semibold uppercase text-emerald-700">
                  Linked Invoice
                </p>

                <p className="mt-1 font-bold text-emerald-900">
                  {order.invoiceNumber || "Invoice generated"}
                </p>

                <p className="mt-1 text-xs text-emerald-700">
                  Invoice ID: {order.invoiceId || "—"}
                </p>

                <p className="mt-1 text-xs text-emerald-700">
                  Status: Linked to this sales order
                </p>
              </div>
            )}
          </div>
        </header>

        {/* Customer and Supply Details */}
        <section className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4">
            <h3 className="mb-3 flex items-center gap-2 font-bold uppercase text-slate-700">
              <Building2 size={15} />
              Customer Details
            </h3>

            <p className="font-bold text-slate-900">
              {customer.businessName || customer.customerName || "—"}
            </p>

            {customer.customerName &&
              customer.businessName &&
              customer.customerName !== customer.businessName && (
                <p className="mt-1">{customer.customerName}</p>
              )}

            <p className="mt-2 text-slate-600">{addressText(billingAddress)}</p>

            <p className="mt-2">
              <strong>GSTIN:</strong> {customer.gstin || "Unregistered"}
            </p>

            <p className="mt-1">
              <strong>Phone:</strong> {customer.phone || "—"}
            </p>

            <p className="mt-1">
              <strong>Email:</strong> {customer.email || "—"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <h3 className="mb-3 flex items-center gap-2 font-bold uppercase text-slate-700">
              <Package size={15} />
              Supply Details
            </h3>

            <p>
              <strong>Place of Supply:</strong> {order.placeOfSupply || "—"}
            </p>

            <p className="mt-2">
              <strong>State Code:</strong> {order.placeOfSupplyStateCode || "—"}
            </p>

            <p className="mt-2">
              <strong>Supply Type:</strong>{" "}
              {(order.supplyType || "—").replaceAll("_", " ")}
            </p>

            <p className="mt-2">
              <strong>Customer Type:</strong> {customer.customerType || "—"}
            </p>

            <p className="mt-2">
              <strong>Shipping Address:</strong>
            </p>

            <p className="mt-1 text-slate-600">
              {addressText(shippingAddress)}
            </p>
          </div>
        </section>

        {/* Order Items */}
        <section className="mt-6">
          <h3 className="mb-3 font-bold uppercase tracking-wide">
            Order Items
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  {[
                    "S.No.",
                    "Product",
                    "HSN/SAC",
                    "Qty",
                    "Rate",
                    "Discount",
                    "Taxable",
                    "GST %",
                    "Total",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="border border-slate-300 px-2 py-2 text-left"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {order.items.map((item, index) => (
                  <tr key={`${item.productId}-${index}`}>
                    <td className="border border-slate-300 px-2 py-2 text-center">
                      {index + 1}
                    </td>

                    <td className="border border-slate-300 px-2 py-2">
                      <strong>{item.name}</strong>

                      {item.description && (
                        <p className="mt-1 text-[10px] text-slate-500">
                          {item.description}
                        </p>
                      )}

                      {item.sku && (
                        <p className="mt-1 text-[10px] text-slate-500">
                          SKU: {item.sku}
                        </p>
                      )}
                    </td>

                    <td className="border border-slate-300 px-2 py-2 text-center">
                      {item.hsnSacCode || "—"}
                    </td>

                    <td className="border border-slate-300 px-2 py-2 text-right">
                      {number(item.quantity)} {item.unit}
                    </td>

                    <td className="border border-slate-300 px-2 py-2 text-right">
                      {number(item.rate).toFixed(2)}
                    </td>

                    <td className="border border-slate-300 px-2 py-2 text-right">
                      {number(item.discount).toFixed(2)}
                    </td>

                    <td className="border border-slate-300 px-2 py-2 text-right">
                      {number(item.taxableValue).toFixed(2)}
                    </td>

                    <td className="border border-slate-300 px-2 py-2 text-right">
                      {number(item.gstRate)}%
                    </td>

                    <td className="border border-slate-300 px-2 py-2 text-right font-bold">
                      {money(item.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* GST Summary and Order Summary */}
        <section className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 font-bold uppercase">GST Summary</h3>

            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 p-2 text-left">GST</th>

                  <th className="border border-slate-300 p-2 text-right">
                    Taxable
                  </th>

                  {isIntraState ? (
                    <>
                      <th className="border border-slate-300 p-2 text-right">
                        CGST
                      </th>

                      <th className="border border-slate-300 p-2 text-right">
                        SGST
                      </th>
                    </>
                  ) : (
                    <th className="border border-slate-300 p-2 text-right">
                      IGST
                    </th>
                  )}
                </tr>
              </thead>

              <tbody>
                {Object.values(taxGroups)
                  .sort((a, b) => a.rate - b.rate)
                  .map((group) => (
                    <tr key={group.rate}>
                      <td className="border border-slate-300 p-2">
                        {group.rate}%
                      </td>

                      <td className="border border-slate-300 p-2 text-right">
                        {group.taxable.toFixed(2)}
                      </td>

                      {isIntraState ? (
                        <>
                          <td className="border border-slate-300 p-2 text-right">
                            {group.cgst.toFixed(2)}
                          </td>

                          <td className="border border-slate-300 p-2 text-right">
                            {group.sgst.toFixed(2)}
                          </td>
                        </>
                      ) : (
                        <td className="border border-slate-300 p-2 text-right">
                          {group.igst.toFixed(2)}
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="mb-2 font-bold uppercase">Order Summary</h3>

            <table className="w-full border-collapse text-[12px]">
              <tbody>
                <tr>
                  <td className="border border-slate-300 p-2">Subtotal</td>
                  <td className="border border-slate-300 p-2 text-right">
                    {money(order.subtotal)}
                  </td>
                </tr>

                <tr>
                  <td className="border border-slate-300 p-2">Discount</td>
                  <td className="border border-slate-300 p-2 text-right">
                    {money(order.totalDiscount)}
                  </td>
                </tr>

                <tr>
                  <td className="border border-slate-300 p-2">
                    Taxable Amount
                  </td>
                  <td className="border border-slate-300 p-2 text-right">
                    {money(order.taxableAmount)}
                  </td>
                </tr>

                {isIntraState ? (
                  <>
                    <tr>
                      <td className="border border-slate-300 p-2">CGST</td>
                      <td className="border border-slate-300 p-2 text-right">
                        {money(order.totalCgst)}
                      </td>
                    </tr>

                    <tr>
                      <td className="border border-slate-300 p-2">SGST</td>
                      <td className="border border-slate-300 p-2 text-right">
                        {money(order.totalSgst)}
                      </td>
                    </tr>
                  </>
                ) : (
                  <tr>
                    <td className="border border-slate-300 p-2">IGST</td>
                    <td className="border border-slate-300 p-2 text-right">
                      {money(order.totalIgst)}
                    </td>
                  </tr>
                )}

                <tr>
                  <td className="border border-slate-300 p-2">Round Off</td>
                  <td className="border border-slate-300 p-2 text-right">
                    {money(order.roundOff)}
                  </td>
                </tr>

                <tr className="bg-slate-100 font-extrabold">
                  <td className="border border-slate-300 p-3">GRAND TOTAL</td>
                  <td className="border border-slate-300 p-3 text-right text-base">
                    {money(order.grandTotal)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Notes and Terms */}
        {(order.notes || order.terms) && (
          <section className="mt-6 grid grid-cols-1 gap-4 border border-slate-300 p-4 sm:grid-cols-2">
            {order.notes && (
              <div>
                <strong>Notes</strong>
                <p className="mt-1 whitespace-pre-wrap">{order.notes}</p>
              </div>
            )}

            {order.terms && (
              <div>
                <strong>Terms & Conditions</strong>
                <p className="mt-1 whitespace-pre-wrap">{order.terms}</p>
              </div>
            )}
          </section>
        )}

        {/* Footer */}
        <footer className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t border-slate-300 pt-5">
          <div>
            <p className="font-bold">Order Status: {order.status}</p>

            {order.confirmedAt && (
              <p className="mt-1 text-slate-500">
                Confirmed on: {dateFormat(order.confirmedAt)}
              </p>
            )}

            <p className="mt-3 text-[10px] text-slate-500">
              This is a computer-generated sales order.
            </p>
          </div>

          <div className="min-w-48 text-right">
            <p className="font-bold">For DEEPAK KHIRA ENTERPRISES</p>

            <div className="mt-12 border-t border-slate-400 pt-2">
              Authorized Signatory
            </div>
          </div>
        </footer>

        {order.status === "CANCELLED" && (
          <div className="mt-5 border-2 border-red-600 p-3 text-center font-black tracking-widest text-red-600">
            CANCELLED
          </div>
        )}
      </main>

      {/* Stock Information */}
      <div className="no-print mx-auto mt-4 flex max-w-5xl items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800">
        <CalendarDays size={16} />

        <span>
          Confirming a Sales Order does not deduct stock. Stock is deducted only
          when the linked invoice is issued.
        </span>
      </div>
    </div>
  );
}
