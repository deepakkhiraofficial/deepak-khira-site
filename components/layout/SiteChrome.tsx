"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

export default function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Admin routes use their own layout.
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  // Salesman routes use their own portal layout.
  const isSalesmanRoute =
    pathname === "/salesman" || pathname.startsWith("/salesman/");

  // Do not render public website navigation on Admin or Salesman pages.
  if (isAdminRoute || isSalesmanRoute) {
    return <>{children}</>;
  }

  // Public website layout.
  return (
    <>
      <Navbar />
      <main className="min-h-screen pt-20">{children}</main>
      <Footer />
    </>
  );
}
