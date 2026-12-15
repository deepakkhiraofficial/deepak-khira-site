"use client";
import ExcelJS from "exceljs";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T | null;
};

type BusinessProfile = {
  _id: string;
  legalName?: string;
  tradeName?: string;
  gstin?: string;
  registrationType?: string;
  state?: string;
  stateCode?: string;
  isActive?: boolean;
  isDefault?: boolean;
};

type TaxBucket = {
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
};

type ReportRow = {
  id: string;
  documentType: string;
  documentNumber: string;
  date: string;
  customerName?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  supplyType?: string;
  supplierName?: string;
  supplierGstin?: string;
  supplierType?: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  invoiceValue: number;
};

type Gstr3bReport = {
  business: {
    id: string;
    legalName: string;
    tradeName: string;
    gstin: string;
    registrationType: string;
    state: string;
    stateCode: string;
  };
  period: {
    from: string;
    to: string;
    timezone: string;
  };
  summary: {
    invoiceCount: number;
    creditNoteCount: number;
    debitNoteCount: number;
    purchaseCount: number;
    purchaseReturnCount: number;
    outwardTaxableValue: number;
    outwardCgst: number;
    outwardSgst: number;
    outwardIgst: number;
    outwardTotalTax: number;
    potentialItc: number;
    netTaxBeforeVerifiedItc: number;
  };
  table31: {
    taxableOutwardSupplies: TaxBucket & {
      label: string;
      invoiceValue: number;
    };
    zeroRateItemsUnclassified: TaxBucket & {
      label: string;
    };
    zeroRatedSupplies: { status: string };
    nilRatedExemptSupplies: { status: string };
    reverseChargeInwardSupplies: { status: string };
    ecommerceSection9_5: { status: string };
  };
  table32: {
    interStateSuppliesToUnregistered: Array<
      {
        placeOfSupply: string;
      } & TaxBucket
    >;
    status: string;
  };
  table4: {
    eligibleItc: {
      status: string;
      source: string;
      purchases: TaxBucket;
      purchaseReturns: TaxBucket;
      netPotentialItc: TaxBucket;
    };
    unregisteredSupplierPurchases: TaxBucket & {
      note: string;
    };
    importOfGoods: { status: string };
    importOfServices: { status: string };
    reverseChargeItc: { status: string };
    itcReversals: { status: string };
    ineligibleItc: { status: string };
  };
  table5: {
    inwardExemptNilNonGstSupplies: { status: string };
  };
  table51: {
    interest: { status: string };
    lateFee: { status: string };
  };
  table61: {
    taxPayable: TaxBucket;
    itcUtilisation: { status: string };
    cashPayment: { status: string };
    cess: { status: string };
  };
  documents: {
    outward: ReportRow[];
    purchases: ReportRow[];
  };
  reportInfo: {
    generatedAt: string;
    source: string;
    filingStatus: string;
    itcStatus: string;
    warnings: string[];
  };
};

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const firstDayOfMonth = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-01`;
};

const money = (value: number | undefined) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const number = (value: number | undefined) =>
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const dateLabel = (value?: string) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN");
};

function SectionHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-bold text-gray-900">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
    </div>
  );
}

function StatusText({ status }: { status?: string }) {
  if (!status) return <span className="text-gray-400">Not available</span>;

  const isCaptured = status === "CAPTURED";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        isCaptured
          ? "bg-green-100 text-green-700"
          : "bg-amber-100 text-amber-800"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

function TaxTable({
  data,
  showInvoiceValue = false,
}: {
  data: TaxBucket & { invoiceValue?: number };
  showInvoiceValue?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-[650px] w-full text-sm">
        <thead className="bg-gray-50 text-gray-600">
          <tr>
            <th className="px-4 py-3 text-left font-semibold">Particulars</th>
            <th className="px-4 py-3 text-right font-semibold">
              Taxable Value
            </th>
            <th className="px-4 py-3 text-right font-semibold">CGST</th>
            <th className="px-4 py-3 text-right font-semibold">SGST</th>
            <th className="px-4 py-3 text-right font-semibold">IGST</th>
            <th className="px-4 py-3 text-right font-semibold">Total Tax</th>
            {showInvoiceValue && (
              <th className="px-4 py-3 text-right font-semibold">
                Invoice Value
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-gray-100">
            <td className="px-4 py-3 font-medium text-gray-800">Total</td>
            <td className="px-4 py-3 text-right">{money(data.taxableValue)}</td>
            <td className="px-4 py-3 text-right">{money(data.cgst)}</td>
            <td className="px-4 py-3 text-right">{money(data.sgst)}</td>
            <td className="px-4 py-3 text-right">{money(data.igst)}</td>
            <td className="px-4 py-3 text-right font-semibold">
              {money(data.totalTax)}
            </td>
            {showInvoiceValue && (
              <td className="px-4 py-3 text-right">
                {money(data.invoiceValue)}
              </td>
            )}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function DocumentTable({
  rows,
  type,
}: {
  rows: ReportRow[];
  type: "outward" | "purchase";
}) {
  const isOutward = type === "outward";

  if (!rows.length) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
        इस अवधि में कोई document उपलब्ध नहीं है।
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="min-w-[1050px] w-full text-sm">
        <thead className="bg-gray-50 text-gray-600">
          <tr>
            <th className="px-3 py-3 text-left">Document No.</th>
            <th className="px-3 py-3 text-left">Date</th>
            <th className="px-3 py-3 text-left">
              {isOutward ? "Customer" : "Supplier"}
            </th>
            <th className="px-3 py-3 text-left">GSTIN</th>
            <th className="px-3 py-3 text-right">Taxable Value</th>
            <th className="px-3 py-3 text-right">CGST</th>
            <th className="px-3 py-3 text-right">SGST</th>
            <th className="px-3 py-3 text-right">IGST</th>
            <th className="px-3 py-3 text-right">Total Tax</th>
            <th className="px-3 py-3 text-right">Invoice Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="border-t border-gray-100 hover:bg-gray-50"
            >
              <td className="px-3 py-3 font-medium text-gray-800">
                <div>{row.documentNumber || "-"}</div>
                <div className="mt-1 text-xs text-gray-500">
                  {row.documentType.replaceAll("_", " ")}
                </div>
              </td>
              <td className="px-3 py-3">{dateLabel(row.date)}</td>
              <td className="px-3 py-3">
                {isOutward ? row.customerName : row.supplierName}
              </td>
              <td className="px-3 py-3">
                {(isOutward ? row.customerGstin : row.supplierGstin) || "-"}
              </td>
              <td className="px-3 py-3 text-right">
                {money(row.taxableValue)}
              </td>
              <td className="px-3 py-3 text-right">{money(row.cgst)}</td>
              <td className="px-3 py-3 text-right">{money(row.sgst)}</td>
              <td className="px-3 py-3 text-right">{money(row.igst)}</td>
              <td className="px-3 py-3 text-right font-medium">
                {money(row.totalTax)}
              </td>
              <td className="px-3 py-3 text-right font-semibold">
                {money(row.invoiceValue)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function excelDate(value?: string) {
  if (!value) return null;

  // ISO date को local calendar date के रूप में पढ़ें,
  // ताकि timezone के कारण एक दिन का अंतर न आए।
  const datePart = value.split("T")[0];
  const [year, month, day] = datePart.split("-").map(Number);

  if (!year || !month || !day) return null;

  return new Date(year, month - 1, day);
}

async function downloadExcel(report: Gstr3bReport) {
  const workbook = new ExcelJS.Workbook();

  workbook.creator = "DEEPAK KHIRA ENTERPRISES";
  workbook.subject = "GSTR-3B Preview Report";
  workbook.title = "GSTR-3B Report";
  workbook.created = new Date();

  const currencyFormat = "₹#,##0.00;[Red]-₹#,##0.00";
  const dateFormat = "dd-mm-yyyy";

  const headerFill = {
    type: "pattern" as const,
    pattern: "solid" as const,
    fgColor: { argb: "FF1E40AF" },
  };

  const applySheetStyle = (
    sheet: ExcelJS.Worksheet,
    options: { filter?: boolean; freeze?: boolean } = {}
  ) => {
    const header = sheet.getRow(1);

    header.height = 28;

    header.eachCell((cell) => {
      cell.fill = headerFill;
      cell.font = {
        bold: true,
        color: { argb: "FFFFFFFF" },
        size: 11,
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
      };
      cell.border = {
        bottom: {
          style: "medium",
          color: { argb: "FF172554" },
        },
      };
    });

    if (options.freeze) {
      sheet.views = [{ state: "frozen", ySplit: 1 }];
    }

    if (options.filter && sheet.rowCount > 1) {
      const lastColumn = sheet.columnCount;
      const lastRow = sheet.rowCount;

      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: lastRow, column: lastColumn },
      };
    }

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      row.height = 22;

      row.eachCell((cell) => {
        cell.alignment = {
          vertical: "middle",
          wrapText: true,
        };

        if (rowNumber % 2 === 0) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF1F5F9" },
          };
        }
      });
    });

    // Automatic column width with sensible limits.
    sheet.columns.forEach((column) => {
      let maxLength = 12;

      column.eachCell?.({ includeEmpty: true }, (cell) => {
        const value = cell.value;

        const length =
          value instanceof Date ? 12 : value == null ? 0 : String(value).length;

        maxLength = Math.max(maxLength, length);
      });

      column.width = Math.min(Math.max(maxLength + 3, 14), 36);
    });
  };

  const addTaxColumns = [
    { header: "Document Type", key: "documentType", width: 18 },
    { header: "Document Number", key: "documentNumber", width: 24 },
    { header: "Date", key: "date", width: 16 },
    { header: "Party Name", key: "partyName", width: 30 },
    { header: "GSTIN", key: "gstin", width: 22 },
    { header: "Taxable Value", key: "taxableValue", width: 18 },
    { header: "CGST", key: "cgst", width: 16 },
    { header: "SGST", key: "sgst", width: 16 },
    { header: "IGST", key: "igst", width: 16 },
    { header: "Total Tax", key: "totalTax", width: 18 },
    { header: "Invoice Value", key: "invoiceValue", width: 18 },
  ];

  const addDocumentRows = (
    sheet: ExcelJS.Worksheet,
    rows: ReportRow[],
    type: "outward" | "purchase"
  ) => {
    sheet.columns = addTaxColumns;

    rows.forEach((row) => {
      sheet.addRow({
        documentType: row.documentType.replaceAll("_", " "),
        documentNumber: row.documentNumber,
        date: excelDate(row.date),
        partyName:
          type === "outward" ? row.customerName || "" : row.supplierName || "",
        gstin:
          type === "outward"
            ? row.customerGstin || ""
            : row.supplierGstin || "",
        taxableValue: row.taxableValue,
        cgst: row.cgst,
        sgst: row.sgst,
        igst: row.igst,
        totalTax: row.totalTax,
        invoiceValue: row.invoiceValue,
      });
    });

    sheet.getColumn("date").numFmt = dateFormat;

    [
      "taxableValue",
      "cgst",
      "sgst",
      "igst",
      "totalTax",
      "invoiceValue",
    ].forEach((key) => {
      sheet.getColumn(key).numFmt = currencyFormat;
    });

    applySheetStyle(sheet, { filter: true, freeze: true });
  };

  // --------------------------------------------------
  // SHEET 1: SUMMARY
  // --------------------------------------------------

  const summary = workbook.addWorksheet("Summary");

  summary.columns = [
    { header: "Particulars", key: "particular", width: 34 },
    { header: "Details", key: "details", width: 38 },
  ];

  summary.addRows([
    { particular: "Report", details: "GSTR-3B PREVIEW REPORT" },
    { particular: "Business Name", details: report.business.legalName },
    { particular: "Trade Name", details: report.business.tradeName },
    { particular: "GSTIN", details: report.business.gstin },
    {
      particular: "Registration Type",
      details: report.business.registrationType,
    },
    { particular: "State", details: report.business.state },
    { particular: "State Code", details: report.business.stateCode },
    { particular: "Period From", details: excelDate(report.period.from) },
    { particular: "Period To", details: excelDate(report.period.to) },
    { particular: "Invoice Count", details: report.summary.invoiceCount },
    {
      particular: "Credit Note Count",
      details: report.summary.creditNoteCount,
    },
    { particular: "Debit Note Count", details: report.summary.debitNoteCount },
    { particular: "Purchase Count", details: report.summary.purchaseCount },
    {
      particular: "Purchase Return Count",
      details: report.summary.purchaseReturnCount,
    },
    {
      particular: "Outward Taxable Value",
      details: report.summary.outwardTaxableValue,
    },
    { particular: "Outward CGST", details: report.summary.outwardCgst },
    { particular: "Outward SGST", details: report.summary.outwardSgst },
    { particular: "Outward IGST", details: report.summary.outwardIgst },
    {
      particular: "Outward Total Tax",
      details: report.summary.outwardTotalTax,
    },
    { particular: "Potential ITC", details: report.summary.potentialItc },
    {
      particular: "Net Tax Before Verified ITC",
      details: report.summary.netTaxBeforeVerifiedItc,
    },
    { particular: "Filing Status", details: report.reportInfo.filingStatus },
    { particular: "ITC Status", details: report.reportInfo.itcStatus },
    {
      particular: "Generated At",
      details: excelDate(report.reportInfo.generatedAt),
    },
  ]);


  for (let row = 16; row <= 22; row++) {
    summary.getCell(`B${row}`).numFmt = currencyFormat;
  }

  summary.getCell("B9").numFmt = dateFormat;
  summary.getCell("B10").numFmt = dateFormat;
  summary.getCell("B25").numFmt = dateFormat;

  applySheetStyle(summary);

  // --------------------------------------------------
  // SHEET 2: OUTWARD SUPPLIES
  // --------------------------------------------------

  const outwardSheet = workbook.addWorksheet("Outward Supplies");

  addDocumentRows(outwardSheet, report.documents.outward, "outward");

  // --------------------------------------------------
  // SHEET 3: PURCHASES
  // --------------------------------------------------

  const purchaseSheet = workbook.addWorksheet("Purchases");

  addDocumentRows(purchaseSheet, report.documents.purchases, "purchase");

  // --------------------------------------------------
  // SHEET 4: ITC DETAILS
  // --------------------------------------------------

  const itcSheet = workbook.addWorksheet("ITC Details");

  itcSheet.columns = [
    { header: "Particulars", key: "particular", width: 34 },
    { header: "Taxable Value", key: "taxableValue", width: 20 },
    { header: "CGST", key: "cgst", width: 18 },
    { header: "SGST", key: "sgst", width: 18 },
    { header: "IGST", key: "igst", width: 18 },
    { header: "Total Tax", key: "totalTax", width: 20 },
  ];

  const itc = report.table4.eligibleItc;

  const addItcRow = (label: string, data: TaxBucket) => {
    itcSheet.addRow({
      particular: label,
      taxableValue: data.taxableValue,
      cgst: data.cgst,
      sgst: data.sgst,
      igst: data.igst,
      totalTax: data.totalTax,
    });
  };

  addItcRow("Registered Supplier Purchases", itc.purchases);
  addItcRow("Purchase Returns", itc.purchaseReturns);
  addItcRow("Net Potential ITC", itc.netPotentialItc);
  addItcRow(
    "Unregistered Supplier Purchases",
    report.table4.unregisteredSupplierPurchases
  );

  ["taxableValue", "cgst", "sgst", "igst", "totalTax"].forEach((key) => {
    itcSheet.getColumn(key).numFmt = currencyFormat;
  });

  itcSheet.addRow([]);
  itcSheet.addRow({
    particular: "ITC Status",
    totalTax: itc.status,
  });
  itcSheet.addRow({
    particular: "ITC Source",
    totalTax: itc.source,
  });

  applySheetStyle(itcSheet, { freeze: true });

  // --------------------------------------------------
  // SHEET 5: WARNINGS
  // --------------------------------------------------

  const warningSheet = workbook.addWorksheet("Warnings");

  warningSheet.columns = [
    { header: "Sr. No.", key: "sr", width: 12 },
    { header: "Warning / Limitation", key: "warning", width: 100 },
  ];

  report.reportInfo.warnings.forEach((warning, index) => {
    warningSheet.addRow({
      sr: index + 1,
      warning,
    });
  });

  applySheetStyle(warningSheet, { freeze: true, filter: true });

  // --------------------------------------------------
  // FINAL WORKBOOK DOWNLOAD
  // --------------------------------------------------

  const buffer = await workbook.xlsx.writeBuffer();

  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `GSTR-3B-${report.period.from}-to-${report.period.to}.xlsx`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

export default function Gstr3bPage() {
  const [profiles, setProfiles] = useState<BusinessProfile[]>([]);
  const [businessProfileId, setBusinessProfileId] = useState("");
  const [from, setFrom] = useState(firstDayOfMonth());
  const [to, setTo] = useState(today());

  const [report, setReport] = useState<Gstr3bReport | null>(null);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activeProfiles = useMemo(
    () => profiles.filter((profile) => profile.isActive !== false),
    [profiles]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadProfiles() {
      setProfilesLoading(true);
      setError("");

      try {
        const response = await fetch("/api/admin/billing/business-profile", {
          method: "GET",
          cache: "no-store",
        });

        const result: ApiResponse<BusinessProfile[]> = await response.json();

        if (!response.ok || !result.success || !result.data) {
          throw new Error(
            result.message || "Business Profiles load नहीं हो पाए।"
          );
        }

        if (cancelled) return;

        setProfiles(result.data);

        const active = result.data.filter(
          (profile) => profile.isActive !== false
        );

        const defaultProfile =
          active.find((profile) => profile.isDefault) || active[0];

        if (defaultProfile) {
          setBusinessProfileId(defaultProfile._id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Business Profiles load करने में समस्या हुई।"
          );
        }
      } finally {
        if (!cancelled) setProfilesLoading(false);
      }
    }

    loadProfiles();

    return () => {
      cancelled = true;
    };
  }, []);

  const generateReport = useCallback(async () => {
    if (!businessProfileId) {
      setError("कृपया Business Profile चुनें।");
      return;
    }

    if (!from || !to || from > to) {
      setError("कृपया सही From और To dates चुनें।");
      return;
    }

    setLoading(true);
    setError("");
    setReport(null);

    try {
      const params = new URLSearchParams({
        businessProfileId,
        from,
        to,
      });

      const response = await fetch(
        `/api/admin/billing/reports/gstr-3b?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const result: ApiResponse<Gstr3bReport> = await response.json();

      if (!response.ok || !result.success || !result.data) {
        throw new Error(result.message || "GSTR-3B report generate नहीं हुई।");
      }

      setReport(result.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Report generate करते समय समस्या हुई।"
      );
    } finally {
      setLoading(false);
    }
  }, [businessProfileId, from, to]);

  const summaryCards = report
    ? [
        {
          label: "Outward Taxable Value",
          value: money(report.summary.outwardTaxableValue),
        },
        {
          label: "Output GST",
          value: money(report.summary.outwardTotalTax),
        },
        {
          label: "Potential ITC",
          value: money(report.summary.potentialItc),
        },
        {
          label: "Net Tax Before Verified ITC",
          value: money(report.summary.netTaxBeforeVerifiedItc),
        },
      ]
    : [];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-gray-900">GSTR-3B Report</h1>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Monthly GST summary, outward supplies और input tax credit preview.
          </p>
        </div>

        {report && (
          <button
            type="button"
            onClick={() => void downloadExcel(report)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </button>
        )}
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
          <div>
            <p className="font-semibold text-blue-900">
              GSTR-3B Software Preview
            </p>
            <p className="mt-1 text-sm text-blue-800">
              यह report आपके billing records से तैयार होती है। यह GST portal पर
              filed return नहीं है। ITC केवल potential है; GSTR-2B matching,
              eligibility और reversals verify नहीं किए गए हैं।
            </p>
          </div>
        </div>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <SectionHeading
          title="Report Filters"
          subtitle="Business Profile और return period चुनें।"
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              <Building2 className="mr-1 inline h-4 w-4" />
              Business Profile
            </label>
            <select
              value={businessProfileId}
              onChange={(event) => setBusinessProfileId(event.target.value)}
              disabled={profilesLoading}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
            >
              <option value="">
                {profilesLoading
                  ? "Loading profiles..."
                  : "Select Business Profile"}
              </option>
              {activeProfiles.map((profile) => (
                <option key={profile._id} value={profile._id}>
                  {profile.tradeName || profile.legalName || "Business"} —{" "}
                  {profile.gstin || "No GSTIN"}
                  {profile.isDefault ? " (Default)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              <CalendarDays className="mr-1 inline h-4 w-4" />
              From Date
            </label>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              <CalendarDays className="mr-1 inline h-4 w-4" />
              To Date
            </label>
            <input
              type="date"
              value={to}
              min={from || undefined}
              max={today()}
              onChange={(event) => setTo(event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={generateReport}
            disabled={loading || profilesLoading || !businessProfileId}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {loading ? "Generating..." : "Generate Report"}
          </button>

          <button
            type="button"
            onClick={() => {
              setFrom(firstDayOfMonth());
              setTo(today());
              setReport(null);
              setError("");
            }}
            className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Reset
          </button>
        </div>

        {activeProfiles.length === 0 && !profilesLoading && (
          <p className="mt-3 text-sm text-amber-700">
            कोई active Business Profile नहीं मिला। पहले Billing Settings में
            Business Profile बनाएं या activate करें।
          </p>
        )}
      </section>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white p-12 text-sm text-gray-600">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          GSTR-3B report तैयार हो रही है...
        </div>
      )}

      {report && !loading && (
        <>
          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {report.business.tradeName || report.business.legalName}
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  {report.business.legalName}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  GSTIN: <strong>{report.business.gstin || "-"}</strong>
                </p>
                <p className="text-sm text-gray-600">
                  State: {report.business.state || "-"} (
                  {report.business.stateCode || "-"})
                </p>
              </div>
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                PREVIEW ONLY
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-100 pt-4 md:grid-cols-5">
              <div>
                <p className="text-xs text-gray-500">Period From</p>
                <p className="font-semibold">{report.period.from}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Period To</p>
                <p className="font-semibold">{report.period.to}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Invoices</p>
                <p className="font-semibold">{report.summary.invoiceCount}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Credit / Debit Notes</p>
                <p className="font-semibold">
                  {report.summary.creditNoteCount} /{" "}
                  {report.summary.debitNoteCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Purchases / Returns</p>
                <p className="font-semibold">
                  {report.summary.purchaseCount} /{" "}
                  {report.summary.purchaseReturnCount}
                </p>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <p className="text-sm text-gray-500">{card.label}</p>
                <p className="mt-2 text-xl font-bold text-gray-900">
                  {card.value}
                </p>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading
              title="3.1 — Outward Supplies"
              subtitle="Invoices + Debit Notes − Credit Notes"
            />
            <p className="mb-3 text-sm font-medium text-gray-700">
              {report.table31.taxableOutwardSupplies.label}
            </p>
            <TaxTable
              data={report.table31.taxableOutwardSupplies}
              showInvoiceValue
            />

            <div className="mt-5 rounded-lg bg-amber-50 p-3">
              <p className="text-sm font-semibold text-amber-900">
                Zero GST Rate Items — Classification Required
              </p>
              <p className="mt-1 text-xs text-amber-800">
                API nil-rated, exempt, zero-rated और non-GST supplies को अलग-अलग
                पहचान नहीं सकती।
              </p>
              <div className="mt-3">
                <TaxTable data={report.table31.zeroRateItemsUnclassified} />
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {[
                [
                  "Zero-rated supplies",
                  report.table31.zeroRatedSupplies.status,
                ],
                [
                  "Nil-rated / Exempt supplies",
                  report.table31.nilRatedExemptSupplies.status,
                ],
                [
                  "Reverse charge inward supplies",
                  report.table31.reverseChargeInwardSupplies.status,
                ],
                [
                  "E-commerce Section 9(5)",
                  report.table31.ecommerceSection9_5.status,
                ],
              ].map(([label, status]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3"
                >
                  <span className="text-sm text-gray-700">{label}</span>
                  <StatusText status={status} />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading
              title="3.2 — Inter-State Supplies"
              subtitle="Customers without GSTIN, grouped by Place of Supply. This section is partial."
            />

            {report.table32.interStateSuppliesToUnregistered.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-[650px] w-full text-sm">
                  <thead className="bg-gray-50 text-gray-600">
                    <tr>
                      <th className="px-4 py-3 text-left">Place of Supply</th>
                      <th className="px-4 py-3 text-right">Taxable Value</th>
                      <th className="px-4 py-3 text-right">IGST</th>
                      <th className="px-4 py-3 text-right">Total Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.table32.interStateSuppliesToUnregistered.map(
                      (row) => (
                        <tr
                          key={row.placeOfSupply}
                          className="border-t border-gray-100"
                        >
                          <td className="px-4 py-3">{row.placeOfSupply}</td>
                          <td className="px-4 py-3 text-right">
                            {money(row.taxableValue)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {money(row.igst)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">
                            {money(row.totalTax)}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-lg bg-gray-50 p-5 text-center text-sm text-gray-500">
                इस अवधि में matching inter-state unregistered supplies नहीं
                मिलीं।
              </p>
            )}
            <div className="mt-3">
              <StatusText status={report.table32.status} />
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading
              title="4 — Eligible Input Tax Credit (ITC)"
              subtitle="Registered supplier purchases minus completed purchase returns. Potential ITC only."
            />

            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="font-semibold text-amber-900">
                ITC Status:{" "}
                {report.table4.eligibleItc.status.replaceAll("_", " ")}
              </p>
              <p className="mt-1 text-sm text-amber-800">
                {report.table4.eligibleItc.source}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                GSTR-2B matching, ITC eligibility और reversals verify नहीं किए
                गए हैं।
              </p>
            </div>

            <h3 className="mb-2 text-sm font-semibold text-gray-800">
              Registered Supplier Purchases
            </h3>
            <TaxTable data={report.table4.eligibleItc.purchases} />

            <h3 className="mb-2 mt-5 text-sm font-semibold text-gray-800">
              Less: Purchase Returns
            </h3>
            <TaxTable data={report.table4.eligibleItc.purchaseReturns} />

            <h3 className="mb-2 mt-5 text-sm font-semibold text-gray-800">
              Net Potential ITC
            </h3>
            <TaxTable data={report.table4.eligibleItc.netPotentialItc} />

            <div className="mt-5 rounded-lg border border-gray-200 p-3">
              <p className="mb-2 text-sm font-semibold text-gray-800">
                Unregistered Supplier Purchases
              </p>
              <TaxTable data={report.table4.unregisteredSupplierPurchases} />
              <p className="mt-2 text-xs text-gray-500">
                {report.table4.unregisteredSupplierPurchases.note}
              </p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                ["Import of Goods", report.table4.importOfGoods.status],
                ["Import of Services", report.table4.importOfServices.status],
                ["Reverse Charge ITC", report.table4.reverseChargeItc.status],
                ["ITC Reversals", report.table4.itcReversals.status],
                ["Ineligible ITC", report.table4.ineligibleItc.status],
              ].map(([label, status]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3"
                >
                  <span className="text-sm text-gray-700">{label}</span>
                  <StatusText status={status} />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading title="5 — Exempt / Nil / Non-GST Inward Supplies" />
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 p-3">
              <span className="text-sm text-gray-700">
                Inward exempt, nil-rated and non-GST supplies
              </span>
              <StatusText
                status={report.table5.inwardExemptNilNonGstSupplies.status}
              />
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading
              title="5.1 — Interest and Late Fee"
              subtitle="These amounts are not captured by the current billing models."
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-gray-200 p-3">
                <span className="text-sm">Interest</span>
                <StatusText status={report.table51.interest.status} />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-gray-200 p-3">
                <span className="text-sm">Late Fee</span>
                <StatusText status={report.table51.lateFee.status} />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading
              title="6.1 — Payment of Tax"
              subtitle="Tax payable summary. ITC utilisation and cash payment are not captured."
            />
            <TaxTable data={report.table61.taxPayable} />
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                ["ITC Utilisation", report.table61.itcUtilisation.status],
                ["Cash Payment", report.table61.cashPayment.status],
                ["Cess", report.table61.cess.status],
              ].map(([label, status]) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3"
                >
                  <span className="text-sm text-gray-700">{label}</span>
                  <StatusText status={status} />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading
              title={`Outward Documents (${report.documents.outward.length})`}
              subtitle="Invoices, credit notes और debit notes."
            />
            <DocumentTable rows={report.documents.outward} type="outward" />
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <SectionHeading
              title={`Purchase Documents (${report.documents.purchases.length})`}
              subtitle="Received purchases और completed purchase returns."
            />
            <DocumentTable rows={report.documents.purchases} type="purchase" />
          </section>

          <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-700" />
              <h2 className="font-bold text-amber-900">Report Warnings</h2>
            </div>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-amber-900">
              {report.reportInfo.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`}>{warning}</li>
              ))}
            </ul>
          </section>

          <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-4 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between">
            <span>Source: {report.reportInfo.source}</span>
            <span>Generated: {dateLabel(report.reportInfo.generatedAt)}</span>
          </div>
        </>
      )}

      {!report && !loading && !error && (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-gray-400" />
          <h3 className="mt-3 font-semibold text-gray-800">
            GSTR-3B Report तैयार करें
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Business Profile और date range चुनकर Generate Report पर क्लिक करें।
          </p>
        </div>
      )}
    </div>
  );
}
