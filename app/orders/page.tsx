"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Package,
  ShoppingBag,
  ChevronRight,
  RefreshCcw,
  AlertCircle,
  Truck,
  CreditCard,
  CalendarDays,
  Receipt,
  ArrowRight,
  CheckCircle2,
  Clock3,
  XCircle,
} from "lucide-react";

type OrderItem = {
  product?:
    | {
        _id?: string;
        name?: string;
        images?: string[];
        price?: number;
      }
    | string;
  productId?: string;
  name?: string;
  image?: string;
  price?: number;
  quantity: number;
};

type Order = {
  _id: string;
  orderId?: string;
  items: OrderItem[];
  itemsTotal?: number;
  shippingPrice?: number;
  taxPrice?: number;
  totalPrice?: number;
  subtotal?: number;
  shipping?: number;
  total?: number;
  status?: string;
  payment?: {
    method?: string;
    status?: string;
  };
  paymentStatus?: string;
  paymentMethod?: string;
  createdAt: string;
};

type OrdersResponse = {
  success?: boolean;
  message?: string;
  orders?: Order[];
  count?: number;
};

const formatCurrency = (value?: number) => {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
};

const formatDate = (date?: string) => {
  if (!date) return "Date unavailable";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date unavailable";
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getOrderStatus = (status = "") => {
  const value = status.toLowerCase();

  if (value.includes("deliver") || value.includes("completed")) {
    return {
      label: status,
      classes:
        "border-green-500/20 bg-green-500/10 text-green-700 dark:text-green-400",
      icon: CheckCircle2,
    };
  }

  if (value.includes("cancel") || value.includes("return")) {
    return {
      label: status,
      classes: "border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400",
      icon: XCircle,
    };
  }

  if (value.includes("ship")) {
    return {
      label: status,
      classes:
        "border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400",
      icon: Truck,
    };
  }

  if (
    value.includes("process") ||
    value.includes("confirm") ||
    value.includes("placed") ||
    value.includes("pack")
  ) {
    return {
      label: status,
      classes:
        "border-[#d4af37]/30 bg-[#d4af37]/10 text-[#9b7618] dark:text-[#d4af37]",
      icon: Clock3,
    };
  }

  return {
    label: status || "Processing",
    classes:
      "border-gray-300 bg-gray-100 text-gray-700 dark:border-white/10 dark:bg-white/5 dark:text-gray-300",
    icon: Clock3,
  };
};

const getPaymentLabel = (order: Order) => {
  const method = order.payment?.method || order.paymentMethod || "Unknown";
  const status = order.payment?.status || order.paymentStatus || "Pending";

  return {
    method: method.toUpperCase(),
    status,
  };
};

const getPaymentStyle = (status: string) => {
  const value = status.toLowerCase();

  if (
    value.includes("paid") ||
    value.includes("success") ||
    value.includes("completed")
  ) {
    return "bg-green-500/10 text-green-700 dark:text-green-400";
  }

  if (value.includes("fail") || value.includes("refund")) {
    return "bg-red-500/10 text-red-700 dark:text-red-400";
  }

  return "bg-[#d4af37]/10 text-[#9b7618] dark:text-[#d4af37]";
};

const getItemImage = (item: OrderItem) => {
  if (item.image) return item.image;

  if (
    item.product &&
    typeof item.product === "object" &&
    item.product.images?.[0]
  ) {
    return item.product.images[0];
  }

  return "/placeholder.png";
};

const getItemName = (item: OrderItem) => {
  if (item.name) return item.name;

  if (item.product && typeof item.product === "object") {
    return item.product.name || "Product";
  }

  return "Product";
};

const getItemPrice = (item: OrderItem) => {
  if (item.price !== undefined) return Number(item.price);

  if (item.product && typeof item.product === "object") {
    return Number(item.product.price ?? 0);
  }

  return 0;
};

function OrderSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading orders" aria-busy="true">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[1, 2].map((item) => (
          <div
            key={item}
            className="h-24 animate-pulse rounded-2xl bg-gray-200 dark:bg-white/5"
          />
        ))}
      </div>

      {[1, 2].map((item) => (
        <div
          key={item}
          className="animate-pulse overflow-hidden rounded-2xl border border-[#e5dfd0] bg-white dark:border-[#3a3324] dark:bg-[#151515]"
        >
          <div className="h-20 bg-gray-200 dark:bg-white/5" />
          <div className="space-y-4 p-5">
            <div className="h-16 rounded-xl bg-gray-200 dark:bg-white/5" />
            <div className="h-10 rounded-xl bg-gray-200 dark:bg-white/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

function OrderStatusBadge({ status }: { status?: string }) {
  const config = getOrderStatus(status);
  const StatusIcon = config.icon;

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold capitalize ${config.classes}`}
    >
      <StatusIcon className="h-3.5 w-3.5 shrink-0" />
      <span className="break-words">{config.label}</span>
    </span>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchOrders = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/orders", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
      });

      if (response.status === 401) {
        window.location.href = "/login?redirect=%2Forders";
        return;
      }

      let data: OrdersResponse;

      try {
        data = await response.json();
      } catch {
        throw new Error("Invalid server response. Please try again.");
      }

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to load your orders.");
      }

      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (err: unknown) {
      console.error("ORDERS FETCH ERROR:", err);

      setError(
        err instanceof Error ? err.message : "Unable to load your orders."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f8f7f3] px-3 py-6 dark:bg-[#0b0b0b] sm:px-6 sm:py-10">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8">
            <div className="h-3 w-24 animate-pulse rounded bg-gray-200 dark:bg-white/10" />
            <div className="mt-3 h-8 w-48 animate-pulse rounded bg-gray-200 dark:bg-white/10" />
            <div className="mt-3 h-4 w-64 max-w-full animate-pulse rounded bg-gray-200 dark:bg-white/10" />
          </div>
          <OrderSkeleton />
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#f8f7f3] px-4 py-12 dark:bg-[#0b0b0b]">
        <div
          role="alert"
          className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm dark:border-red-500/20 dark:bg-[#151515] sm:p-9"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
            <AlertCircle className="h-8 w-8" />
          </div>

          <h1 className="mt-5 text-xl font-bold text-gray-900 dark:text-white">
            Unable to load orders
          </h1>

          <p className="mt-2 break-words text-sm leading-6 text-gray-500 dark:text-gray-400">
            {error}
          </p>

          <button
            type="button"
            onClick={() => void fetchOrders()}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-5 py-3 text-sm font-bold text-[#0b0b0b] transition-colors hover:bg-[#b9952e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] focus-visible:ring-offset-2"
          >
            <RefreshCcw className="h-4 w-4" />
            Try Again
          </button>
        </div>
      </main>
    );
  }

  if (orders.length === 0) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#f8f7f3] px-4 py-12 dark:bg-[#0b0b0b]">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border border-[#e5dfd0] bg-[#f8f1dc] text-[#b18b22] dark:border-[#3a3324] dark:bg-[#242019] dark:text-[#d4af37]">
            <ShoppingBag className="h-11 w-11" />
          </div>

          <h1 className="mt-6 text-2xl font-bold text-gray-900 dark:text-white">
            No orders yet
          </h1>

          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-gray-500 dark:text-gray-400">
            You haven&apos;t placed any orders yet. Explore our products and
            find something you love.
          </p>

          <Link
            href="/products"
            className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-6 py-3 text-sm font-bold text-[#0b0b0b] transition-colors hover:bg-[#b9952e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
          >
            <ShoppingBag className="h-4 w-4" />
            Start Shopping
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
    );
  }

  const totalPurchaseValue = orders.reduce(
    (sum, order) => sum + Number(order.totalPrice ?? order.total ?? 0),
    0
  );

  return (
    <main className="min-h-screen overflow-x-clip bg-[#f8f7f3] pb-24 pt-5 dark:bg-[#0b0b0b] sm:py-10">
      <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#b18b22] dark:text-[#d4af37]">
              My Account
            </p>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
              My Orders
            </h1>

            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Track and manage your recent purchases.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchOrders(true)}
            disabled={refreshing}
            aria-label="Refresh orders"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#e5dfd0] bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:border-[#d4af37] hover:bg-[#faf7ec] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#3a3324] dark:bg-[#151515] dark:text-gray-200 dark:hover:bg-[#242019] sm:w-auto"
          >
            <RefreshCcw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing..." : "Refresh Orders"}
          </button>
        </header>

        <section
          className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
          aria-label="Order summary"
        >
          <div className="flex min-w-0 items-center gap-4 rounded-2xl border border-[#e5dfd0] bg-white p-4 shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f8f1dc] text-[#b18b22] dark:bg-[#242019] dark:text-[#d4af37]">
              <Package className="h-6 w-6" />
            </div>

            <div className="min-w-0">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Total Orders
              </p>
              <p className="mt-0.5 text-2xl font-bold text-gray-900 dark:text-white">
                {orders.length}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-4 rounded-2xl border border-[#e5dfd0] bg-white p-4 shadow-sm dark:border-[#3a3324] dark:bg-[#151515] sm:p-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f8f1dc] text-[#b18b22] dark:bg-[#242019] dark:text-[#d4af37]">
              <Receipt className="h-6 w-6" />
            </div>

            <div className="min-w-0">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Total Purchase Value
              </p>
              <p className="mt-0.5 break-words text-xl font-bold text-gray-900 dark:text-white">
                {formatCurrency(totalPurchaseValue)}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-5" aria-label="Your orders">
          {orders.map((order) => {
            const itemsTotal = Number(
              order.itemsTotal ??
                order.subtotal ??
                order.items?.reduce(
                  (sum, item) =>
                    sum + getItemPrice(item) * Number(item.quantity || 0),
                  0
                ) ??
                0
            );

            const shipping = Number(order.shippingPrice ?? order.shipping ?? 0);

            const tax = Number(order.taxPrice ?? 0);

            const orderTotal = Number(
              order.totalPrice ?? order.total ?? itemsTotal + shipping + tax
            );

            const payment = getPaymentLabel(order);

            return (
              <article
                key={order._id}
                className="min-w-0 overflow-hidden rounded-2xl border border-[#e5dfd0] bg-white shadow-sm transition-shadow duration-300 hover:shadow-lg dark:border-[#3a3324] dark:bg-[#151515]"
              >
                <div className="flex flex-col gap-4 border-b border-[#eee9dd] p-4 dark:border-[#302b20] sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-all text-sm font-bold text-gray-900 dark:text-white sm:text-base">
                        Order #
                        {order.orderId || order._id.slice(-8).toUpperCase()}
                      </h2>

                      <OrderStatusBadge status={order.status} />
                    </div>

                    <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
                      <CalendarDays className="h-4 w-4 shrink-0" />
                      Placed on {formatDate(order.createdAt)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-[#faf8f2] px-3 py-2 dark:bg-[#242019]/70 sm:block sm:bg-transparent sm:p-0 sm:text-right sm:dark:bg-transparent">
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Order Total
                    </p>

                    <p className="text-xl font-extrabold text-[#a17d1e] dark:text-[#d4af37]">
                      {formatCurrency(orderTotal)}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#eee9dd] dark:divide-[#302b20]">
                  {order.items?.map((item, index) => {
                    const image = getItemImage(item);
                    const name = getItemName(item);
                    const price = getItemPrice(item);
                    const quantity = Number(item.quantity || 0);

                    return (
                      <div
                        key={`${order._id}-${index}`}
                        className="flex min-w-0 items-start gap-3 p-3 sm:items-center sm:gap-4 sm:p-5"
                      >
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#eee9dd] bg-[#f5f3ed] dark:border-[#3a3324] dark:bg-[#242424] sm:h-20 sm:w-20">
                          <Image
                            src={image}
                            alt={name}
                            fill
                            sizes="(max-width: 640px) 64px, 80px"
                            unoptimized
                            className="object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 text-sm font-semibold leading-5 text-gray-900 dark:text-white sm:text-base">
                            {name}
                          </h3>

                          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">
                            Quantity: {quantity}
                          </p>

                          <p className="mt-1 text-sm font-semibold text-gray-700 dark:text-gray-300">
                            {formatCurrency(price)} / item
                          </p>
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-gray-900 dark:text-white sm:text-base">
                            {formatCurrency(price * quantity)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#eee9dd] bg-[#faf9f5] p-4 dark:border-[#302b20] dark:bg-[#101010] sm:p-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#242019] dark:text-[#d4af37]">
                          <CreditCard className="h-4 w-4" />
                        </div>

                        <div className="min-w-0">
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            Payment Method
                          </p>
                          <p className="break-words text-sm font-semibold text-gray-800 dark:text-gray-200">
                            {payment.method}
                          </p>
                          <span
                            className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold capitalize ${getPaymentStyle(payment.status)}`}
                          >
                            {payment.status}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f8f1dc] text-[#a17d1e] dark:bg-[#242019] dark:text-[#d4af37]">
                          <Truck className="h-4 w-4" />
                        </div>

                        <div>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            Shipping
                          </p>
                          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                            {formatCurrency(shipping)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e5dfd0] bg-white p-3 dark:border-[#3a3324] dark:bg-[#151515]">
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="text-gray-500 dark:text-gray-400">
                          Items Total
                        </span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {formatCurrency(itemsTotal)}
                        </span>
                      </div>

                      <div className="mt-2 flex justify-between gap-3 text-sm">
                        <span className="text-gray-500 dark:text-gray-400">
                          Shipping
                        </span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {formatCurrency(shipping)}
                        </span>
                      </div>

                      <div className="mt-2 flex justify-between gap-3 text-sm">
                        <span className="text-gray-500 dark:text-gray-400">
                          Tax
                        </span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {formatCurrency(tax)}
                        </span>
                      </div>

                      <div className="my-3 border-t border-dashed border-[#e5dfd0] dark:border-[#3a3324]" />

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                          Grand Total
                        </span>
                        <span className="text-lg font-extrabold text-[#a17d1e] dark:text-[#d4af37]">
                          {formatCurrency(orderTotal)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/orders/${order._id}`}
                    className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#b18b22] bg-[#242019] px-4 py-3 text-sm font-bold text-[#d4af37] transition-colors hover:bg-[#332b1b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] focus-visible:ring-offset-2 sm:w-auto sm:min-w-40"
                  >
                    View Order Details
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}
