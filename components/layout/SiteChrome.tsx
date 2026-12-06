"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

export default function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Hide public website layout on all admin routes.
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  // Admin pages should use their own layout.
  if (isAdminRoute) {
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
