"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  Package,
  RefreshCw,
  Warehouse,
  AlertCircle,
  Loader2,
} from "lucide-react";

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

type AdjustmentData = {
  businessProfile: {
    id: string;
    legalName: string;
    tradeName?: string;
    registrationType: string;
  };
  adjustment: {
    referenceId: string;
    referenceNumber: string;
    adjustmentType: string;
    adjustmentLabel: string;
    quantity: number;
    previousStock: number;
    currentStock: number;
    unit: string;
    reason: string;
    movementDate: string;
    createdAt?: string;
  };
  product: {
    id: string;
    name: string;
    sku?: string;
    brand?: string;
    unit?: string;
  } | null;
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 3,
  }).format(Number(value || 0));
}

function formatDate(value?: string) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StockAdjustmentDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();

  const id = params.id;
  const businessProfileId = searchParams.get("businessProfileId") || "";

  const [data, setData] = useState<AdjustmentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id || !businessProfileId) {
      setError("Adjustment ID or business profile is missing.");
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    async function loadAdjustment() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `/api/admin/distributor/stock-adjustments/${encodeURIComponent(id)}?businessProfileId=${encodeURIComponent(businessProfileId)}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result: ApiResponse<AdjustmentData> = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load adjustment details."
          );
        }

        setData(result.data);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load adjustment details."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadAdjustment();

    return () => controller.abort();
  }, [id, businessProfileId]);

  const isStockIn = data?.adjustment.adjustmentType === "ADJUSTMENT_IN";

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Link
              href="/admin/distributor/stock-ledger"
              className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              <ArrowLeft size={16} />
              Back to Stock Ledger
            </Link>

            <div className="flex items-center gap-2 text-sm font-medium text-blue-600">
              <Warehouse size={17} />
              Distributor Management
            </div>

            <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
              Stock Adjustment Details
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Complete manual stock adjustment information.
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.location.reload()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex min-h-72 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
            <Loader2 size={22} className="animate-spin text-blue-600" />
            Loading adjustment details...
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
            <div className="flex items-center gap-2 font-semibold text-rose-700">
              <AlertCircle size={20} />
              Unable to load adjustment
            </div>
            <p className="mt-2 text-sm text-rose-600">{error}</p>
            <Link
              href="/admin/distributor/stock-ledger"
              className="mt-4 inline-flex text-sm font-semibold text-blue-700 hover:underline"
            >
              Return to Stock Ledger
            </Link>
          </div>
        )}

        {/* Details */}
        {!loading && !error && data && (
          <>
            {/* Reference and status */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Adjustment Reference
                  </p>
                  <h2 className="mt-2 text-xl font-bold text-slate-900">
                    {data.adjustment.referenceNumber}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {data.businessProfile.tradeName ||
                      data.businessProfile.legalName}
                  </p>
                </div>

                <span
                  className={`inline-flex w-fit items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ${
                    isStockIn
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {isStockIn ? (
                    <ArrowDownRight size={17} />
                  ) : (
                    <ArrowUpRight size={17} />
                  )}
                  {data.adjustment.adjustmentLabel}
                </span>
              </div>
            </div>

            {/* Quantity summary */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">
                  Adjustment Quantity
                </p>
                <p
                  className={`mt-3 text-3xl font-bold ${
                    isStockIn ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {isStockIn ? "+" : "-"}
                  {formatNumber(data.adjustment.quantity)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {data.adjustment.unit}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-sm font-medium text-slate-500">
                  Previous Stock
                </p>
                <p className="mt-3 text-3xl font-bold text-slate-900">
                  {formatNumber(data.adjustment.previousStock)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {data.adjustment.unit}
                </p>
              </div>

              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 shadow-sm">
                <p className="text-sm font-medium text-blue-700">
                  Updated Stock
                </p>
                <p className="mt-3 text-3xl font-bold text-blue-800">
                  {formatNumber(data.adjustment.currentStock)}
                </p>
                <p className="mt-1 text-xs text-blue-600">
                  {data.adjustment.unit}
                </p>
              </div>
            </div>

            {/* Product information */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex items-center gap-2">
                <Package className="text-blue-600" size={20} />
                <h2 className="font-semibold text-slate-900">
                  Product Information
                </h2>
              </div>

              {data.product ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-slate-500">Product Name</p>
                    <p className="mt-1 font-semibold text-slate-900">
                      {data.product.name}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">SKU</p>
                    <p className="mt-1 font-medium text-slate-800">
                      {data.product.sku || "—"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Brand</p>
                    <p className="mt-1 font-medium text-slate-800">
                      {data.product.brand || "—"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Unit</p>
                    <p className="mt-1 font-medium text-slate-800">
                      {data.product.unit || data.adjustment.unit}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-rose-600">
                  Product information is unavailable.
                </p>
              )}
            </div>

            {/* Adjustment information */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex items-center gap-2">
                <ClipboardList className="text-blue-600" size={20} />
                <h2 className="font-semibold text-slate-900">
                  Adjustment Information
                </h2>
              </div>

              <div className="space-y-5">
                <div>
                  <p className="text-xs text-slate-500">Adjustment Reason</p>
                  <p className="mt-2 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                    {data.adjustment.reason || "No reason provided."}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <p className="flex items-center gap-2 text-xs text-slate-500">
                      <CalendarDays size={15} />
                      Adjustment Date
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      {formatDate(data.adjustment.movementDate)}
                    </p>
                  </div>

                  <div>
                    <p className="flex items-center gap-2 text-xs text-slate-500">
                      <CalendarDays size={15} />
                      Created At
                    </p>
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      {formatDate(data.adjustment.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500">
                    Business Registration Type
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    {data.businessProfile.registrationType}
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
