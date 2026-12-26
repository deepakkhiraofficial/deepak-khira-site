"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";
import {
  ShoppingCart,
  Zap,
  Minus,
  Plus,
  PackageCheck,
  PackageX,
  Star,
  ShieldCheck,
  Truck,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  Expand,
  Images,
} from "lucide-react";

import { useCart } from "@/components/cart/CartContext";
import type { Product } from "@/components/cart/CartContext";

interface ProductDetailProps {
  product: Product;
}

interface DescriptionSection {
  title: string;
  items: { label: string; value: string }[];
}

function parseProductDescription(description: string): DescriptionSection[] {
  const lines = description
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const sectionHeadings = new Set(["in the box", "general"]);
  const sections: DescriptionSection[] = [];
  let currentSection: DescriptionSection = {
    title: "Product Details",
    items: [],
  };

  let index = 0;
  while (index < lines.length) {
    const currentLine = lines[index];

    if (sectionHeadings.has(currentLine.toLowerCase())) {
      if (currentSection.items.length > 0) sections.push(currentSection);
      currentSection = { title: currentLine, items: [] };
      index += 1;
      continue;
    }

    const nextLine = lines[index + 1];
    if (nextLine && !sectionHeadings.has(nextLine.toLowerCase())) {
      currentSection.items.push({ label: currentLine, value: nextLine });
      index += 2;
    } else {
      currentSection.items.push({ label: currentLine, value: "—" });
      index += 1;
    }
  }

  if (currentSection.items.length > 0) sections.push(currentSection);
  return sections;
}

function normalizeImages(images: unknown): string[] {
  if (!Array.isArray(images)) return [];

  const seen = new Set<string>();
  return images
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((url) => {
      if (!url || seen.has(url)) return false;
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
          return false;
        seen.add(url);
        return true;
      } catch {
        return false;
      }
    });
}

const FALLBACK_IMAGE = "/placeholder-product.png";

