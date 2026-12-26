"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/components/cart/CartContext";

export default function CartPage() {
  const { items, updateQuantity, removeFromCart, clearCart, subtotal } =
    useCart();

  return (
    <main className="min-h-screen min-w-0 overflow-x-clip bg-[#F8F7F3] dark:bg-[#0B0B0B]">
      <section className="mx-auto w-full max-w-7xl min-w-0 px-3 py-6 pb-24 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        {/* =====================================================
            HEADER
        ====================================================== */}

        <div className="mb-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#9A7410] dark:text-[#D4AF37] sm:text-sm">
            Shopping Cart
          </p>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Your Cart
          </h1>

          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-[#C6C6C6] sm:text-base">
            Review your selected products before checkout.
          </p>
        </div>

        {/* =====================================================
            EMPTY CART
        ====================================================== */}

        {items.length === 0 ? (
          <div className="rounded-2xl border border-[#E5DFD0] bg-white px-4 py-12 text-center shadow-sm dark:border-[#3A3324] dark:bg-[#111111] sm:rounded-3xl sm:px-6 sm:py-16">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#F5EBC8] text-[#9A7410] dark:bg-[#332A15] dark:text-[#D4AF37]">
              <ShoppingBag size={30} />
            </div>

            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Your cart is empty
            </h2>

            <p className="mx-auto mt-3 max-w-md text-slate-500 dark:text-slate-400">
              You haven&apos;t added any products yet. Explore our products and
              find something you like.
            </p>

            <Link
              href="/products"
              className="mt-7 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#D4AF37] px-6 py-3 font-semibold text-black transition hover:bg-[#C5A02E]"
            >
              Continue Shopping
            </Link>
          </div>
        ) : (
          /* =====================================================
             CART CONTENT
          ====================================================== */

          <div className="grid min-w-0 grid-cols-1 gap-5 sm:gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
            {/* =================================================
                PRODUCTS
            ================================================== */}

            <div className="space-y-4">
              {items.map((item) => {
                const product = item.product;

                const image = product.images?.[0] || "/placeholder-product.png";

                const itemTotal = Number(product.price) * item.quantity;

                const maxStock =
                  typeof product.stock === "number" &&
                  Number.isFinite(product.stock)
                    ? Math.max(0, product.stock)
                    : undefined;

                return (
                  <article
                    key={product._id}
                    className="min-w-0 rounded-2xl border border-[#E5DFD0] bg-white p-3 shadow-sm dark:border-[#3A3324] dark:bg-[#111111] sm:p-5"
                  >
                    <div className="flex min-w-0 flex-row items-start gap-3 sm:gap-5">
                      {/* IMAGE */}

                      <Link
                        href={`/products/${product.slug || product._id}`}
                        className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#F8F7F3] dark:bg-[#242019] min-[375px]:h-28 min-[375px]:w-28 sm:h-32 sm:w-32"
                      >
                        <Image
                          src={image}
                          alt={product.name}
                          fill
                          sizes="(max-width: 374px) 96px, (max-width: 639px) 112px, 128px"
                          className="object-contain p-3"
                        />
                      </Link>

                      {/* PRODUCT INFO */}

                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row">
                          <div className="min-w-0">
                            {product.category && (
                              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#9A7410] dark:text-[#D4AF37]">
                                {product.category}
                              </p>
                            )}

                            <Link
                              href={`/products/${product.slug || product._id}`}
                              className="line-clamp-3 break-words text-sm font-bold leading-5 text-slate-900 transition hover:text-[#9A7410] dark:text-white dark:hover:text-[#D4AF37] min-[375px]:text-base sm:text-lg"
                            >
                              {product.name}
                            </Link>

                            <p className="mt-2 text-sm font-semibold text-[#9A7410] dark:text-[#D4AF37] sm:text-base">
                              ₹{Number(product.price).toLocaleString("en-IN")}
                            </p>
                          </div>

                          {/* TOTAL */}

                          <div className="text-left sm:text-right">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              Total
                            </p>

                            <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                              ₹{itemTotal.toLocaleString("en-IN")}
                            </p>
                          </div>
                        </div>

                        {/* ACTIONS */}

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 sm:mt-5 sm:gap-4">
                          {/* QUANTITY */}

                          <div className="flex items-center rounded-xl border border-[#E5DFD0] dark:border-[#3A3324]">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${product.name}`}
                              disabled={item.quantity <= 1}
                              onClick={() =>
                                updateQuantity(
                                  product._id,
                                  Math.max(1, item.quantity - 1)
                                )
                              }
                              className="flex h-11 w-11 items-center justify-center text-slate-700 transition hover:bg-[#F5EBC8] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#C6C6C6] dark:hover:bg-[#242019]"
                            >
                              <Minus size={16} />
                            </button>

                            <span className="flex h-11 min-w-12 items-center justify-center border-x border-[#E5DFD0] px-3 text-sm font-bold text-slate-900 dark:border-[#3A3324] dark:text-white">
                              {item.quantity}
                            </span>

                            <button
                              type="button"
                              aria-label={`Increase quantity of ${product.name}`}
                              disabled={
                                maxStock !== undefined &&
                                item.quantity >= maxStock
                              }
                              onClick={() =>
                                updateQuantity(product._id, item.quantity + 1)
                              }
                              className="flex h-11 w-11 items-center justify-center text-slate-700 transition hover:bg-[#F5EBC8] disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#C6C6C6] dark:hover:bg-[#242019]"
                            >
                              <Plus size={16} />
                            </button>
                          </div>

                          {/* REMOVE */}

                          <button
                            type="button"
                            onClick={() => removeFromCart(product._id)}
                            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-red-600 transition hover:text-red-700 dark:text-red-400"
                          >
                            <Trash2 size={16} />
                            Remove
                          </button>
                        </div>

                        {/* STOCK */}

                        {maxStock !== undefined && (
                          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                            {maxStock > 0
                              ? `${maxStock} items available`
                              : "Currently out of stock"}
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* CLEAR CART */}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-sm font-semibold text-red-600 transition hover:text-red-700 dark:text-red-400"
                >
                  Clear Cart
                </button>
              </div>
            </div>

            {/* =================================================
                ORDER SUMMARY
            ================================================== */}

            <aside className="h-fit min-w-0 rounded-2xl border border-[#E5DFD0] bg-white p-4 shadow-sm dark:border-[#3A3324] dark:bg-[#111111] sm:p-6 lg:sticky lg:top-24">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Order Summary
              </h2>

              <div className="mt-6 space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 dark:text-slate-400">
                    Subtotal
                  </span>

                  <span className="font-semibold text-slate-900 dark:text-white">
                    ₹{subtotal.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 dark:text-slate-400">
                    Shipping
                  </span>

                  <span className="font-semibold text-green-600">
                    Calculated at checkout
                  </span>
                </div>

                <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold text-slate-900 dark:text-white">
                      Total
                    </span>

                    <span className="text-2xl font-extrabold text-[#9A7410] dark:text-[#D4AF37]">
                      ₹{subtotal.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
              </div>

              <Link
                href="/checkout"
                className="mt-7 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#D4AF37] px-4 py-3.5 text-sm font-bold text-black shadow-sm transition hover:bg-[#C5A02E] active:scale-[0.99] sm:px-6 sm:text-base"
              >
                Proceed to Checkout
              </Link>

              <Link
                href="/products"
                className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl border border-[#D4AF37] px-4 py-3.5 text-sm font-semibold text-[#765B0B] transition hover:bg-[#F5EBC8] dark:text-[#D4AF37] dark:hover:bg-[#242019] sm:px-6 sm:text-base"
              >
                Continue Shopping
              </Link>

              <p className="mt-5 text-center text-xs leading-5 text-slate-400">
                Secure checkout • Safe payment • Reliable delivery
              </p>
            </aside>
          </div>
        )}
      </section>
    </main>
  );
}

