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
    <div className="mb-6 flex min-w-0 flex-col gap-4 sm:mb-7 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="shrink-0 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/15 p-3 text-[#D4AF37]">
          <ReceiptText size={22} />
        </div>

        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight text-slate-900 dark:text-white sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>
      </div>

      {action && (
        <Link
          href="/dashboard/billing/create"
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D4AF37] bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-[#C19B25] sm:w-auto"
        >
          <Plus size={17} />
          Create Invoice
        </Link>
      )}
    </div>
  );
}
