import { money } from "./../../types/types";

export interface PreviewLine {
  productName: string;
  taxable: number;
  tax: number;
  total: number;
}

export default function InvoicePreview({ lines }: { lines: PreviewLine[] }) {
  const taxable = lines.reduce((sum, item) => sum + item.taxable, 0);
  const tax = lines.reduce((sum, item) => sum + item.tax, 0);
  const total = lines.reduce((sum, item) => sum + item.total, 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
        Invoice Preview
      </p>

      <h3 className="mt-1 text-lg font-bold text-slate-900">
        DEEPAK KHIRA ENTERPRISES
      </h3>

      <p className="text-xs text-slate-500">GST Tax Invoice</p>

      <div className="my-4 border-t border-slate-100" />

      <div className="space-y-3 text-sm">
        <div className="flex justify-between text-slate-500">
          <span>Total Items</span>
          <span>{lines.length}</span>
        </div>

        <div className="flex justify-between text-slate-500">
          <span>Taxable Value</span>
          <span>{money(taxable)}</span>
        </div>

        <div className="flex justify-between text-slate-500">
          <span>Total GST</span>
          <span>{money(tax)}</span>
        </div>
      </div>

      <div className="mt-4 border-t border-dashed border-slate-200 pt-4">
        <div className="flex justify-between text-base font-bold text-slate-900">
          <span>Estimated Total</span>
          <span>{money(total)}</span>
        </div>

        <p className="mt-2 text-right text-[11px] text-slate-400">
          Final amount is calculated by the server.
        </p>
      </div>
    </div>
  );
}
