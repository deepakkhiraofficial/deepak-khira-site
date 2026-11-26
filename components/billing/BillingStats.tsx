import { FileText, IndianRupee, CircleCheck, Clock3 } from "lucide-react";

import { Invoice, money } from "./../../types/types";

export default function BillingStats({ invoices }: { invoices: Invoice[] }) {
  const totalSales = invoices
    .filter((i) => i.invoiceStatus === "ISSUED")
    .reduce((sum, i) => sum + Number(i.grandTotal || 0), 0);

  const paid = invoices.filter((i) => i.paymentStatus === "PAID").length;

  const unpaid = invoices.filter(
    (i) => i.paymentStatus !== "PAID" && i.invoiceStatus === "ISSUED"
  ).length;

  const stats = [
    {
      label: "Total Invoices",
      value: invoices.length,
      icon: FileText,
      color: "bg-blue-50 text-blue-700",
    },
    {
      label: "Total Sales",
      value: money(totalSales),
      icon: IndianRupee,
      color: "bg-violet-50 text-violet-700",
    },
    {
      label: "Paid Invoices",
      value: paid,
      icon: CircleCheck,
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Unpaid Invoices",
      value: unpaid,
      icon: Clock3,
      color: "bg-amber-50 text-amber-700",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(({ label, value, icon: Icon, color }) => (
        <div
          key={label}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">{label}</span>

            <span className={`rounded-xl p-2 ${color}`}>
              <Icon size={19} />
            </span>
          </div>

          <div className="mt-3 text-2xl font-bold text-slate-900">{value}</div>
        </div>
      ))}
    </div>
  );
}
