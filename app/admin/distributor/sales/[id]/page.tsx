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
  XCircle,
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

type BusinessProfileData = {
  legalName?: string;
  tradeName?: string;
  gstin?: string;
  pan?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string | Record<string, any>;
  city?: string;
  district?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  country?: string;
};

type SalesOrder = {
  _id: string;
  invoiceId?: string | null;
  businessProfile?: BusinessProfileData | null;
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
  cancelledAt?: string | null;
  cancellationReason?: string;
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

const addressText = (address: any = {}) => {
  if (typeof address === "string") {
    return address.trim() || "—";
  }

  return (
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
      .join(", ") || "—"
  );
};

const businessAddressText = (business?: BusinessProfileData | null) => {
  if (!business) return "—";

  const address =
    typeof business.address === "string"
      ? business.address
      : addressText(business.address || {});

  return (
    [
      address !== "—" ? address : "",
      business.city,
      business.district,
      business.state,
      business.pincode,
      business.country,
    ]
      .filter(Boolean)
      .join(", ") || "—"
  );
};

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
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancellationReason, setCancellationReason] = useState("");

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

  // Cancel DRAFT or CONFIRMED Sales Order
  const handleCancelOrder = async () => {
    if (!order || updating || !["DRAFT", "CONFIRMED"].includes(order.status)) {
      return;
    }

    const reason = cancellationReason.trim();

    if (!reason) {
      setStatusError("Please enter a cancellation reason.");
      return;
    }

    if (reason.length > 500) {
      setStatusError("Cancellation reason cannot exceed 500 characters.");
      return;
    }

    try {
      setUpdating(true);
      setStatusError("");
      setStatusMessage("");

      const response = await fetch(
        `/api/admin/distributor/sales/${orderId}/cancel`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            cancellationReason: reason,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to cancel sales order.");
      }

      setStatusMessage(result.message || "Sales order cancelled successfully.");
      setShowCancelDialog(false);
      setCancellationReason("");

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
  const business = order.businessProfile;

  // Customer registration status comes from the saved customer snapshot.
  const isRegisteredCustomer = customer.customerType === "REGISTERED";

  const isIntraState = order.supplyType === "INTRA_STATE";

  const statusStyles: Record<string, string> = {
    DRAFT: "bg-amber-100 text-amber-700",
    CONFIRMED: "bg-blue-100 text-blue-700",
    INVOICED: "bg-green-100 text-green-700",
    CANCELLED: "bg-red-100 text-red-700",
  };

  // GST grouping is retained for registered-customer display.
  // Stored tax values and backend calculations are never modified here.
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

  const sellerName =
    business?.tradeName || business?.legalName || "KhiraMart Distributor";

  const sellerLegalName = business?.legalName || business?.tradeName || "—";

  const sellerAddress = businessAddressText(business);

  const customerPan = customer.pan || customer.panNumber || "";

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-6">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; background: #fff !important; }
          body * { visibility: hidden !important; }
          .sales-order-paper, .sales-order-paper * { visibility: visible !important; }
          .sales-order-paper {
            display: block !important; position: absolute !important; top: 0 !important; left: 0 !important;
            width: 194mm !important; max-width: 194mm !important; margin: 0 !important; padding: 0 !important;
            border: 0 !important; border-radius: 0 !important; box-shadow: none !important;
            background: #fff !important; color: #111827 !important; font-family: Arial, sans-serif !important;
            font-size: 9px !important; line-height: 1.25 !important;
          }
          .sales-order-paper * { box-sizing: border-box !important; }
          .sales-order-paper table { width: 100% !important; border-collapse: collapse !important; table-layout: fixed !important; }
          .sales-order-paper th, .sales-order-paper td { padding: 4px 5px !important; border: 1px solid #9ca3af !important; overflow-wrap: anywhere !important; }
          .sales-order-paper tr, .sales-order-paper section, .sales-order-paper header, .sales-order-paper footer { break-inside: avoid !important; page-break-inside: avoid !important; }
          /* Hide all non-print elements globally */
.no-print {
  display: none !important;
}

/* Remove screen wrapper height and spacing */
.min-h-screen {
  min-height: 0 !important;
  padding: 0 !important;
}
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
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

          {["DRAFT", "CONFIRMED"].includes(order.status) && (
            <button
              onClick={() => {
                setStatusError("");
                setStatusMessage("");
                setShowCancelDialog(true);
              }}
              disabled={updating}
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <XCircle size={17} />
              Cancel Order
            </button>
          )}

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

      {/* Compact invoice-style Sales Order print document */}
      <main className="sales-order-paper mx-auto max-w-5xl border border-slate-300 bg-white p-5 text-[11px] text-slate-900 shadow-sm md:p-7">
        <header className="border-b-2 border-slate-800 pb-3">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-xl font-extrabold uppercase tracking-wide">
                {sellerName}
              </h2>
              <p className="mt-1 text-slate-600">{sellerAddress}</p>
              {business?.phone && (
                <p className="mt-1">Contact: {business.phone}</p>
              )}
              {business?.email && <p>Email: {business.email}</p>}
              {business?.website && <p>Website: {business.website}</p>}
              {isRegisteredCustomer && business?.gstin && (
                <p className="mt-1">
                  <strong>GSTIN:</strong> {business.gstin}
                </p>
              )}
              {isRegisteredCustomer && business?.pan && (
                <p>
                  <strong>PAN:</strong> {business.pan}
                </p>
              )}
            </div>
            <div className="min-w-[150px] text-right">
              <h1 className="text-2xl font-black tracking-wider">
                SALES ORDER
              </h1>
              <p className="mt-2">
                <strong>Order No:</strong> {order.orderNumber}
              </p>
              <p>
                <strong>Order Date:</strong> {dateFormat(order.orderDate)}
              </p>
              <p>
                <strong>Expected:</strong>{" "}
                {dateFormat(order.expectedDeliveryDate)}
              </p>
              <p className="mt-1 font-bold">{order.status}</p>
              {order.invoiceNumber && (
                <p>
                  <strong>Invoice:</strong> {order.invoiceNumber}
                </p>
              )}
            </div>
          </div>
        </header>

        <section className="mt-3 grid grid-cols-2 gap-3">
          <div className="border border-slate-400 p-2.5">
            <h3 className="mb-1 border-b border-slate-300 pb-1 font-bold uppercase">
              Bill To
            </h3>
            <p className="font-bold">
              {customer.businessName || customer.customerName || "—"}
            </p>
            {customer.customerName &&
              customer.businessName &&
              customer.customerName !== customer.businessName && (
                <p>{customer.customerName}</p>
              )}
            <p>{addressText(billingAddress)}</p>
            <p>Phone: {customer.phone || "—"}</p>
            {customer.email && <p>Email: {customer.email}</p>}
            {isRegisteredCustomer && (
              <>
                <p>
                  <strong>GSTIN:</strong> {customer.gstin || "—"}
                </p>
                {customerPan && (
                  <p>
                    <strong>PAN:</strong> {customerPan}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="border border-slate-400 p-2.5">
            <h3 className="mb-1 border-b border-slate-300 pb-1 font-bold uppercase">
              Ship To / Supply Details
            </h3>
            <p>{addressText(shippingAddress)}</p>
            <p>
              <strong>Place of Supply:</strong> {order.placeOfSupply || "—"}
            </p>
            <p>
              <strong>State Code:</strong> {order.placeOfSupplyStateCode || "—"}
            </p>
            <p>
              <strong>Supply Type:</strong>{" "}
              {(order.supplyType || "—").replaceAll("_", " ")}
            </p>
            <p>
              <strong>Customer Type:</strong>{" "}
              {isRegisteredCustomer ? "REGISTERED" : "UNREGISTERED"}
            </p>
          </div>
        </section>

        {order.status === "CANCELLED" && (
          <div className="mt-3 border border-red-500 bg-red-50 p-2 text-center font-bold text-red-700">
            CANCELLED — {order.cancellationReason || "Order cancelled"}
          </div>
        )}

        <section className="mt-3">
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="w-7 text-center">#</th>
                <th className="text-left">Description</th>
                {isRegisteredCustomer && (
                  <th className="w-20 text-center">HSN/SAC</th>
                )}
                <th className="w-14 text-right">Qty</th>
                <th className="w-20 text-right">Unit Price</th>
                <th className="w-16 text-right">Discount</th>
                {isRegisteredCustomer && (
                  <>
                    <th className="w-20 text-right">Taxable</th>
                    <th className="w-12 text-right">GST %</th>
                  </>
                )}
                <th className="w-24 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, index) => (
                <tr key={`${item.productId}-${index}`}>
                  <td className="text-center">{index + 1}</td>
                  <td>
                    <strong>{item.name}</strong>
                    {item.description && (
                      <p className="text-[9px] text-slate-500">
                        {item.description}
                      </p>
                    )}
                    {item.sku && (
                      <p className="text-[9px] text-slate-500">
                        SKU: {item.sku}
                      </p>
                    )}
                  </td>
                  {isRegisteredCustomer && (
                    <td className="text-center">{item.hsnSacCode || "—"}</td>
                  )}
                  <td className="text-right">
                    {number(item.quantity)} {item.unit}
                  </td>
                  <td className="text-right">{money(item.rate)}</td>
                  <td className="text-right">
                    {number(item.discount).toFixed(2)}
                  </td>
                  {isRegisteredCustomer && (
                    <>
                      <td className="text-right">{money(item.taxableValue)}</td>
                      <td className="text-right">{number(item.gstRate)}%</td>
                    </>
                  )}
                  <td className="text-right font-bold">
                    {money(item.totalAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mt-3 flex items-start justify-between gap-4">
          {isRegisteredCustomer ? (
            <div className="min-w-0 flex-1">
              <h3 className="mb-1 font-bold uppercase">Tax Summary</h3>
              <table className="text-[9px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th>GST</th>
                    <th>Taxable</th>
                    {isIntraState ? (
                      <>
                        <th>CGST</th>
                        <th>SGST</th>
                      </>
                    ) : (
                      <th>IGST</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {Object.values(taxGroups)
                    .sort((a, b) => a.rate - b.rate)
                    .map((group) => (
                      <tr key={group.rate}>
                        <td>{group.rate}%</td>
                        <td className="text-right">{money(group.taxable)}</td>
                        {isIntraState ? (
                          <>
                            <td className="text-right">{money(group.cgst)}</td>
                            <td className="text-right">{money(group.sgst)}</td>
                          </>
                        ) : (
                          <td className="text-right">{money(group.igst)}</td>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex-1 text-[9px] text-slate-600">
              <p>Customer Type: UNREGISTERED</p>
              <p>Computer-generated Sales Order.</p>
            </div>
          )}
          <div className="w-[44%] min-w-[220px]">
            <table className="text-[10px]">
              <tbody>
                <tr>
                  <td>Subtotal</td>
                  <td className="text-right">{money(order.subtotal)}</td>
                </tr>
                <tr>
                  <td>Discount</td>
                  <td className="text-right">{money(order.totalDiscount)}</td>
                </tr>
                {isRegisteredCustomer && (
                  <tr>
                    <td>Taxable Amount</td>
                    <td className="text-right">{money(order.taxableAmount)}</td>
                  </tr>
                )}
                {isRegisteredCustomer &&
                  (isIntraState ? (
                    <>
                      <tr>
                        <td>CGST</td>
                        <td className="text-right">{money(order.totalCgst)}</td>
                      </tr>
                      <tr>
                        <td>SGST</td>
                        <td className="text-right">{money(order.totalSgst)}</td>
                      </tr>
                    </>
                  ) : (
                    <tr>
                      <td>IGST</td>
                      <td className="text-right">{money(order.totalIgst)}</td>
                    </tr>
                  ))}
                <tr>
                  <td>Round Off</td>
                  <td className="text-right">{money(order.roundOff)}</td>
                </tr>
                <tr className="bg-slate-100 text-sm font-extrabold">
                  <td>GRAND TOTAL</td>
                  <td className="text-right">{money(order.grandTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {(order.notes || order.terms) && (
          <section className="mt-3 grid grid-cols-2 gap-3 border border-slate-400 p-2.5 text-[10px]">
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

        <footer className="mt-5 flex items-end justify-between gap-4 border-t border-slate-400 pt-2 text-[10px]">
          <div>
            <p>
              <strong>Order Status:</strong> {order.status}
            </p>
            {order.confirmedAt && (
              <p>Confirmed on: {dateFormat(order.confirmedAt)}</p>
            )}
            <p className="mt-2 text-[9px] text-slate-500">
              This is a computer-generated sales order.
            </p>
          </div>
          <div className="w-48 text-right">
            <p className="font-bold">For {sellerLegalName}</p>
            <div className="mt-8 border-t border-slate-500 pt-1">
              Authorized Signatory
            </div>
          </div>
        </footer>
      </main>

      {/* Cancellation Reason Dialog */}
      {showCancelDialog && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-order-title"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="cancel-order-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Cancel Sales Order
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {order.orderNumber}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!updating) {
                    setShowCancelDialog(false);
                    setCancellationReason("");
                    setStatusError("");
                  }
                }}
                disabled={updating}
                aria-label="Close cancellation dialog"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <XCircle size={20} />
              </button>
            </div>

            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              This action will permanently mark this order as CANCELLED. An
              invoiced order cannot be cancelled here.
            </div>

            <label
              htmlFor="cancellation-reason"
              className="mt-4 block text-sm font-semibold text-slate-700"
            >
              Cancellation reason <span className="text-red-600">*</span>
            </label>

            <textarea
              id="cancellation-reason"
              value={cancellationReason}
              onChange={(event) => setCancellationReason(event.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Enter why this sales order is being cancelled..."
              disabled={updating}
              className="mt-2 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100 disabled:bg-slate-100"
            />

            <div className="mt-1 flex justify-between text-xs text-slate-500">
              <span>Reason is required for audit history.</span>
              <span>{cancellationReason.length}/500</span>
            </div>

            {statusError && (
              <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {statusError}
              </p>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowCancelDialog(false);
                  setCancellationReason("");
                  setStatusError("");
                }}
                disabled={updating}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Keep Order
              </button>

              <button
                type="button"
                onClick={handleCancelOrder}
                disabled={updating || !cancellationReason.trim()}
                className="flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {updating ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <XCircle size={16} />
                )}

                {updating ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}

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
