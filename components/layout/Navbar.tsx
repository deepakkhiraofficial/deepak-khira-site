"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  HiOutlineMenu,
  HiOutlineX,
  HiOutlineShoppingCart,
  HiOutlineUser,
  HiOutlineSearch,
  HiOutlineLogout,
  HiOutlineViewGrid,
  HiOutlineChevronDown,
} from "react-icons/hi";
import { useCart } from "@/components/cart/CartContext";
import toast from "react-hot-toast";

type UserRole = "user" | "admin";

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

type AuthResponse = {
  success: boolean;
  authenticated: boolean;
  user: AuthUser | null;
};

const GOLD = "#D4AF37";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { totalItems } = useCart();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileCategoriesOpen, setMobileCategoriesOpen] = useState(false);
  const [desktopCategoriesOpen, setDesktopCategoriesOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [cartPulse, setCartPulse] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);

  const accountRef = useRef<HTMLDivElement | null>(null);
  const desktopCategoriesRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const previousCartCount = useRef(totalItems);
  const authRequestRef = useRef<Promise<void> | null>(null);
  const lastAuthCheckRef = useRef(0);
  const searchId = useId();

  const isActive = useCallback(
    (href: string) =>
      href === "/"
        ? pathname === "/"
        : pathname === href || pathname?.startsWith(`${href}/`),
    [pathname]
  );

  const userInitial = useMemo(
    () => authUser?.name?.trim()?.charAt(0)?.toUpperCase() || "U",
    [authUser]
  );

  const closeMenus = useCallback(() => {
    setMobileOpen(false);
    setMobileCategoriesOpen(false);
    setDesktopCategoriesOpen(false);
    setAccountOpen(false);
  }, []);

  // Avoid duplicate auth requests and preserve an existing session on network errors.
  const checkAuth = useCallback(async (options?: { force?: boolean }) => {
    const now = Date.now();
    if (
      !options?.force &&
      lastAuthCheckRef.current > 0 &&
      now - lastAuthCheckRef.current < 60_000
    ) {
      return;
    }

    if (authRequestRef.current) {
      return authRequestRef.current;
    }

    const request = (async () => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 12_000);

      try {
        const response = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        if (response.status === 401 || response.status === 403) {
          setAuthUser(null);
          lastAuthCheckRef.current = Date.now();
          return;
        }

        if (!response.ok) {
          throw new Error(`Authentication request failed: ${response.status}`);
        }

        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error("Invalid authentication response.");
        }

        const data: AuthResponse = await response.json();
        setAuthUser(
          data.success && data.authenticated && data.user ? data.user : null
        );
        lastAuthCheckRef.current = Date.now();
      } catch (error: unknown) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          console.error("AUTH CHECK ERROR:", error);
        } else {
          console.warn("Authentication request timed out.");
        }
      } finally {
        window.clearTimeout(timeoutId);
        setAuthLoading(false);
      }
    })();

    authRequestRef.current = request;
    try {
      await request;
    } finally {
      if (authRequestRef.current === request) {
        authRequestRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    void checkAuth({ force: true });
  }, [checkAuth]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void checkAuth();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [checkAuth]);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchCategories() {
      try {
        const response = await fetch("/api/categories", {
          signal: controller.signal,
          cache: "force-cache",
        });
        if (!response.ok) return;

        const data = await response.json();
        if (data?.success && Array.isArray(data.categories)) {
          setCategories(
            data.categories.filter(
              (category: unknown): category is string =>
                typeof category === "string" && category.trim().length > 0
            )
          );
        }
      } catch (error: unknown) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          console.error("CATEGORY FETCH ERROR:", error);
        }
      }
    }

    void fetchCategories();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (previousCartCount.current === totalItems) return;
    previousCartCount.current = totalItems;
    if (totalItems <= 0) return;

    setCartPulse(true);
    const timer = window.setTimeout(() => setCartPulse(false), 450);
    return () => window.clearTimeout(timer);
  }, [totalItems]);

  // Close popovers on outside click and close all menus on Escape.
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
      if (
        desktopCategoriesRef.current &&
        !desktopCategoriesRef.current.contains(target)
      ) {
        setDesktopCategoriesOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setMobileOpen(false);
        setMobileCategoriesOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenus();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeMenus]);

  // Prevent the page behind the mobile navigation from scrolling.
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    closeMenus();
  }, [pathname, closeMenus]);

  const submitSearch = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const value = search.trim();
      if (!value) return;

      const params = new URLSearchParams();
      params.set("search", value);
      params.set("page", "1");
      closeMenus();
      router.push(`/products?${params.toString()}`);
    },
    [search, router, closeMenus]
  );

  const handleLogout = useCallback(async () => {
    if (logoutLoading) return;

    try {
      setLogoutLoading(true);
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });

      const contentType = response.headers.get("content-type") || "";
      const data: { message?: string } = contentType.includes(
        "application/json"
      )
        ? await response.json()
        : {};

      if (!response.ok) throw new Error(data.message || "Logout failed.");

      setAuthUser(null);
      closeMenus();
      toast.success("Logged out successfully.");
      router.replace("/");
      router.refresh();
    } catch (error: unknown) {
      console.error("LOGOUT ERROR:", error);
      toast.error(error instanceof Error ? error.message : "Unable to logout.");
    } finally {
      setLogoutLoading(false);
    }
  }, [logoutLoading, router, closeMenus]);

  const renderSearchForm = (mobile = false) => (
    <form
      role="search"
      onSubmit={submitSearch}
      className={`relative ${mobile ? "w-full" : "mx-auto w-full max-w-xl"}`}
    >
      <label
        htmlFor={`${searchId}-${mobile ? "mobile" : "desktop"}`}
        className="sr-only"
      >
        Search products
      </label>
      <HiOutlineSearch
        aria-hidden="true"
        size={19}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
      />
      <input
        id={`${searchId}-${mobile ? "mobile" : "desktop"}`}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search products..."
        autoComplete="off"
        className="min-h-11 w-full rounded-xl border border-[#3A3324] bg-[#171717] py-2.5 pl-10 pr-12 text-base text-white outline-none transition placeholder:text-gray-500 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/20"
      />
      <button
        type="submit"
        aria-label="Submit product search"
        disabled={!search.trim()}
        className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#D4AF37] transition hover:bg-[#302818] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <HiOutlineSearch size={18} aria-hidden="true" />
      </button>
    </form>
  );

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#3A3324] bg-[#0B0B0B]/95 text-white shadow-sm backdrop-blur-xl">
      <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex min-h-[64px] items-center justify-between gap-2 sm:min-h-[72px] sm:gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label={
                mobileOpen ? "Close navigation menu" : "Open navigation menu"
              }
              aria-expanded={mobileOpen}
              aria-controls="public-mobile-navigation"
              onClick={() => setMobileOpen((open) => !open)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#D4AF37] transition hover:bg-[#242019] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] md:hidden"
            >
              {mobileOpen ? (
                <HiOutlineX size={23} />
              ) : (
                <HiOutlineMenu size={23} />
              )}
            </button>

            <Link
              href="/"
              aria-label="Deepak Khira Enterprises home"
              className="flex min-w-0 shrink-0 items-center gap-2"
            >
              <Image
                src="/logo.png"
                alt="Deepak Khira Enterprises logo"
                width={42}
                height={42}
                priority
                sizes="42px"
                className="h-9 w-9 rounded-lg object-contain sm:h-[42px] sm:w-[42px]"
              />
              <span className="hidden max-w-[210px] truncate text-sm font-bold tracking-tight text-white sm:block lg:max-w-none lg:text-base">
                Deepak Khira Enterprises
              </span>
            </Link>

            <nav
              aria-label="Main navigation"
              className="ml-1 hidden items-center gap-1 md:flex lg:ml-3"
            >
              <Link
                href="/products"
                aria-current={isActive("/products") ? "page" : undefined}
                className={`rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive("/products")
                    ? "bg-[#242019] text-[#D4AF37]"
                    : "text-gray-200 hover:bg-[#242019] hover:text-[#D4AF37]"
                }`}
              >
                Products
              </Link>

              <div className="relative" ref={desktopCategoriesRef}>
                <button
                  type="button"
                  aria-expanded={desktopCategoriesOpen}
                  aria-haspopup="true"
                  onClick={() => setDesktopCategoriesOpen((open) => !open)}
                  className="flex min-h-10 items-center gap-1 rounded-xl px-3 py-2 text-sm font-medium text-gray-200 transition hover:bg-[#242019] hover:text-[#D4AF37] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                >
                  Categories
                  <HiOutlineChevronDown
                    size={15}
                    className={`transition-transform ${desktopCategoriesOpen ? "rotate-180" : ""}`}
                  />
                </button>

                <div
                  className={`absolute left-0 top-full z-50 mt-2 max-h-[min(70vh,420px)] w-64 overflow-y-auto rounded-2xl border border-[#3A3324] bg-[#111111] p-2 shadow-2xl transition duration-150 ${
                    desktopCategoriesOpen
                      ? "visible translate-y-0 opacity-100"
                      : "invisible -translate-y-1 opacity-0"
                  }`}
                >
                  {categories.length ? (
                    categories.map((category) => (
                      <Link
                        key={category}
                        href={`/products?categories=${encodeURIComponent(category)}`}
                        onClick={() => setDesktopCategoriesOpen(false)}
                        className="block rounded-xl px-3 py-2.5 text-sm text-gray-200 transition hover:bg-[#242019] hover:text-[#D4AF37]"
                      >
                        {category}
                      </Link>
                    ))
                  ) : (
                    <p className="px-3 py-4 text-center text-sm text-gray-400">
                      No categories available
                    </p>
                  )}
                </div>
              </div>
            </nav>
          </div>

          <div className="hidden min-w-0 flex-1 px-2 md:block lg:px-5">
            {renderSearchForm()}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {!authLoading && authUser ? (
              <div className="relative hidden sm:block" ref={accountRef}>
                <button
                  type="button"
                  aria-expanded={accountOpen}
                  aria-haspopup="menu"
                  onClick={() => setAccountOpen((open) => !open)}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-[#242019] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D4AF37] text-sm font-bold text-black">
                    {userInitial}
                  </span>
                  <span className="hidden max-w-[135px] text-left lg:block">
                    <span className="block truncate text-sm font-semibold text-white">
                      {authUser.name}
                    </span>
                    <span className="block text-xs capitalize text-gray-400">
                      {authUser.role}
                    </span>
                  </span>
                  <HiOutlineChevronDown
                    size={15}
                    className={`text-gray-400 transition-transform ${accountOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {accountOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[#3A3324] bg-[#111111] shadow-2xl"
                  >
                    <div className="border-b border-[#3A3324] bg-[#171717] px-4 py-4">
                      <p className="truncate font-semibold text-white">
                        {authUser.name}
                      </p>
                      <p className="truncate text-xs text-gray-400">
                        {authUser.email}
                      </p>
                      <span className="mt-2 inline-block rounded-full bg-[#302818] px-2 py-1 text-[10px] font-semibold uppercase text-[#D4AF37]">
                        {authUser.role}
                      </span>
                    </div>
                    <div className="p-2">
                      <Link
                        href={
                          authUser.role === "admin" ? "/admin" : "/dashboard"
                        }
                        role="menuitem"
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-200 hover:bg-[#242019] hover:text-[#D4AF37]"
                      >
                        <HiOutlineViewGrid size={19} />
                        {authUser.role === "admin"
                          ? "Admin Dashboard"
                          : "My Dashboard"}
                      </Link>
                      <Link
                        href="/account"
                        role="menuitem"
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-200 hover:bg-[#242019] hover:text-[#D4AF37]"
                      >
                        <HiOutlineUser size={19} />
                        My Account
                      </Link>
                      <Link
                        href="/orders"
                        role="menuitem"
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-gray-200 hover:bg-[#242019] hover:text-[#D4AF37]"
                      >
                        <HiOutlineShoppingCart size={19} />
                        My Orders
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        disabled={logoutLoading}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                      >
                        <HiOutlineLogout size={19} />
                        {logoutLoading ? "Logging out..." : "Logout"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : !authLoading ? (
              <div className="hidden items-center gap-1 sm:flex">
                <Link
                  href="/login"
                  className="flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-gray-200 transition hover:bg-[#242019] hover:text-[#D4AF37]"
                >
                  <HiOutlineUser size={19} />
                  Login
                </Link>
                <Link
                  href="/admin/login"
                  prefetch={false}
                  className="flex min-h-10 items-center gap-2 rounded-xl border border-[#3A3324] bg-[#242019] px-3 py-2 text-sm font-semibold text-[#D4AF37] transition hover:border-[#D4AF37] hover:bg-[#302818]"
                >
                  <HiOutlineViewGrid size={18} />
                  <span className="hidden lg:inline">Admin Login</span>
                  <span className="lg:hidden">Admin</span>
                </Link>
              </div>
            ) : (
              <span
                aria-hidden="true"
                className="hidden h-9 w-16 animate-pulse rounded-xl bg-[#242019] sm:block"
              />
            )}

            <Link
              href="/cart"
              aria-label={
                totalItems > 0
                  ? `Shopping cart with ${totalItems} items`
                  : "Shopping cart is empty"
              }
              className={`group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition hover:bg-[#242019] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                cartPulse ? "scale-105" : ""
              }`}
            >
              <HiOutlineShoppingCart
                size={22}
                aria-hidden="true"
                className={`transition-colors ${cartPulse ? "text-[#D4AF37]" : "text-white group-hover:text-[#D4AF37]"}`}
              />
              {totalItems > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#0B0B0B]">
                  {totalItems > 99 ? "99+" : totalItems}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Mobile search remains visible without opening the navigation drawer. */}
        <div className="pb-3 md:hidden">{renderSearchForm(true)}</div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 top-0 z-[60] md:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={closeMenus}
            className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
          />
          <div
            id="public-mobile-navigation"
            ref={mobileMenuRef}
            className="absolute left-0 top-0 flex h-[100dvh] w-[min(88vw,360px)] flex-col border-r border-[#3A3324] bg-[#0B0B0B] shadow-2xl"
          >
            <div className="flex min-h-16 items-center justify-between border-b border-[#3A3324] px-4">
              <Link
                href="/"
                onClick={closeMenus}
                className="flex items-center gap-2"
              >
                <Image
                  src="/logo.png"
                  alt=""
                  width={36}
                  height={36}
                  sizes="36px"
                  className="rounded-lg object-contain"
                />
                <span className="text-sm font-bold text-white">
                  Deepak Khira Enterprises
                </span>
              </Link>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={closeMenus}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#D4AF37] hover:bg-[#242019]"
              >
                <HiOutlineX size={22} />
              </button>
            </div>

            <nav
              aria-label="Mobile navigation"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
            >
              <Link
                href="/products"
                onClick={closeMenus}
                aria-current={isActive("/products") ? "page" : undefined}
                className={`block rounded-xl px-3 py-3 text-sm font-semibold ${
                  isActive("/products")
                    ? "bg-[#242019] text-[#D4AF37]"
                    : "text-gray-100 hover:bg-[#171717]"
                }`}
              >
                Products
              </Link>

              <div className="mt-1">
                <button
                  type="button"
                  aria-expanded={mobileCategoriesOpen}
                  onClick={() => setMobileCategoriesOpen((open) => !open)}
                  className="flex min-h-11 w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-semibold text-gray-100 hover:bg-[#171717]"
                >
                  Categories
                  <HiOutlineChevronDown
                    size={17}
                    className={`text-[#D4AF37] transition-transform ${mobileCategoriesOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {mobileCategoriesOpen && (
                  <div className="ml-3 mt-1 max-h-56 space-y-1 overflow-y-auto border-l border-[#3A3324] pl-3">
                    {categories.length ? (
                      categories.map((category) => (
                        <Link
                          key={category}
                          href={`/products?categories=${encodeURIComponent(category)}`}
                          onClick={closeMenus}
                          className="block rounded-lg px-3 py-2.5 text-sm text-gray-300 hover:bg-[#242019] hover:text-[#D4AF37]"
                        >
                          {category}
                        </Link>
                      ))
                    ) : (
                      <p className="px-3 py-3 text-sm text-gray-500">
                        No categories available
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="my-4 border-t border-[#3A3324]" />

              {!authLoading && authUser ? (
                <>
                  <div className="mb-2 flex items-center gap-3 rounded-xl border border-[#3A3324] bg-[#171717] p-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D4AF37] font-bold text-black">
                      {userInitial}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-white">
                        {authUser.name}
                      </span>
                      <span className="block truncate text-xs text-gray-400">
                        {authUser.email}
                      </span>
                    </span>
                  </div>
                  <Link
                    href={authUser.role === "admin" ? "/admin" : "/dashboard"}
                    onClick={closeMenus}
                    className="block rounded-xl px-3 py-3 text-sm text-gray-200 hover:bg-[#171717]"
                  >
                    {authUser.role === "admin"
                      ? "Admin Dashboard"
                      : "My Dashboard"}
                  </Link>
                  <Link
                    href="/account"
                    onClick={closeMenus}
                    className="block rounded-xl px-3 py-3 text-sm text-gray-200 hover:bg-[#171717]"
                  >
                    My Account
                  </Link>
                  <Link
                    href="/orders"
                    onClick={closeMenus}
                    className="block rounded-xl px-3 py-3 text-sm text-gray-200 hover:bg-[#171717]"
                  >
                    My Orders
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={logoutLoading}
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                  >
                    <HiOutlineLogout size={19} />
                    {logoutLoading ? "Logging out..." : "Logout"}
                  </button>
                </>
              ) : !authLoading ? (
                <div className="space-y-1">
                  <Link
                    href="/login"
                    onClick={closeMenus}
                    className="block rounded-xl px-3 py-3 text-sm text-gray-200 hover:bg-[#171717]"
                  >
                    Login
                  </Link>
                  <Link
                    href="/admin/login"
                    prefetch={false}
                    onClick={closeMenus}
                    className="flex min-h-11 items-center gap-3 rounded-xl border border-[#3A3324] bg-[#242019] px-3 py-3 text-sm font-semibold text-[#D4AF37] hover:bg-[#302818]"
                  >
                    <HiOutlineViewGrid size={19} />
                    Admin Login
                  </Link>
                  <Link
                    href="/signup"
                    onClick={closeMenus}
                    className="mt-2 block rounded-xl bg-[#D4AF37] px-3 py-3 text-center text-sm font-bold text-black transition hover:bg-[#E5C45A]"
                  >
                    Create Account
                  </Link>
                </div>
              ) : (
                <div className="space-y-2" aria-label="Loading account">
                  <div className="h-10 animate-pulse rounded-xl bg-[#171717]" />
                  <div className="h-10 animate-pulse rounded-xl bg-[#171717]" />
                </div>
              )}
            </nav>

            <div className="border-t border-[#3A3324] p-4">
              <Link
                href="/cart"
                onClick={closeMenus}
                className="flex min-h-12 items-center justify-between rounded-xl border border-[#3A3324] px-3 py-3 text-sm font-semibold text-white transition hover:border-[#D4AF37] hover:bg-[#171717]"
              >
                <span className="flex items-center gap-3">
                  <HiOutlineShoppingCart size={20} className="text-[#D4AF37]" />
                  Shopping Cart
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${totalItems > 0 ? "bg-red-600 text-white" : "bg-[#242019] text-gray-400"}`}
                >
                  {totalItems > 99 ? "99+" : totalItems}
                </span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