export default function ProductDetail({ product }: ProductDetailProps) {
  const router = useRouter();
  const { addToCart } = useCart();

  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [buying, setBuying] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Set<string>>(
    () => new Set()
  );
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [generalDetailsExpanded, setGeneralDetailsExpanded] = useState(false);

  const images = useMemo(
    () => normalizeImages(product.images),
    [product.images]
  );
  const activeImage = images[selectedImageIndex] || images[0] || FALLBACK_IMAGE;
  const displayImage = failedImages.has(activeImage)
    ? FALLBACK_IMAGE
    : activeImage;

  const isAvailable =
    product.status === "active" &&
    product.inStock === true &&
    Number(product.stock) > 0;
  const safeStock = Math.max(0, Number(product.stock) || 0);
  const price = Number(product.price) || 0;
  const formattedPrice = price.toLocaleString("en-IN");
  const rating = Math.min(5, Math.max(0, Number(product.rating) || 0));
  const roundedRating = Math.round(rating);
  const descriptionSections = useMemo(
    () => parseProductDescription(product.description || ""),
    [product.description]
  );
  const generalDescriptionSections = useMemo(
    () =>
      descriptionSections.filter(
        (section) => section.title.trim().toLowerCase() === "general"
      ),
    [descriptionSections]
  );
  const primaryDescriptionSections = useMemo(
    () =>
      descriptionSections.filter(
        (section) => section.title.trim().toLowerCase() !== "general"
      ),
    [descriptionSections]
  );

  useEffect(() => {
    setSelectedImageIndex(0);
    setQuantity(1);
    setFailedImages(new Set());
    setLightboxOpen(false);
    setGeneralDetailsExpanded(false);
  }, [product._id]);

  const showPreviousImage = useCallback(() => {
    if (images.length < 2) return;
    setSelectedImageIndex(
      (current) => (current - 1 + images.length) % images.length
    );
  }, [images.length]);

  const showNextImage = useCallback(() => {
    if (images.length < 2) return;
    setSelectedImageIndex((current) => (current + 1) % images.length);
  }, [images.length]);

  useEffect(() => {
    if (!lightboxOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxOpen(false);
      if (event.key === "ArrowLeft") showPreviousImage();
      if (event.key === "ArrowRight") showNextImage();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, showNextImage, showPreviousImage]);

  const markImageFailed = (url: string) => {
    setFailedImages((previous) => {
      const updated = new Set(previous);
      updated.add(url);
      return updated;
    });
  };

  const decreaseQuantity = () =>
    setQuantity((previous) => Math.max(1, previous - 1));
  const increaseQuantity = () =>
    setQuantity((previous) => Math.min(safeStock, previous + 1));

  const getCartProduct = (): Product | null => {
    if (!product || typeof product !== "object") return null;
    if (!product._id || !product.name || !product.slug) return null;
    if (!Number.isFinite(price) || price < 0) return null;

    return {
      _id: product._id,
      name: product.name,
      slug: product.slug,
      description: product.description || "",
      category: product.category || "",
      price,
      stock: safeStock,
      inStock: product.inStock === true,
      images,
      featured: product.featured === true,
      status: product.status,
      rating,
      popularityScore: Number(product.popularityScore) || 0,
    };
  };

  const validatePurchase = (message: string) => {
    if (!isAvailable) {
      toast.error("Product is currently out of stock.");
      return null;
    }
    if (quantity < 1 || quantity > safeStock) {
      toast.error("Selected quantity is not available.");
      return null;
    }
    const cartProduct = getCartProduct();
    if (!cartProduct) {
      console.error("INVALID PRODUCT PASSED TO CART:", product);
      toast.error(message);
      return null;
    }
    return cartProduct;
  };

  const handleAddToCart = () => {
    if (adding || buying) return;
    const cartProduct = validatePurchase("Unable to add this product to cart.");
    if (!cartProduct) return;

    try {
      setAdding(true);
      addToCart(cartProduct, quantity);
      toast.success(`${quantity} × ${product.name} added to cart`);
    } catch (error) {
      console.error("ADD TO CART ERROR:", error);
      toast.error("Unable to add product to cart.");
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = () => {
    if (buying || adding) return;
    const cartProduct = validatePurchase(
      "Unable to proceed with this product."
    );
    if (!cartProduct) return;

    try {
      setBuying(true);
      addToCart(cartProduct, quantity);
      router.push("/cart");
    } catch (error) {
      console.error("BUY NOW ERROR:", error);
      toast.error("Unable to proceed.");
      setBuying(false);
    }
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX === null) return;
    const delta = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) > 45) {
      if (delta > 0) showPreviousImage();
      else showNextImage();
    }
    setTouchStartX(null);
  };

  return (
    <main className="min-h-screen min-w-0 overflow-x-clip bg-[#F8F7F3] text-slate-900 dark:bg-[#0B0B0B] dark:text-white">
      <div className="mx-auto w-full max-w-7xl min-w-0 px-3 pt-2.5 sm:px-6 sm:pt-3 lg:px-8">
        <nav
          aria-label="Breadcrumb"
          className="text-xs text-slate-500 dark:text-[#C6C6C6] sm:text-sm"
        >
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <button
                type="button"
                onClick={() => router.push("/")}
                className="transition hover:text-[#B8941F] dark:hover:text-[#D4AF37]"
              >
                Home
              </button>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <button
                type="button"
                onClick={() => router.push("/products")}
                className="transition hover:text-[#B8941F] dark:hover:text-[#D4AF37]"
              >
                Products
              </button>
            </li>
            <li aria-hidden="true">/</li>
            <li
              aria-current="page"
              className="min-w-0 max-w-[55vw] truncate font-medium text-slate-700 dark:text-[#C6C6C6] sm:max-w-[360px]"
            >
              {product.name}
            </li>
          </ol>
        </nav>
      </div>

      <section className="mx-auto w-full max-w-7xl min-w-0 px-2.5 py-3 pb-24 sm:px-6 sm:py-5 sm:pb-28 lg:px-8 lg:py-6">
        <div className="grid min-w-0 grid-cols-1 items-start gap-3.5 sm:gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-8 xl:gap-10">
          {/* Product image gallery */}
          <section
            aria-label="Product image gallery"
            className="min-w-0 overflow-hidden rounded-xl border border-[#E5DFD0] bg-white shadow-sm dark:border-[#3A3324] dark:bg-[#111111] sm:rounded-2xl lg:rounded-3xl"
          >
            <div className="relative bg-[#F8F7F3] p-2 dark:bg-[#171717] sm:p-4">
              {product.featured && (
                <span className="absolute left-4 top-4 z-10 rounded-full bg-[#D4AF37] px-3 py-2 text-xs font-bold uppercase tracking-wide text-black shadow-lg sm:left-6 sm:top-6">
                  Featured
                </span>
              )}
              <div
                className="relative mx-auto flex aspect-[1/0.92] w-full max-w-[680px] sm:aspect-square touch-pan-y items-center justify-center overflow-hidden rounded-xl bg-white dark:bg-[#1B1B1B]"
                onTouchStart={(event) =>
                  setTouchStartX(event.touches[0].clientX)
                }
                onTouchEnd={handleTouchEnd}
              >
                <Image
                  key={displayImage}
                  src={displayImage}
                  alt={`${product.name} - image ${selectedImageIndex + 1}`}
                  fill
                  priority
                  sizes="(max-width: 1023px) 100vw, 52vw"
                  className="cursor-zoom-in object-contain p-2.5 transition-opacity duration-500 ease-in-out sm:p-7 lg:p-9"
                  onClick={() => setLightboxOpen(true)}
                  onError={() => markImageFailed(activeImage)}
                />

                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Open image zoom"
                  className="absolute bottom-3 right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white/90 text-slate-900 shadow-md transition hover:bg-[#D4AF37]"
                >
                  <Expand size={17} />
                </button>
              </div>
              {images.length > 1 && (
                <div
                  className="flex items-center justify-center gap-2 pt-3"
                  aria-label="Choose product image"
                >
                  {images.map((imageUrl, index) => (
                    <button
                      key={`dot-${imageUrl}-${index}`}
                      type="button"
                      onClick={() => setSelectedImageIndex(index)}
                      aria-label={`Show image ${index + 1} of ${images.length}`}
                      aria-current={
                        selectedImageIndex === index ? "true" : undefined
                      }
                      className={`h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#171717] ${selectedImageIndex === index ? "w-6 bg-[#D4AF37]" : "w-1.5 bg-slate-300 hover:bg-[#B8941F] dark:bg-slate-600"}`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#E5DFD0] p-2.5 dark:border-[#3A3324] sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Images size={16} /> Product images
                </p>
                <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {images.length ? selectedImageIndex + 1 : 0} / {images.length}
                </span>
              </div>
              {images.length > 0 ? (
                <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
                  {images.map((imageUrl, index) => {
                    const thumbnailSrc = failedImages.has(imageUrl)
                      ? FALLBACK_IMAGE
                      : imageUrl;
                    return (
                      <button
                        key={`${imageUrl}-${index}`}
                        type="button"
                        onClick={() => setSelectedImageIndex(index)}
                        aria-label={`Show product image ${index + 1}`}
                        aria-pressed={selectedImageIndex === index}
                        className={`relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-lg border-2 bg-white transition sm:h-20 sm:w-20 ${selectedImageIndex === index ? "border-[#D4AF37] ring-2 ring-[#D4AF37]/20" : "border-slate-200 hover:border-[#D4AF37]/60 dark:border-[#3A3324]"}`}
                      >
                        <Image
                          src={thumbnailSrc}
                          alt={`${product.name} thumbnail ${index + 1}`}
                          fill
                          sizes="80px"
                          className="object-contain p-1.5"
                          onError={() => markImageFailed(imageUrl)}
                        />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-[#3A3324] dark:text-slate-400">
                  <Images size={20} /> No product images available.
                </div>
              )}
            </div>
          </section>

          {/* Product information */}
          <section className="min-w-0 rounded-xl border border-[#E5DFD0] bg-white p-3 shadow-sm dark:border-[#3A3324] dark:bg-[#111111] sm:rounded-2xl sm:p-5 lg:rounded-3xl lg:p-7">
            <div className="mb-4">
              <span className="inline-flex max-w-full rounded-full bg-[#F5EBC8] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#765B0B] dark:bg-[#332A15] dark:text-[#E7C85A] sm:px-3 sm:text-xs">
                {product.category}
              </span>
            </div>

            <h1 className="break-words text-base font-extrabold leading-snug tracking-tight text-slate-900 dark:text-white min-[380px]:text-lg sm:text-xl lg:text-2xl">
              {product.name}
            </h1>

            <div
              className="mt-2.5 flex flex-wrap items-center gap-2 sm:mt-3 sm:gap-3"
              aria-label={
                rating > 0 ? `Rated ${rating} out of 5` : "No ratings yet"
              }
            >
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Star
                    key={index}
                    size={16}
                    className={
                      index < roundedRating
                        ? "fill-yellow-400 text-yellow-400"
                        : "text-slate-300 dark:text-slate-600"
                    }
                  />
                ))}
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 sm:text-sm">
                {rating > 0 ? `${rating.toFixed(1)} / 5` : "No ratings yet"}
              </span>
            </div>

            <div className="mt-5 border-b border-[#E5DFD0] pb-5 dark:border-[#3A3324]">
              <span className="text-xl font-extrabold tracking-tight text-[#9A7410] dark:text-[#D4AF37] sm:text-2xl lg:text-3xl">
                ₹{formattedPrice}
              </span>
            </div>

            <div className="mt-6 border-t border-[#E5DFD0] pt-5 dark:border-[#3A3324]">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] sm:text-[11px] sm:tracking-[0.18em] text-[#9A7410] dark:text-[#D4AF37]">
                    Product information
                  </p>
                  <h2 className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white sm:text-base lg:text-lg">
                    Description & specifications
                  </h2>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400 sm:text-xs sm:leading-5">
                    Important product details to help you make the right choice.
                  </p>
                </div>
                {descriptionSections.length > 0 && (
                  <span className="rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-1 text-[11px] font-semibold text-[#8A6810] dark:text-[#D4AF37]">
                    {descriptionSections.reduce(
                      (total, section) => total + section.items.length,
                      0
                    )}{" "}
                    details
                  </span>
                )}
              </div>

              {primaryDescriptionSections.length > 0 ? (
                <div className="space-y-3">
                  {primaryDescriptionSections.map((section, sectionIndex) => (
                    <section
                      key={`${section.title}-${sectionIndex}`}
                      className="overflow-hidden rounded-xl border border-[#E5DFD0] bg-white shadow-sm dark:border-[#3A3324] dark:bg-[#171717]"
                    >
                      <h3 className="flex items-center justify-between gap-3 border-b border-[#E5DFD0] bg-[#F8F3E3] px-3 py-2.5 text-xs font-bold text-[#765B0B] sm:px-4 sm:py-3 sm:text-sm dark:border-[#3A3324] dark:bg-[#332A15] dark:text-[#E7C85A]">
                        <span>{section.title}</span>
                        <span className="text-[10px] font-semibold opacity-70">
                          {section.items.length} items
                        </span>
                      </h3>
                      <dl className="divide-y divide-[#EEE9DE] dark:divide-[#3A3324]">
                        {section.items.map((item, itemIndex) => (
                          <div
                            key={`${item.label}-${itemIndex}`}
                            className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-2 px-2.5 py-2 sm:gap-3 sm:px-4 sm:py-3"
                          >
                            <dt className="min-w-0 break-words text-[11px] font-medium leading-4 text-slate-500 dark:text-[#AFAFAF] sm:text-xs sm:leading-5">
                              {item.label}
                            </dt>
                            <dd className="min-w-0 break-words text-right text-xs font-semibold leading-4 text-slate-900 dark:text-white sm:text-sm sm:leading-5">
                              {item.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                </div>
              ) : descriptionSections.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#D9D2C3] bg-[#F8F7F3] p-4 text-sm leading-6 text-slate-600 dark:border-[#3A3324] dark:bg-[#171717] dark:text-slate-300">
                  {product.description ||
                    "Product details will be updated soon."}
                </p>
              ) : null}

              {generalDescriptionSections.length > 0 && (
                <div className="mt-3 overflow-hidden rounded-xl border border-[#E5DFD0] bg-white shadow-sm dark:border-[#3A3324] dark:bg-[#171717]">
                  {generalDetailsExpanded && (
                    <div className="border-b border-[#E5DFD0] bg-white dark:border-[#3A3324] dark:bg-[#171717]">
                      {generalDescriptionSections.map(
                        (section, sectionIndex) => (
                          <div key={`${section.title}-${sectionIndex}`}>
                            <h3 className="border-b border-[#E5DFD0] bg-[#F8F3E3] px-3 py-2.5 text-xs font-bold text-[#765B0B] sm:px-4 sm:py-3 sm:text-sm dark:border-[#3A3324] dark:bg-[#332A15] dark:text-[#E7C85A]">
                              {section.title}
                            </h3>
                            <dl className="divide-y divide-[#EEE9DE] dark:divide-[#3A3324]">
                              {section.items.map((item, itemIndex) => (
                                <div
                                  key={`${item.label}-${itemIndex}`}
                                  className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-2 px-2.5 py-2 sm:gap-3 sm:px-4 sm:py-3"
                                >
                                  <dt className="min-w-0 break-words text-[11px] font-medium leading-4 text-slate-500 dark:text-[#AFAFAF] sm:text-xs sm:leading-5">
                                    {item.label}
                                  </dt>
                                  <dd className="min-w-0 break-words text-right text-xs font-semibold leading-4 text-slate-900 dark:text-white sm:text-sm sm:leading-5">
                                    {item.value}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        )
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setGeneralDetailsExpanded((expanded) => !expanded)
                    }
                    aria-expanded={generalDetailsExpanded}
                    aria-controls="general-product-details"
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold text-[#8A6810] transition hover:bg-[#FBF7EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] dark:text-[#D4AF37] dark:hover:bg-[#242019]"
                  >
                    <span>
                      {generalDetailsExpanded
                        ? "Show less information"
                        : "Read more information"}
                    </span>
                    {generalDetailsExpanded ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </button>
                  <span id="general-product-details" className="sr-only">
                    General product specifications
                  </span>
                </div>
              )}
            </div>

            <div className="mt-6">
              {isAvailable ? (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 sm:text-sm">
                  <PackageCheck size={18} /> <span>In Stock</span>
                  <span aria-hidden="true">•</span>
                  <span>{safeStock} available</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-xl bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-400 sm:text-sm">
                  <PackageX size={18} /> Out of Stock
                </div>
              )}
            </div>

            {isAvailable && (
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <span className="text-[11px] font-bold text-slate-900 dark:text-white sm:text-xs sm:text-sm">
                  Quantity
                </span>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={decreaseQuantity}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="flex h-11 w-11 items-center justify-center text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-white dark:hover:bg-slate-700"
                  >
                    <Minus size={17} />
                  </button>
                  <span
                    className="flex h-11 min-w-14 items-center justify-center border-x border-slate-200 px-3 text-sm font-bold dark:border-slate-700"
                    aria-live="polite"
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={increaseQuantity}
                    disabled={quantity >= safeStock}
                    aria-label="Increase quantity"
                    className="flex h-11 w-11 items-center justify-center text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-white dark:hover:bg-slate-700"
                  >
                    <Plus size={17} />
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!isAvailable || adding || buying}
                className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-3 py-3 text-xs font-bold text-black sm:text-sm shadow-sm transition hover:bg-[#C5A02E] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:px-5"
              >
                <ShoppingCart size={19} />{" "}
                {adding ? "Adding..." : "Add to Cart"}
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!isAvailable || buying || adding}
                className="inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-[#D4AF37] bg-transparent px-3 py-3 text-xs font-bold text-[#8A6810] sm:text-sm shadow-sm transition hover:bg-[#F5EBC8] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#D4AF37] dark:hover:bg-[#242019] sm:px-5"
              >
                <Zap size={19} className="fill-current" />{" "}
                {buying ? "Processing..." : "Buy Now"}
              </button>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-4 border-t border-[#E5DFD0] pt-6 dark:border-[#3A3324] sm:grid-cols-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5EBC8] text-[#9A7410] dark:bg-[#332A15] dark:text-[#D4AF37]">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-900 dark:text-white sm:text-xs">
                    Secure Shopping
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 sm:text-[11px]">
                    Safe checkout
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5EBC8] text-[#9A7410] dark:bg-[#332A15] dark:text-[#D4AF37]">
                  <Truck size={18} />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-900 dark:text-white sm:text-xs">
                    Reliable Delivery
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 sm:text-[11px]">
                    Across India
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F5EBC8] text-[#9A7410] dark:bg-[#332A15] dark:text-[#D4AF37]">
                  <PackageCheck size={18} />
                </div>
                <div>
                  <p className="text-[11px] font-bold text-slate-900 dark:text-white sm:text-xs">
                    Quality Products
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 sm:text-[11px]">
                    Carefully packed
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>

      {/* Accessible image lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Product image viewer"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-3 sm:p-6"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close image viewer"
            className="absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <X size={24} />
          </button>
          <div
            className="relative h-[78vh] w-full max-w-5xl"
            onClick={(event) => event.stopPropagation()}
            onTouchStart={(event) => setTouchStartX(event.touches[0].clientX)}
            onTouchEnd={handleTouchEnd}
          >
            <Image
              src={displayImage}
              alt={`${product.name} enlarged image`}
              fill
              sizes="100vw"
              className="object-contain"
              onError={() => markImageFailed(activeImage)}
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={showPreviousImage}
                  aria-label="Previous image"
                  className="absolute left-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronLeft size={26} />
                </button>
                <button
                  type="button"
                  onClick={showNextImage}
                  aria-label="Next image"
                  className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronRight size={26} />
                </button>
              </>
            )}
            <p className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
              {selectedImageIndex + 1} / {images.length}
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
