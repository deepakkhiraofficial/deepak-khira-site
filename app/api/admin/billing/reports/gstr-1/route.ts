
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCreditNote from "@/models/BillingCreditNote";
import BillingDebitNote from "@/models/BillingDebitNote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

// Current B2CL classification threshold used by this report.
// Verify applicable GST return instructions before filing.
const B2CL_THRESHOLD = 100000;

type AnyRecord = Record<string, any>;

type TaxBucket = {
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
};

type DocumentTaxBucket = TaxBucket & {
  invoiceValue: number;
};

type RateBucket = TaxBucket & {
  gstRate: number;
};

type HsnBucket = TaxBucket & {
  hsnSacCode: string;
  description: string;
  quantity: number;
  unit: string;
};

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json(
    { success, message, data },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

async function authorizeAdmin() {
  const admin = await getAuthUser("admin-token");

  if (
    !admin ||
    admin.role !== "admin" ||
    !mongoose.Types.ObjectId.isValid(admin.id)
  ) {
    return null;
  }

  return admin;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseDateRange(from: string, to: string) {
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  
    if (!datePattern.test(from) || !datePattern.test(to)) {
      return null;
    }
  
    const isValidCalendarDate = (value: string) => {
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
  
      return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
      );
    };
  
    if (!isValidCalendarDate(from) || !isValidCalendarDate(to)) {
      return null;
    }
  
    const start = new Date(`${from}T00:00:00.000+05:30`);
    const end = new Date(`${to}T23:59:59.999+05:30`);
  
    if (start > end) return null;
  
    return { start, end };
  }

function getGstin(document: AnyRecord) {
  const value = String(
    document?.customerSnapshot?.gstin || ""
  )
    .trim()
    .toUpperCase();

  return GSTIN_REGEX.test(value) ? value : "";
}

function getCustomerName(document: AnyRecord) {
  return (
    document?.customerSnapshot?.businessName ||
    document?.customerSnapshot?.customerName ||
    "Unregistered Customer"
  );
}

function getPlaceOfSupply(document: AnyRecord) {
  return String(
    document?.stateCode ||
      document?.placeOfSupplyStateCode ||
      document?.customerSnapshot?.billingAddress?.stateCode ||
      ""
  ).trim();
}

function getSupplyType(document: AnyRecord) {
  return String(document?.supplyType || "").toUpperCase();
}

function getDocumentTax(document: AnyRecord) {
  return {
    taxableValue: toNumber(
      document.taxableAmount ?? document.taxableValue
    ),
    cgst: toNumber(document.totalCgst),
    sgst: toNumber(document.totalSgst),
    igst: toNumber(document.totalIgst),
    totalTax: roundMoney(
      toNumber(document.totalCgst) +
        toNumber(document.totalSgst) +
        toNumber(document.totalIgst)
    ),
    invoiceValue: toNumber(document.grandTotal),
  };
}

function getItemTax(item: AnyRecord) {
  const cgst = toNumber(item.cgstAmount);
  const sgst = toNumber(item.sgstAmount);
  const igst = toNumber(item.igstAmount);

  return {
    taxableValue: toNumber(
      item.taxableValue ?? item.taxableAmount
    ),
    cgst,
    sgst,
    igst,
    totalTax: roundMoney(cgst + sgst + igst),
    gstRate: toNumber(item.gstRate),
  };
}

function createTaxBucket(): TaxBucket {
  return {
    taxableValue: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    totalTax: 0,
  };
}

function addTax(
  target: TaxBucket,
  source: AnyRecord,
  multiplier = 1
) {
  target.taxableValue += toNumber(source.taxableValue) * multiplier;
  target.cgst += toNumber(source.cgst) * multiplier;
  target.sgst += toNumber(source.sgst) * multiplier;
  target.igst += toNumber(source.igst) * multiplier;
  target.totalTax += toNumber(source.totalTax) * multiplier;
}

function finalizeTaxBucket(bucket: TaxBucket) {
  return {
    taxableValue: roundMoney(bucket.taxableValue),
    cgst: roundMoney(bucket.cgst),
    sgst: roundMoney(bucket.sgst),
    igst: roundMoney(bucket.igst),
    totalTax: roundMoney(bucket.totalTax),
  };
}

function buildDocumentRow(
  document: AnyRecord,
  documentType: "INVOICE" | "CREDIT_NOTE" | "DEBIT_NOTE"
) {
  const isInvoice = documentType === "INVOICE";
  const isCreditNote = documentType === "CREDIT_NOTE";

  const number = isInvoice
    ? document.invoiceNumber
    : isCreditNote
      ? document.creditNoteNumber
      : document.debitNoteNumber;

  const date = isInvoice
    ? document.invoiceDate
    : isCreditNote
      ? document.creditNoteDate
      : document.debitNoteDate;

  const tax = getDocumentTax(document);

  return {
    id: String(document._id),
    documentType,
    documentNumber: String(number || ""),
    date,
    customerName: getCustomerName(document),
    customerGstin: getGstin(document),
    placeOfSupply: getPlaceOfSupply(document),
    supplyType: getSupplyType(document),
    taxableValue: tax.taxableValue,
    cgst: tax.cgst,
    sgst: tax.sgst,
    igst: tax.igst,
    totalTax: tax.totalTax,
    invoiceValue: tax.invoiceValue,
    reason: document.reason || "",
    reasonDescription: document.reasonDescription || "",
  };
}

export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;

    const businessProfileId =
      params.get("businessProfileId") || "";

    const from = params.get("from") || "";
    const to = params.get("to") || "";

    if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return respond(
        false,
        "A valid business profile is required.",
        null,
        400
      );
    }

    const dateRange = parseDateRange(from, to);

    if (!dateRange) {
      return respond(
        false,
        "Provide valid dates in YYYY-MM-DD format. The start date must not be after the end date.",
        null,
        400
      );
    }

    const business = await BusinessProfile.findOne({
      _id: businessProfileId,
      ownerId: admin.id,
      isActive: true,
    }).lean();

    if (!business) {
      return respond(
        false,
        "Active business profile not found.",
        null,
        404
      );
    }

    const ownerId = new mongoose.Types.ObjectId(admin.id);
    const profileId = new mongoose.Types.ObjectId(businessProfileId);

    const commonFilter = {
      ownerId,
      businessProfileId: profileId,
    };

    const [invoices, creditNotes, debitNotes] = await Promise.all([
      BillingInvoice.find({
        ...commonFilter,
        status: "ISSUED",
        invoiceDate: {
          $gte: dateRange.start,
          $lte: dateRange.end,
        },
      })
        .select(
          "invoiceNumber invoiceDate customerSnapshot placeOfSupply placeOfSupplyStateCode stateCode supplyType items taxableAmount totalCgst totalSgst totalIgst grandTotal"
        )
        .sort({ invoiceDate: 1, invoiceNumber: 1 })
        .lean(),

      BillingCreditNote.find({
        ...commonFilter,
        status: "ISSUED",
        creditNoteDate: {
          $gte: dateRange.start,
          $lte: dateRange.end,
        },
      })
        .select(
          "creditNoteNumber creditNoteDate customerSnapshot stateCode placeOfSupply supplyType items taxableAmount totalCgst totalSgst totalIgst grandTotal reason reasonDescription"
        )
        .sort({ creditNoteDate: 1, creditNoteNumber: 1 })
        .lean(),

      BillingDebitNote.find({
        ...commonFilter,
        status: "ISSUED",
        debitNoteDate: {
          $gte: dateRange.start,
          $lte: dateRange.end,
        },
      })
        .select(
          "debitNoteNumber debitNoteDate customerSnapshot stateCode placeOfSupply supplyType items taxableAmount totalCgst totalSgst totalIgst grandTotal reason reasonDescription"
        )
        .sort({ debitNoteDate: 1, debitNoteNumber: 1 })
        .lean(),
    ]);

    const b2b: AnyRecord[] = [];
    const b2cl: AnyRecord[] = [];
    const b2cs: AnyRecord[] = [];

    const invoiceRows = invoices.map((invoice: AnyRecord) =>
      buildDocumentRow(invoice, "INVOICE")
    );

    const creditNoteRows = creditNotes.map((note: AnyRecord) =>
      buildDocumentRow(note, "CREDIT_NOTE")
    );

    const debitNoteRows = debitNotes.map((note: AnyRecord) =>
      buildDocumentRow(note, "DEBIT_NOTE")
    );

    for (const row of invoiceRows) {
      if (row.customerGstin) {
        b2b.push(row);
      } else if (
        row.supplyType === "INTER_STATE" &&
        row.invoiceValue > B2CL_THRESHOLD
      ) {
        b2cl.push(row);
      } else {
        b2cs.push(row);
      }
    }

    // Tax rate summary: invoices + debit notes - credit notes.
    const rateMap = new Map<number, RateBucket>();

    // HSN summary: invoices + debit notes - credit notes.
    const hsnMap = new Map<string, HsnBucket>();

    function updateItemSummaries(
      document: AnyRecord,
      multiplier: number
    ) {
      for (const item of document.items || []) {
        const tax = getItemTax(item);
        const rate = tax.gstRate;

        let rateBucket = rateMap.get(rate);

        if (!rateBucket) {
          rateBucket = {
            gstRate: rate,
            ...createTaxBucket(),
          };

          rateMap.set(rate, rateBucket);
        }

        addTax(rateBucket, tax, multiplier);

        const hsn = String(item.hsnSacCode || "").trim() || "NOT_PROVIDED";

        let hsnBucket = hsnMap.get(hsn);

        if (!hsnBucket) {
          hsnBucket = {
            hsnSacCode: hsn,
            description:
              String(item.name || item.productName || "").trim(),
            quantity: 0,
            unit: String(item.unit || "PCS"),
            ...createTaxBucket(),
          };

          hsnMap.set(hsn, hsnBucket);
        }

        hsnBucket.quantity += toNumber(item.quantity) * multiplier;
        addTax(hsnBucket, tax, multiplier);
      }
    }

    for (const invoice of invoices as AnyRecord[]) {
      updateItemSummaries(invoice, 1);
    }

    for (const note of debitNotes as AnyRecord[]) {
      updateItemSummaries(note, 1);
    }

    for (const note of creditNotes as AnyRecord[]) {
      updateItemSummaries(note, -1);
    }

    const rateSummary = Array.from(rateMap.values())
      .map((bucket) => ({
        gstRate: bucket.gstRate,
        ...finalizeTaxBucket(bucket),
      }))
      .sort((a, b) => a.gstRate - b.gstRate);

    const hsnSummary = Array.from(hsnMap.values())
      .map((bucket) => ({
        hsnSacCode: bucket.hsnSacCode,
        description: bucket.description,
        quantity: roundMoney(bucket.quantity),
        unit: bucket.unit,
        ...finalizeTaxBucket(bucket),
      }))
      .sort((a, b) =>
        a.hsnSacCode.localeCompare(b.hsnSacCode)
      );

    const invoiceTax = invoices.reduce(
      (sum: DocumentTaxBucket, invoice: AnyRecord) => {
        addTax(sum, getDocumentTax(invoice));
        sum.invoiceValue += toNumber(invoice.grandTotal);
        return sum;
      },
      { ...createTaxBucket(), invoiceValue: 0 }
    );

    const creditNoteTax = creditNotes.reduce(
      (sum: DocumentTaxBucket, note: AnyRecord) => {
        addTax(sum, getDocumentTax(note));
        sum.invoiceValue += toNumber(note.grandTotal);
        return sum;
      },
      { ...createTaxBucket(), invoiceValue: 0 }
    );

    const debitNoteTax = debitNotes.reduce(
      (sum: DocumentTaxBucket, note: AnyRecord) => {
        addTax(sum, getDocumentTax(note));
        sum.invoiceValue += toNumber(note.grandTotal);
        return sum;
      },
      { ...createTaxBucket(), invoiceValue: 0 }
    );

    const netTax = {
      taxableValue: roundMoney(
        invoiceTax.taxableValue +
          debitNoteTax.taxableValue -
          creditNoteTax.taxableValue
      ),
      cgst: roundMoney(
        invoiceTax.cgst + debitNoteTax.cgst - creditNoteTax.cgst
      ),
      sgst: roundMoney(
        invoiceTax.sgst + debitNoteTax.sgst - creditNoteTax.sgst
      ),
      igst: roundMoney(
        invoiceTax.igst + debitNoteTax.igst - creditNoteTax.igst
      ),
      totalTax: roundMoney(
        invoiceTax.totalTax +
          debitNoteTax.totalTax -
          creditNoteTax.totalTax
      ),
      invoiceValue: roundMoney(
        invoiceTax.invoiceValue +
          debitNoteTax.invoiceValue -
          creditNoteTax.invoiceValue
      ),
    };

    const data = {
      business: {
        id: String(business._id),
        legalName: business.legalName || "",
        tradeName: business.tradeName || "",
        gstin: business.gstin || "",
        state: business.state || "",
        stateCode: business.stateCode || "",
      },

      period: {
        from,
        to,
        timezone: "Asia/Kolkata",
      },

      summary: {
        invoiceCount: invoices.length,
        creditNoteCount: creditNotes.length,
        debitNoteCount: debitNotes.length,
        b2bCount: b2b.length,
        b2clCount: b2cl.length,
        b2csCount: b2cs.length,
        ...netTax,
      },

      b2b,
      b2cl,
      b2cs,

      documents: {
        invoices: invoiceRows,
        creditNotes: creditNoteRows,
        debitNotes: debitNoteRows,
      },

      adjustments: {
        invoices: {
          ...finalizeTaxBucket(invoiceTax),
          invoiceValue: roundMoney(invoiceTax.invoiceValue),
        },
        creditNotes: {
          ...finalizeTaxBucket(creditNoteTax),
          invoiceValue: roundMoney(creditNoteTax.invoiceValue),
        },
        debitNotes: {
          ...finalizeTaxBucket(debitNoteTax),
          invoiceValue: roundMoney(debitNoteTax.invoiceValue),
        },
      },

      rateSummary,
      hsnSummary,

      reportInfo: {
        generatedAt: new Date().toISOString(),
        b2clThreshold: B2CL_THRESHOLD,
        source: "Issued billing invoices and issued credit/debit notes",
        filingStatus: "PREVIEW_ONLY",
      },
    };

    return respond(
      true,
      "GSTR-1 report generated successfully.",
      data
    );
  } catch (error: any) {
    console.error("[GSTR-1 REPORT GET]", error);

    return respond(
      false,
      "Unable to generate GSTR-1 report.",
      null,
      500
    );
  }
}
