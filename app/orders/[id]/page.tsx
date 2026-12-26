"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  CheckCircle2,
  Package,
  Truck,
  Home,
  XCircle,
  Clock3,
  ArrowLeft,
  MapPin,
  Phone,
  CreditCard,
  ShoppingBag,
  RefreshCw,
  AlertCircle,
  CalendarDays,
  Receipt,
  ShieldCheck,
  ChevronRight,
} from "lucide-react";
import { toast } from "react-toastify";

// ============================================================
// TYPES
// ============================================================

type OrderStatus =
  | "placed"
  | "confirmed"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned"
  | string;

type OrderItem = {
  _id?: string;
  product?: string;
  name: string;
  price: number;
  quantity: number;
  image?: string;
};

type ShippingAddress = {
  fullName?: string;
  address?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  phone?: string;
};

type Payment = {
  method?: string;
  status?: string;
  paid?: boolean;
  paidAt?: string;
  transactionId?: string;
  razorpayPaymentId?: string;
};

type StatusHistory = {
  _id?: string;
  status: string;
  message?: string;
  changedBy?: string;
  createdAt?: string;
};

type Order = {
  _id: string;
  items: OrderItem[];
  shippingAddress?: ShippingAddress;
  payment?: Payment;

  itemsTotal: number;
  shippingPrice: number;
  taxPrice: number;
  totalPrice: number;

  status: OrderStatus;
  statusHistory?: StatusHistory[];

  notes?: string;
  createdAt: string;
  updatedAt?: string;
};

type OrderApiResponse = {
  success?: boolean;
  message?: string;
  order?: Order;
  data?: Order;
};

// ============================================================
// CONSTANTS
// ============================================================

const STATUS_STEPS = [
  {
    key: "placed",
    label: "Order Placed",
    description: "Your order has been received.",
    icon: ShoppingBag,
  },
  {
    key: "confirmed",
    label: "Confirmed",
    description: "Your order has been confirmed.",
    icon: CheckCircle2,
  },
  {
    key: "packed",
    label: "Packed",
    description: "Your products are being prepared.",
    icon: Package,
  },
  {
    key: "shipped",
    label: "Shipped",
    description: "Your order is on its way.",
    icon: Truck,
  },
  {
    key: "delivered",
    label: "Delivered",
    description: "Your order has been delivered.",
    icon: Home,
  },
] as const;

const STATUS_LABELS: Record<string, string> = {
  placed: "Order Placed",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};

// ============================================================
// HELPERS
// ============================================================

