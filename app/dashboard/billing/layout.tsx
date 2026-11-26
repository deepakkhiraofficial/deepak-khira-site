import type { ReactNode } from "react";
import BillingSidebar from "@/components/billing/BillingSidebar";

export default function BillingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-5 px-4 py-6 sm:px-6 lg:flex-row lg:px-8">
        <BillingSidebar />

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
