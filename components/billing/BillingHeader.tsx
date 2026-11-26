import Link from "next/link";
import { Plus, ReceiptText } from "lucide-react";

interface Props {
  title: string;
  subtitle: string;
  action?: boolean;
}

export default function BillingHeader({
  title,
  subtitle,
  action = true,
}: Props) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-blue-600 p-3 text-white">
          <ReceiptText size={22} />
        </div>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
      </div>

      {action && (
        <Link
          href="/dashboard/billing/create"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={17} />
          Create Invoice
        </Link>
      )}
    </div>
  );
}
