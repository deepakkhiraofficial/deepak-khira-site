
"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ShoppingCart,
  Star,
  PackageOpen,
  RefreshCw,
  AlertCircle,
} from "lucide-react";

import {
  useCart,
  Product as CartProduct,
} from "@/components/cart/CartContext";

type Product = {
  _id: string;
  name: string;
  slug?: string;
  description?: string;
  category?: string;
  price: number;
  stock?: number;
  inStock?: boolean;
  images?: string[];
  featured?: boolean;
  status?: string;
  rating?: number;
};

type ProductsResponse = {
  success?: boolean;
  message?: string;
  products?: Product[];
  data?: Product[] | {
    products?: Product[];
    pagination?: {
      total?: number;
      totalPages?: number;
    };
  };
  pagination?: {
    total?: number;
    totalPages?: number;
  };
};

const PRODUCTS_LIMIT = 8;
const FALLBACK_IMAGE = "/placeholder.png";

export default function ProductsSection() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const { addToCart } = useCart();

  const loadProducts = useCallback(
    async (signal: AbortSignal) => {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          page: "1",
          limit: String(PRODUCTS_LIMIT),
          status: "active",
          sort: "-createdAt",
        });

        const response = await fetch(
          `/api/products?${params.toString()}`,
          {
            method: "GET",
            headers: {
              Accept: "application/json",
            },
            cache: "no-store",
            signal,
          }
        );

        const responseText = await response.text();

        let result: ProductsResponse;

        try {
          result = JSON.parse(responseText) as ProductsResponse;
        } catch {
          throw new Error(
            `Invalid API response. HTTP ${response.status}`
          );
        }

        if (!response.ok) {
          throw new Error(
            result.message ||
              `Products API returned ${response.status}`
          );
        }

        // Supports common API response formats:
        // { products: [...] }
        // { data: { products: [...] } }
        // { data: [...] }

        const nestedData = result.data;

        let productList: Product[] = [];

        if (Array.isArray(result.products)) {
          productList = result.products;
        } else if (Array.isArray(nestedData)) {
          productList = nestedData;
        } else if (
          nestedData &&
          Array.isArray(nestedData.products)
        ) {
          productList = nestedData.products;
        }

        if (
          result.success === false &&
          !Array.isArray(result.products) &&
          !Array.isArray(nestedData) &&
          !(nestedData && Array.isArray(nestedData.products))
        ) {
          throw new Error(
            result.message || "Unable to fetch products."
          );
        }

        // Remove invalid records and inactive products.
        const validProducts = productList.filter(
          (product) =>
            product &&
            typeof product._id === "string" &&
            typeof product.name === "string"
        );

        setProducts(validProducts);

      } catch (err) {
        if (
          err instanceof Error &&
          err.name === "AbortError"
        ) {
          return;
        }

        console.error("[PRODUCTS SECTION ERROR]", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load products. Please try again."
        );

      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();

    loadProducts(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadProducts, retryCount]);

  const handleRetry = () => {
    setRetryCount((previous) => previous + 1);
  };

  const getImage = (product: Product): string => {
    const firstImage = product.images?.find(
      (image) =>
        typeof image === "string" &&
        image.trim().length > 0
    );

    return firstImage || FALLBACK_IMAGE;
  };

  const getProductUrl = (product: Product): string => {
    return `/products/${product.slug || product._id}`;
  };

  const isAvailable = (product: Product): boolean => {
    if (product.status && product.status !== "active") {
      return false;
    }

    if (product.inStock === false) {
      return false;
    }

    if (typeof product.stock === "number") {
      return product.stock > 0;
    }

    return true;
  };

  const handleAddToCart = (product: Product) => {
    if (!isAvailable(product)) return;

    addToCart(product as CartProduct, 1);
  };

  const formatPrice = (price: number) => {
    return `₹${Number(price || 0).toLocaleString("en-IN")}`;
  };

  return (
    <section
      id="latest-products"
      aria-labelledby="latest-products-heading"
      className="bg-white py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

        {/* SECTION HEADER */}
        <div className="mb-8 flex flex-col gap-5 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">

          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5">
              <PackageOpen
                size={15}
                className="text-blue-600"
                aria-hidden="true"
              />

              <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                New Arrivals
              </span>
            </div>

            <h2
              id="latest-products-heading"
              className="mt-4 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl lg:text-4xl"
            >
              Latest Products
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500 sm:text-base">
              Discover quality products at great prices.
              Explore our latest collection and shop online
              with confidence.
            </p>
          </div>

          <Link
            href="/products"
            className="inline-flex w-fit items-center justify-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-800 transition hover:border-blue-600 hover:bg-blue-50 hover:text-blue-700"
          >
            View All Products
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>

        {/* LOADING SKELETON */}
        {loading && (
          <div
            className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4"
            aria-label="Loading products"
            aria-busy="true"
          >
            {Array.from({ length: PRODUCTS_LIMIT }).map(
              (_, index) => (
                <div
                  key={index}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                >
                  <div className="aspect-square animate-pulse bg-slate-100" />

                  <div className="space-y-3 p-3 sm:p-4">
                    <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                    <div className="h-4 animate-pulse rounded bg-slate-100" />
                    <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                    <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {/* ERROR STATE */}
        {!loading && error && (
          <div
            className="rounded-2xl border border-red-200 bg-red-50 px-5 py-10 text-center"
            role="alert"
          >
            <AlertCircle
              size={38}
              className="mx-auto text-red-500"
            />

            <h3 className="mt-4 text-lg font-bold text-red-800">
              Products unavailable
            </h3>

            <p className="mx-auto mt-2 max-w-lg break-words text-sm text-red-600">
              {error}
            </p>

            <button
              type="button"
              onClick={handleRetry}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-700"
            >
              <RefreshCw size={16} />
              Try Again
            </button>
          </div>
        )}

        {/* PRODUCT GRID */}
        {!loading && !error && products.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {products.map((product, index) => {
              const available = isAvailable(product);
              const image = getImage(product);
              const rating = Number(product.rating || 0);
              const productUrl = getProductUrl(product);

              return (
                <article
                  key={product._id}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl sm:rounded-2xl"
                >
                  {/* PRODUCT IMAGE */}
                  <Link
                    href={productUrl}
                    className="relative block aspect-square overflow-hidden bg-slate-50"
                    aria-label={`View ${product.name}`}
                  >
                    <Image
                      src={image}
                      alt={`${product.name}${product.category ? ` - ${product.category}` : ""}`}
                      fill
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                      className="object-contain p-2 transition duration-500 group-hover:scale-105 sm:p-4"
                      priority={index === 0}
                      quality={85}
                    />

                    {product.featured && (
                      <span className="absolute bottom-2 left-2 rounded-full bg-slate-950 px-2 py-1 text-[9px] font-bold text-white sm:bottom-3 sm:left-3 sm:text-[10px]">
                        FEATURED
                      </span>
                    )}

                    {!available && (
                      <span className="absolute right-2 top-2 rounded-full bg-red-600 px-2 py-1 text-[9px] font-bold text-white sm:right-3 sm:top-3 sm:text-[10px]">
                        OUT OF STOCK
                      </span>
                    )}

                    {available && (
                      <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-1 text-[9px] font-bold text-green-700 shadow-sm sm:left-3 sm:top-3 sm:text-[10px]">
                        IN STOCK
                      </span>
                    )}
                  </Link>

                  {/* PRODUCT DETAILS */}
                  <div className="flex flex-1 flex-col p-3 sm:p-4">

                    {product.category && (
                      <p className="truncate text-[10px] font-bold uppercase tracking-wider text-blue-600 sm:text-xs">
                        {product.category}
                      </p>
                    )}

                    <Link
                      href={productUrl}
                      className="mt-1"
                    >
                      <h3 className="line-clamp-2 min-h-10 text-xs font-bold leading-5 text-slate-900 transition group-hover:text-blue-600 sm:text-sm lg:text-base">
                        {product.name}
                      </h3>
                    </Link>

                    {/* RATING */}
                    <div className="mt-2 flex min-h-5 items-center gap-1">
                      {rating > 0 ? (
                        <>
                          <Star
                            size={14}
                            className="fill-yellow-400 text-yellow-400"
                            aria-hidden="true"
                          />

                          <span className="text-xs font-semibold text-slate-700">
                            {rating.toFixed(1)}/5
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 sm:text-xs">
                          No ratings yet
                        </span>
                      )}
                    </div>

                    {/* PRICE */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
                      <p className="text-base font-extrabold text-slate-950 sm:text-lg">
                        {formatPrice(product.price)}
                      </p>

                      {available &&
                        typeof product.stock === "number" &&
                        product.stock <= 10 && (
                          <span className="text-[9px] font-semibold text-orange-600 sm:text-[10px]">
                            Only {product.stock} left
                          </span>
                        )}
                    </div>

                    {/* ADD TO CART */}
                    <button
                      type="button"
                      disabled={!available}
                      onClick={() => handleAddToCart(product)}
                      aria-label={
                        available
                          ? `Add ${product.name} to cart`
                          : `${product.name} is out of stock`
                      }
                      className="mt-auto flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-2 py-2.5 text-[11px] font-bold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 sm:mt-4 sm:rounded-xl sm:px-3 sm:text-sm"
                    >
                      <ShoppingCart
                        size={15}
                        aria-hidden="true"
                      />

                      {available ? "Add to Cart" : "Out of Stock"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* EMPTY STATE */}
        {!loading && !error && products.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-14 text-center">
            <PackageOpen
              size={42}
              className="mx-auto text-slate-400"
            />

            <h3 className="mt-4 text-lg font-bold text-slate-900">
              No products available
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Our product collection is being updated.
              Please check back soon.
            </p>

            <Link
              href="/products"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-600"
            >
              Browse Products
              <ArrowRight size={17} />
            </Link>
          </div>
        )}

        {/* BOTTOM CTA */}
        {!loading && !error && products.length > 0 && (
          <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl bg-slate-950 px-5 py-6 sm:mt-10 sm:flex-row sm:items-center sm:px-8">
            <div>
              <h3 className="text-base font-bold text-white sm:text-lg">
                Looking for something specific?
              </h3>

              <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                Explore our complete collection of products.
              </p>
            </div>

            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-blue-50"
            >
              Explore All Products
              <ArrowRight size={17} />
            </Link>
          </div>
        )}

      </div>
    </section>
  );
}
