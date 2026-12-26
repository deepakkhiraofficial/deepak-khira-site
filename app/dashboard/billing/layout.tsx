import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth";
import BillingSidebar from "@/components/billing/BillingSidebar";

export default async function BillingLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await requireAdmin();

  if (!admin) {
    redirect("/admin/login");
  }

  return (
    <div className="min-h-screen min-w-0 overflow-x-clip bg-[#F8F7F3] dark:bg-[#0B0B0B]">
      <div className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-col gap-4 px-3 py-4 sm:gap-5 sm:px-5 sm:py-6 lg:flex-row lg:items-start lg:px-8">
        <BillingSidebar />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
