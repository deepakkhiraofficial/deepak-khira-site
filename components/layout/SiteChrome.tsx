"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

export default function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Admin routes use their own layout.
  const isAdminRoute =
    pathname === "/admin" || pathname.startsWith("/admin/");

  // Salesman routes use their own portal layout.
  const isSalesmanRoute =
    pathname === "/salesman" || pathname.startsWith("/salesman/");

  // Billing dashboard has its own navigation and layout.
  const isBillingRoute =
    pathname === "/dashboard/billing" ||
    pathname.startsWith("/dashboard/billing/");

  // Do not render public navigation on separate application layouts.
  if (isAdminRoute || isSalesmanRoute || isBillingRoute) {
    return <>{children}</>;
  }

  // Public website layout.
  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-clip">
      <Navbar />

      <main className="min-w-0 flex-1">
        {children}
      </main>

      <Footer />
    </div>
  );
}