function formatDate(date?: string) {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function formatPrice(value?: number) {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function normalizeStatus(status?: string) {
  return String(status || "placed")
    .toLowerCase()
    .trim();
}

function getStatusLabel(status?: string) {
  const normalized = normalizeStatus(status);

  return (
    STATUS_LABELS[normalized] ||
    normalized
      .replace(/[_-]/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase())
  );
}

function getStatusIndex(status?: string) {
  return STATUS_STEPS.findIndex((step) => step.key === normalizeStatus(status));
}

function getLatestHistory(order: Order, status: string) {
  const history = order.statusHistory || [];

  return history
    .filter((entry) => normalizeStatus(entry.status) === status)
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    )[0];
}

// ============================================================
// LOADING SKELETON
// ============================================================

function OrderDetailsSkeleton() {
  return (
    <main className="min-h-screen bg-[#f8f7f3] px-3 py-6 dark:bg-[#0b0b0b] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-7xl animate-pulse space-y-6">
        <div className="h-5 w-28 rounded bg-gray-200 dark:bg-white/10" />

        <div className="h-28 rounded-2xl bg-gray-200 dark:bg-white/5" />

        <div className="h-36 rounded-2xl bg-gray-200 dark:bg-white/5" />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-80 rounded-2xl bg-gray-200 dark:bg-white/5 lg:col-span-2" />
          <div className="h-80 rounded-2xl bg-gray-200 dark:bg-white/5" />
        </div>
      </div>
    </main>
  );
}

// ============================================================
// ERROR STATE
// ============================================================

function OrderError({
  message,
  onRetry,
  onBack,
  refreshing,
}: {
  message: string;
  onRetry: () => void;
  onBack: () => void;
  refreshing: boolean;
}) {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#f8f7f3] px-4 py-12 dark:bg-[#0b0b0b]">
      <div className="w-full max-w-md rounded-3xl border border-[#e5dfd0] bg-white p-6 text-center shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-9">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
          <AlertCircle className="h-8 w-8" />
        </div>

        <h1 className="mt-5 text-xl font-bold text-gray-900 dark:text-white sm:text-2xl">
          Unable to load order
        </h1>

        <p className="mt-2 break-words text-sm leading-6 text-gray-500 dark:text-gray-400">
          {message}
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onRetry}
            disabled={refreshing}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-5 py-3 text-sm font-bold text-[#0b0b0b] transition hover:bg-[#b9952e] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Try Again
          </button>

          <button
            type="button"
            onClick={onBack}
            className="min-h-12 rounded-xl border border-[#e5dfd0] px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-[#f8f7f3] dark:border-[#3a3324] dark:text-gray-200 dark:hover:bg-[#242019]"
          >
            View My Orders
          </button>
        </div>
      </div>
    </main>
  );
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const id = params?.id;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  // ==========================================================
  // FETCH ORDER
  // ==========================================================

  const fetchOrder = useCallback(
    async (showRefresh = false, signal?: AbortSignal) => {
      if (!id) {
        setError("Invalid order ID.");
        setLoading(false);
        return;
      }

      try {
        if (showRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        setError("");

        const response = await fetch(`/api/orders/${id}`, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: {
            Accept: "application/json",
          },
          signal,
        });

        if (response.status === 401) {
          window.location.href = `/login?redirect=${encodeURIComponent(
            `/orders/${id}`
          )}`;
          return;
        }

        const contentType = response.headers.get("content-type") || "";

        if (!contentType.includes("application/json")) {
          throw new Error("Invalid server response. Please try again.");
        }

        const data: OrderApiResponse = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to load order details.");
        }

        const fetchedOrder = data.order || data.data;

        if (!fetchedOrder?._id) {
          throw new Error("Order information was not returned by server.");
        }

        setOrder(fetchedOrder);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        console.error("ORDER DETAILS ERROR:", err);

        const message =
          err instanceof Error ? err.message : "Unable to load order details.";

        setError(message);

        if (showRefresh) {
          toast.error(message);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [id]
  );

  // ==========================================================
  // INITIAL LOAD + CLEANUP
  // ==========================================================

  useEffect(() => {
    const controller = new AbortController();

    void fetchOrder(false, controller.signal);

    return () => {
      controller.abort();
    };
  }, [fetchOrder]);

  // ==========================================================
  // DERIVED DATA
  // ==========================================================

  const currentStatus = normalizeStatus(order?.status);

  const isCancelled = currentStatus === "cancelled";
  const isReturned = currentStatus === "returned";

  const currentIndex = getStatusIndex(currentStatus);

  const payment = order?.payment;

  const paymentMethod = payment?.method || "—";

  const paymentStatus = payment?.status || (payment?.paid ? "paid" : "pending");

  const isPaid =
    payment?.paid === true || normalizeStatus(paymentStatus) === "paid";

  const totalItems = useMemo(
    () =>
      order?.items?.reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
      ) || 0,
    [order]
  );

  const itemsTotal = Number(
    order?.itemsTotal ??
      order?.items?.reduce(
        (sum, item) =>
          sum + Number(item.price || 0) * Number(item.quantity || 0),
        0
      ) ??
      0
  );

  const shippingPrice = Number(order?.shippingPrice ?? 0);
  const taxPrice = Number(order?.taxPrice ?? 0);

  const totalPrice = Number(
    order?.totalPrice ?? itemsTotal + shippingPrice + taxPrice
  );

  const progressWidth =
    currentIndex <= 0
      ? "0%"
      : `${(currentIndex / (STATUS_STEPS.length - 1)) * 100}%`;

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) {
    return <OrderDetailsSkeleton />;
  }

  // ==========================================================
  // ERROR
  // ==========================================================

  if (error || !order) {
    return (
      <OrderError
        message={error || "We couldn't find this order."}
        onRetry={() => void fetchOrder(true)}
        onBack={() => router.push("/orders")}
        refreshing={refreshing}
      />
    );
  }

  // ==========================================================
  // STATUS THEME
  // ==========================================================

  const statusTheme = isCancelled
    ? {
        container:
          "border-red-200 bg-red-50 dark:border-red-500/20 dark:bg-red-500/10",
        icon: "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400",
        text: "text-red-700 dark:text-red-400",
        iconComponent: XCircle,
      }
    : isReturned
      ? {
          container:
            "border-orange-200 bg-orange-50 dark:border-orange-500/20 dark:bg-orange-500/10",
          icon: "bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400",
          text: "text-orange-700 dark:text-orange-400",
          iconComponent: Package,
        }
      : currentStatus === "delivered"
        ? {
            container:
              "border-green-200 bg-green-50 dark:border-green-500/20 dark:bg-green-500/10",
            icon: "bg-green-100 text-green-600 dark:bg-green-500/15 dark:text-green-400",
            text: "text-green-700 dark:text-green-400",
            iconComponent: CheckCircle2,
          }
        : {
            container:
              "border-[#e5dfd0] bg-[#faf7ec] dark:border-[#3a3324] dark:bg-[#242019]",
            icon: "bg-[#f3e7c2] text-[#927019] dark:bg-[#d4af37]/15 dark:text-[#d4af37]",
            text: "text-[#927019] dark:text-[#d4af37]",
            iconComponent: Clock3,
          };

  const StatusIcon = statusTheme.iconComponent;

  // ==========================================================
  // MAIN UI
  // ==========================================================

  return (
    <main className="min-h-screen overflow-x-clip bg-[#f8f7f3] pb-12 pt-5 dark:bg-[#0b0b0b] sm:py-10">
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8">
        {/* ====================================================
            TOP NAVIGATION
        ==================================================== */}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/orders"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold text-[#a17d1e] transition hover:text-[#d4af37] dark:text-[#d4af37]"
          >
            <ArrowLeft className="h-4 w-4" />
            My Orders
          </Link>

          <button
            type="button"
            onClick={() => void fetchOrder(true)}
            disabled={refreshing}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#e5dfd0] bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-[#d4af37] hover:bg-[#faf7ec] disabled:opacity-60 dark:border-[#3a3324] dark:bg-[#151515] dark:text-gray-200 dark:hover:bg-[#242019]"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* ====================================================
            PAGE HEADER
        ==================================================== */}

        <header className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#a17d1e] dark:text-[#d4af37]">
            My Account
          </p>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl lg:text-4xl">
            Order Details
          </h1>

          <div className="mt-3 flex flex-col gap-2 text-xs text-gray-500 dark:text-gray-400 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5 sm:text-sm">
            <p className="break-all">
              Order ID:{" "}
              <span className="font-semibold text-gray-800 dark:text-gray-200">
                #{order._id}
              </span>
            </p>

            <p className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" />
              Placed on {formatDate(order.createdAt)}
            </p>
          </div>
        </header>

        {/* ====================================================
            ORDER STATUS BANNER
        ==================================================== */}

        <section
          className={`mb-6 rounded-2xl border p-4 sm:p-6 ${statusTheme.container}`}
          aria-label="Current order status"
        >
          <div className="flex items-center gap-4">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${statusTheme.icon}`}
            >
              <StatusIcon className="h-6 w-6" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 sm:text-sm">
                Current Order Status
              </p>

              <h2
                className={`mt-1 text-lg font-extrabold sm:text-xl ${statusTheme.text}`}
              >
                {getStatusLabel(currentStatus)}
              </h2>

              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {isCancelled
                  ? "This order has been cancelled."
                  : isReturned
                    ? "This order has been marked as returned."
                    : currentStatus === "delivered"
                      ? "Your order has been successfully delivered."
                      : "Your order is being processed."}
              </p>
            </div>
          </div>
        </section>

        {/* ====================================================
            ORDER TRACKING
        ==================================================== */}

        {!isCancelled && !isReturned && (
          <section className="mb-6 rounded-2xl border border-[#e5dfd0] bg-white p-4 shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-6 lg:p-7">
            <div className="mb-7">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white sm:text-xl">
                Order Tracking
              </h2>

              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
                Follow your order progress.
              </p>
            </div>

            {/* DESKTOP TRACKING */}
            <div className="relative hidden md:block">
              <div className="absolute left-[10%] right-[10%] top-6 h-1 rounded-full bg-gray-200 dark:bg-white/10" />

              <div
                className="absolute left-[10%] top-6 h-1 rounded-full bg-[#d4af37] transition-all duration-700"
                style={{
                  width: `calc(${progressWidth} * 0.8)`,
                  maxWidth: "80%",
                }}
              />

              <div className="relative grid grid-cols-5 gap-2">
                {STATUS_STEPS.map((step, index) => {
                  const Icon = step.icon;
                  const completed = index <= currentIndex;
                  const history = getLatestHistory(order, step.key);

                  return (
                    <div
                      key={step.key}
                      className="flex flex-col items-center text-center"
                    >
                      <div
                        className={`z-10 flex h-12 w-12 items-center justify-center rounded-full border-4 border-white shadow-sm transition dark:border-[#151515] ${
                          completed
                            ? "bg-[#d4af37] text-[#0b0b0b]"
                            : "bg-gray-100 text-gray-400 dark:bg-white/10 dark:text-gray-500"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>

                      <p
                        className={`mt-3 text-sm font-bold ${
                          completed
                            ? "text-[#a17d1e] dark:text-[#d4af37]"
                            : "text-gray-400 dark:text-gray-500"
                        }`}
                      >
                        {step.label}
                      </p>

                      {history?.createdAt && (
                        <p className="mt-1 text-[11px] leading-4 text-gray-500 dark:text-gray-400">
                          {formatDate(history.createdAt)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* MOBILE TRACKING */}
            <div className="space-y-0 md:hidden">
              {STATUS_STEPS.map((step, index) => {
                const Icon = step.icon;
                const completed = index <= currentIndex;
                const history = getLatestHistory(order, step.key);
                const isLast = index === STATUS_STEPS.length - 1;

                return (
                  <div key={step.key} className="flex gap-3">
                    <div className="flex w-10 shrink-0 flex-col items-center">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          completed
                            ? "bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#d4af37]/15 dark:text-[#d4af37]"
                            : "bg-gray-100 text-gray-400 dark:bg-white/5 dark:text-gray-500"
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>

                      {!isLast && (
                        <div
                          className={`my-1 min-h-7 w-0.5 flex-1 ${
                            completed
                              ? "bg-[#d4af37]"
                              : "bg-gray-200 dark:bg-white/10"
                          }`}
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 pb-5">
                      <p
                        className={`text-sm font-bold ${
                          completed
                            ? "text-gray-900 dark:text-white"
                            : "text-gray-400 dark:text-gray-500"
                        }`}
                      >
                        {step.label}
                      </p>

                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {history?.message || step.description}
                      </p>

                      {history?.createdAt && (
                        <p className="mt-1 text-[11px] text-[#a17d1e] dark:text-[#d4af37]">
                          {formatDate(history.createdAt)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ====================================================
            MAIN CONTENT
        ==================================================== */}

        <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-3 lg:gap-6">
          {/* PRODUCTS */}
          <section className="min-w-0 overflow-hidden rounded-2xl border border-[#e5dfd0] bg-white shadow-sm dark:border-[#3a3324] dark:bg-[#151515] lg:col-span-2">
            <div className="border-b border-[#eee9dd] p-4 dark:border-[#302b20] sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                    Ordered Products
                  </h2>

                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
                    {totalItems} item{totalItems === 1 ? "" : "s"} in this order
                  </p>
                </div>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#242019] dark:text-[#d4af37]">
                  <Package className="h-5 w-5" />
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#eee9dd] dark:divide-[#302b20]">
              {order.items?.map((item, index) => {
                const itemTotal =
                  Number(item.price || 0) * Number(item.quantity || 0);

                return (
                  <div
                    key={item._id || `${item.product}-${index}`}
                    className="flex min-w-0 items-start gap-3 p-3 sm:items-center sm:gap-4 sm:p-5"
                  >
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#eee9dd] bg-[#f5f3ed] dark:border-[#3a3324] dark:bg-[#242424] sm:h-24 sm:w-24">
                      <Image
                        src={item.image || "/placeholder.png"}
                        alt={item.name || "Ordered product"}
                        fill
                        sizes="(max-width: 640px) 64px, 96px"
                        className="object-cover"
                        unoptimized
                        onError={(event) => {
                          event.currentTarget.src = "/placeholder.png";
                        }}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 text-sm font-bold leading-5 text-gray-900 dark:text-white sm:text-base">
                        {item.name}
                      </h3>

                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
                        Quantity: {item.quantity}
                      </p>

                      <p className="mt-1 text-xs font-medium text-gray-600 dark:text-gray-300 sm:text-sm">
                        Unit Price: {formatPrice(item.price)}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-sm font-extrabold text-gray-900 dark:text-white sm:text-base">
                        {formatPrice(itemTotal)}
                      </p>
                      <p className="mt-1 text-[10px] text-gray-400 sm:text-xs">
                        Item Total
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* RIGHT SIDEBAR */}
          <aside className="min-w-0 space-y-5">
            {/* PAYMENT SUMMARY */}
            <section className="rounded-2xl border border-[#e5dfd0] bg-white p-4 shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-5">
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#242019] dark:text-[#d4af37]">
                  <Receipt className="h-5 w-5" />
                </div>

                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Payment Summary
                </h2>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-gray-400">
                    Items Total
                  </span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {formatPrice(itemsTotal)}
                  </span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-gray-400">
                    Shipping
                  </span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {formatPrice(shippingPrice)}
                  </span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-gray-400">Tax</span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {formatPrice(taxPrice)}
                  </span>
                </div>

                <div className="border-t border-dashed border-[#e5dfd0] pt-4 dark:border-[#3a3324]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-gray-900 dark:text-white">
                      Grand Total
                    </span>

                    <span className="text-xl font-extrabold text-[#a17d1e] dark:text-[#d4af37]">
                      {formatPrice(totalPrice)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 rounded-xl bg-[#faf7ec] p-3 dark:bg-[#242019]">
                <div className="flex items-center gap-2 text-[#927019] dark:text-[#d4af37]">
                  <ShieldCheck className="h-4 w-4" />
                  <span className="text-xs font-bold">
                    Order amount summary
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-5 text-gray-500 dark:text-gray-400">
                  This summary reflects the amount recorded for your order.
                </p>
              </div>
            </section>

            {/* PAYMENT DETAILS */}
            <section className="rounded-2xl border border-[#e5dfd0] bg-white p-4 shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#242019] dark:text-[#d4af37]">
                  <CreditCard className="h-5 w-5" />
                </div>

                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Payment Details
                </h2>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-gray-400">
                    Method
                  </span>
                  <span className="font-bold uppercase text-gray-800 dark:text-gray-200">
                    {paymentMethod}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-gray-500 dark:text-gray-400">
                    Payment Status
                  </span>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      isPaid
                        ? "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400"
                        : "bg-yellow-100 text-yellow-800 dark:bg-yellow-500/15 dark:text-yellow-400"
                    }`}
                  >
                    {getStatusLabel(paymentStatus)}
                  </span>
                </div>

                {payment?.paidAt && (
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 dark:text-gray-400">
                      Paid On
                    </span>
                    <span className="text-right font-medium text-gray-800 dark:text-gray-200">
                      {formatDate(payment.paidAt)}
                    </span>
                  </div>
                )}

                {(payment?.transactionId || payment?.razorpayPaymentId) && (
                  <div className="border-t border-[#eee9dd] pt-3 dark:border-[#302b20]">
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Transaction ID
                    </p>
                    <p className="mt-1 break-all text-xs font-medium text-gray-800 dark:text-gray-200">
                      {payment.transactionId || payment.razorpayPaymentId}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* DELIVERY ADDRESS */}
            <section className="rounded-2xl border border-[#e5dfd0] bg-white p-4 shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-5">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#242019] dark:text-[#d4af37]">
                  <MapPin className="h-5 w-5" />
                </div>

                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Delivery Address
                </h2>
              </div>

              <div className="space-y-2 break-words text-sm text-gray-600 dark:text-gray-300">
                <p className="font-bold text-gray-900 dark:text-white">
                  {order.shippingAddress?.fullName || "—"}
                </p>

                <p>{order.shippingAddress?.address || "—"}</p>

                <p>
                  {[order.shippingAddress?.city, order.shippingAddress?.region]
                    .filter(Boolean)
                    .join(", ")}
                </p>

                <p>PIN: {order.shippingAddress?.postalCode || "—"}</p>

                <p>{order.shippingAddress?.country || "India"}</p>

                {order.shippingAddress?.phone && (
                  <a
                    href={`tel:${order.shippingAddress.phone}`}
                    className="mt-3 inline-flex min-h-10 items-center gap-2 font-semibold text-[#a17d1e] dark:text-[#d4af37]"
                  >
                    <Phone className="h-4 w-4" />
                    {order.shippingAddress.phone}
                  </a>
                )}
              </div>
            </section>
          </aside>
        </div>

        {/* ====================================================
            ORDER HISTORY
        ==================================================== */}

        {order.statusHistory && order.statusHistory.length > 0 && (
          <section className="mt-6 rounded-2xl border border-[#e5dfd0] bg-white p-4 shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-6">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              Order Activity
            </h2>

            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Updates recorded for this order.
            </p>

            <div className="mt-5 space-y-4">
              {[...order.statusHistory]
                .sort(
                  (a, b) =>
                    new Date(b.createdAt || 0).getTime() -
                    new Date(a.createdAt || 0).getTime()
                )
                .map((history, index) => (
                  <div
                    key={
                      history._id ||
                      `${history.status}-${history.createdAt}-${index}`
                    }
                    className="flex gap-3"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#242019] dark:text-[#d4af37]">
                      <Clock3 className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1 border-b border-[#eee9dd] pb-4 dark:border-[#302b20]">
                      <p className="text-sm font-bold text-gray-900 dark:text-white">
                        {getStatusLabel(history.status)}
                      </p>

                      {history.message && (
                        <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">
                          {history.message}
                        </p>
                      )}

                      <p className="mt-1 text-[11px] text-gray-400">
                        {formatDate(history.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* ====================================================
            FOOTER ACTIONS
        ==================================================== */}

        <div className="mt-7 grid grid-cols-1 gap-3 sm:flex sm:flex-row">
          <Link
            href="/orders"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-6 py-3 text-sm font-bold text-[#0b0b0b] transition hover:bg-[#b9952e]"
          >
            <ArrowLeft className="h-4 w-4" />
            View All Orders
          </Link>

          <Link
            href="/products"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#e5dfd0] bg-white px-6 py-3 text-sm font-semibold text-gray-800 transition hover:border-[#d4af37] hover:bg-[#faf7ec] dark:border-[#3a3324] dark:bg-[#151515] dark:text-gray-200 dark:hover:bg-[#242019]"
          >
            Continue Shopping
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </main>
  );
}
