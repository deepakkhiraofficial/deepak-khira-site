
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCreditNote from "@/models/BillingCreditNote";
import BillingDebitNote from "@/models/BillingDebitNote";
import BillingPurchase from "@/models/BillingPurchase";
import BillingPurchaseReturn from "@/models/BillingPurchaseReturn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AnyRecord = Record<string, any>;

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
    !admin?.id ||
    admin.role !== "admin" ||
    !mongoose.Types.ObjectId.isValid(admin.id)
  ) {
    return null;
  }

  return admin;
}

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseDateRange(from: string, to: string) {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;

  if (!datePattern.test(from) || !datePattern.test(to)) {
    return null;
  }

  const isValidDate = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  };

  if (!isValidDate(from) || !isValidDate(to)) {
    return null;
  }

  const start = new Date(`${from}T00:00:00.000+05:30`);
  const end = new Date(`${to}T23:59:59.999+05:30`);

  if (start > end) {
    return null;
  }

  return { start, end };
}

function createTaxBucket() {
  return {
    taxableValue: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    totalTax: 0,
  };
}

function addTax(
  target: AnyRecord,
  source: AnyRecord,
  multiplier = 1
) {
  target.taxableValue += toNumber(source.taxableValue) * multiplier;
  target.cgst += toNumber(source.cgst) * multiplier;
  target.sgst += toNumber(source.sgst) * multiplier;
  target.igst += toNumber(source.igst) * multiplier;
  target.totalTax += toNumber(source.totalTax) * multiplier;
}

function finalizeTax(bucket: AnyRecord) {
  return {
    taxableValue: roundMoney(bucket.taxableValue),
    cgst: roundMoney(bucket.cgst),
    sgst: roundMoney(bucket.sgst),
    igst: roundMoney(bucket.igst),
    totalTax: roundMoney(bucket.totalTax),
  };
}

function getDocumentTax(document: AnyRecord) {
  const cgst = toNumber(document.totalCgst);
  const sgst = toNumber(document.totalSgst);
  const igst = toNumber(document.totalIgst);

  return {
    taxableValue: toNumber(
      document.taxableAmount ?? document.taxableValue
    ),
    cgst,
    sgst,
    igst,
    totalTax: roundMoney(cgst + sgst + igst),
    invoiceValue: toNumber(document.grandTotal),
  };
}

// GST rate 0 is kept separate because the current models
// do not distinguish nil-rated, exempt, zero-rated and non-GST.
function getItemClassification(items: AnyRecord[] = []) {
  const taxable = createTaxBucket();
  const zeroRate = createTaxBucket();

  for (const item of items) {
    const rate = toNumber(item.gstRate);

    const tax = {
      taxableValue: toNumber(item.taxableValue),
      cgst: toNumber(item.cgstAmount),
      sgst: toNumber(item.sgstAmount),
      igst: toNumber(item.igstAmount),
      totalTax: roundMoney(
        toNumber(item.cgstAmount) +
          toNumber(item.sgstAmount) +
          toNumber(item.igstAmount)
      ),
    };

    if (rate > 0) {
      addTax(taxable, tax);
    } else {
      addTax(zeroRate, tax);
    }
  }

  return {
    taxable: finalizeTax(taxable),
    zeroRate: finalizeTax(zeroRate),
  };
}

function getCustomerGstin(document: AnyRecord) {
  return String(document?.customerSnapshot?.gstin || "")
    .trim()
    .toUpperCase();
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

function buildOutwardRow(
  document: AnyRecord,
  type: "INVOICE" | "CREDIT_NOTE" | "DEBIT_NOTE"
) {
  const isInvoice = type === "INVOICE";
  const isCreditNote = type === "CREDIT_NOTE";

  return {
    id: String(document._id),
    documentType: type,
    documentNumber: String(
      isInvoice
        ? document.invoiceNumber
        : isCreditNote
          ? document.creditNoteNumber
          : document.debitNoteNumber
    ),
    date: isInvoice
      ? document.invoiceDate
      : isCreditNote
        ? document.creditNoteDate
        : document.debitNoteDate,
    customerName: getCustomerName(document),
    customerGstin: getCustomerGstin(document),
    placeOfSupply: getPlaceOfSupply(document),
    supplyType: document.supplyType || "",
    taxableValue: getDocumentTax(document).taxableValue,
    cgst: getDocumentTax(document).cgst,
    sgst: getDocumentTax(document).sgst,
    igst: getDocumentTax(document).igst,
    totalTax: getDocumentTax(document).totalTax,
    invoiceValue: getDocumentTax(document).invoiceValue,
  };
}

function buildPurchaseRow(
  document: AnyRecord,
  type: "PURCHASE" | "PURCHASE_RETURN"
) {
  const isPurchase = type === "PURCHASE";

  const supplier = document.supplier || {};

  const tax = getDocumentTax({
    taxableAmount: document.taxableValue,
    totalCgst: document.totalCgst,
    totalSgst: document.totalSgst,
    totalIgst: document.totalIgst,
    grandTotal: document.grandTotal,
  });

  return {
    id: String(document._id),
    documentType: type,

    documentNumber: isPurchase
      ? document.purchaseNumber
      : document.returnNumber,

    date: isPurchase
      ? document.purchaseDate
      : document.returnDate,

    supplierName:
      supplier.supplierName ||
      supplier.companyName ||
      document.supplierName ||
      document.companyName ||
      "",

    supplierGstin:
      supplier.gstin ||
      document.gstin ||
      "",

    supplierType:
      supplier.supplierType ||
      document.supplierType ||
      "",

    taxableValue: tax.taxableValue,
    cgst: tax.cgst,
    sgst: tax.sgst,
    igst: tax.igst,
    totalTax: tax.totalTax,
    invoiceValue: tax.invoiceValue,
  };
}

export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized access.", null, 401);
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
        "Provide valid dates in YYYY-MM-DD format.",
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

    const [
      invoices,
      creditNotes,
      debitNotes,
      purchases,
      purchaseReturns,
    ] = await Promise.all([
      BillingInvoice.find({
        ...commonFilter,
        status: "ISSUED",
        invoiceDate: {
          $gte: dateRange.start,
          $lte: dateRange.end,
        },
      })
        .select(
          "invoiceNumber invoiceDate customerSnapshot placeOfSupply placeOfSupplyStateCode supplyType items taxableAmount totalCgst totalSgst totalIgst grandTotal"
        )
        .sort({ invoiceDate: 1 })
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
          "creditNoteNumber creditNoteDate customerSnapshot stateCode placeOfSupply supplyType items taxableAmount totalCgst totalSgst totalIgst grandTotal"
        )
        .sort({ creditNoteDate: 1 })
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
          "debitNoteNumber debitNoteDate customerSnapshot stateCode placeOfSupply supplyType items taxableAmount totalCgst totalSgst totalIgst grandTotal"
        )
        .sort({ debitNoteDate: 1 })
        .lean(),

      BillingPurchase.find({
        ...commonFilter,
        purchaseStatus: "RECEIVED",
        purchaseDate: {
          $gte: dateRange.start,
          $lte: dateRange.end,
        },
      })
        .select(
          "purchaseNumber purchaseDate supplier items taxableValue totalCgst totalSgst totalIgst totalTax grandTotal"
        )
        .sort({ purchaseDate: 1 })
        .lean(),

      BillingPurchaseReturn.find({
        ...commonFilter,
        returnStatus: "COMPLETED",
        returnDate: {
          $gte: dateRange.start,
          $lte: dateRange.end,
        },
      })
        .select(
          "returnNumber returnDate supplier items taxableValue totalCgst totalSgst totalIgst totalTax grandTotal"
        )
        .sort({ returnDate: 1 })
        .lean(),
    ]);

    // --------------------------------------------------
    // 3.1 OUTWARD SUPPLIES
    // Invoices + Debit Notes - Credit Notes
    // --------------------------------------------------

    const outwardInvoices = invoices as AnyRecord[];
    const outwardCreditNotes = creditNotes as AnyRecord[];
    const outwardDebitNotes = debitNotes as AnyRecord[];

    const outwardTax = createTaxBucket();
    const zeroRateOutward = createTaxBucket();

    let outwardInvoiceValue = 0;

    const outwardRows = [
      ...outwardInvoices.map((doc) =>
        buildOutwardRow(doc, "INVOICE")
      ),
      ...outwardDebitNotes.map((doc) =>
        buildOutwardRow(doc, "DEBIT_NOTE")
      ),
      ...outwardCreditNotes.map((doc) =>
        buildOutwardRow(doc, "CREDIT_NOTE")
      ),
    ];

    const addOutwardDocument = (
      document: AnyRecord,
      multiplier: number
    ) => {
      const classification = getItemClassification(
        document.items || []
      );

      // Use stored document tax components as source of truth.
      const documentTax = getDocumentTax(document);

      const taxableDocumentTax = {
        taxableValue: classification.taxable.taxableValue,
        cgst: documentTax.cgst,
        sgst: documentTax.sgst,
        igst: documentTax.igst,
        totalTax: documentTax.totalTax,
      };

      addTax(outwardTax, taxableDocumentTax, multiplier);
      addTax(zeroRateOutward, classification.zeroRate, multiplier);

      outwardInvoiceValue +=
        documentTax.invoiceValue * multiplier;
    };

    for (const invoice of outwardInvoices) {
      addOutwardDocument(invoice, 1);
    }

    for (const note of outwardDebitNotes) {
      addOutwardDocument(note, 1);
    }

    for (const note of outwardCreditNotes) {
      addOutwardDocument(note, -1);
    }

    // 3.1(a): taxable outward supplies
    const section31a = finalizeTax(outwardTax);

    // 3.2: Inter-state supplies to customers without GSTIN.
    // Composition and UIN recipient classifications are not stored
    // in the current customer snapshot, so this is a partial summary.
    const interStateUnregisteredMap = new Map<
      string,
      AnyRecord
    >();

    for (const invoice of outwardInvoices) {
      const gstin = getCustomerGstin(invoice);
      const supplyType = String(invoice.supplyType || "").toUpperCase();

      if (gstin || supplyType !== "INTER_STATE") continue;

      const stateCode = getPlaceOfSupply(invoice) || "NOT_PROVIDED";

      if (!interStateUnregisteredMap.has(stateCode)) {
        interStateUnregisteredMap.set(stateCode, {
          placeOfSupply: stateCode,
          ...createTaxBucket(),
        });
      }

      let bucket = interStateUnregisteredMap.get(stateCode);

      // Keep the accumulator explicitly defined for TypeScript strict mode.
      // The bucket is normally created above, but this guard also protects
      // against future changes to the map initialization logic.
      if (!bucket) {
        bucket = {
          placeOfSupply: stateCode,
          ...createTaxBucket(),
        };

        interStateUnregisteredMap.set(stateCode, bucket);
      }

      const tax = getDocumentTax(invoice);

      addTax(bucket, {
        taxableValue: tax.taxableValue,
        cgst: tax.cgst,
        sgst: tax.sgst,
        igst: tax.igst,
        totalTax: tax.totalTax,
      });
    }

    const interStateUnregistered = Array.from(
      interStateUnregisteredMap.values()
    ).map((bucket) => ({
      placeOfSupply: bucket.placeOfSupply,
      ...finalizeTax(bucket),
    }));

    // --------------------------------------------------
    // 4. INPUT TAX CREDIT - POTENTIAL ONLY
    // Registered supplier purchases - purchase returns
    // --------------------------------------------------

    const purchaseRows = [
      ...(purchases as AnyRecord[]).map((doc) =>
        buildPurchaseRow(doc, "PURCHASE")
      ),
      ...(purchaseReturns as AnyRecord[]).map((doc) =>
        buildPurchaseRow(doc, "PURCHASE_RETURN")
      ),
    ];

    const registeredPurchaseTax = createTaxBucket();
    const registeredReturnTax = createTaxBucket();
    const unregisteredPurchaseTax = createTaxBucket();

    const addPurchaseTax = (
      document: AnyRecord,
      target: AnyRecord
    ) => {
      const classification = getItemClassification(
        document.items || []
      );

      const tax = {
        taxableValue: classification.taxable.taxableValue,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
      };

      for (const item of document.items || []) {
        if (toNumber(item.gstRate) <= 0) continue;

        tax.cgst += toNumber(item.cgstAmount);
        tax.sgst += toNumber(item.sgstAmount);
        tax.igst += toNumber(item.igstAmount);
      }

      tax.totalTax = roundMoney(
        tax.cgst + tax.sgst + tax.igst
      );

      addTax(target, tax);
    };

    const getSupplierType = (document: AnyRecord) =>
      String(
        document?.supplier?.supplierType ||
          document?.supplierType ||
          ""
      )
        .trim()
        .toUpperCase();

    for (const purchase of purchases as AnyRecord[]) {
      if (getSupplierType(purchase) === "REGISTERED") {
        addPurchaseTax(purchase, registeredPurchaseTax);
      } else {
        addPurchaseTax(purchase, unregisteredPurchaseTax);
      }
    }

    for (const purchaseReturn of purchaseReturns as AnyRecord[]) {
      if (getSupplierType(purchaseReturn) === "REGISTERED") {
        addPurchaseTax(purchaseReturn, registeredReturnTax);
      }
    }

    const potentialItc = {
      taxableValue: roundMoney(
        registeredPurchaseTax.taxableValue -
          registeredReturnTax.taxableValue
      ),
      cgst: roundMoney(
        registeredPurchaseTax.cgst - registeredReturnTax.cgst
      ),
      sgst: roundMoney(
        registeredPurchaseTax.sgst - registeredReturnTax.sgst
      ),
      igst: roundMoney(
        registeredPurchaseTax.igst - registeredReturnTax.igst
      ),
      totalTax: roundMoney(
        registeredPurchaseTax.totalTax -
          registeredReturnTax.totalTax
      ),
    };

    // --------------------------------------------------
    // REPORT DATA
    // --------------------------------------------------

    const warnings = [
      "This report is a software preview and is not a filed GST return.",
      "Purchase GST is shown as potential ITC only. GSTR-2B matching, eligibility and reversals are not verified.",
      "RCM transactions are not separately captured in the current models.",
      "Nil-rated, exempt, zero-rated and non-GST supplies cannot be distinguished using the current GST rate fields.",
      "E-commerce Section 9(5), cess, interest, late fee and tax payment utilisation data are not captured.",
      "Inter-state recipient summary only identifies customers without a GSTIN. Composition and UIN recipient data are not separately captured.",
    ];

    if (business.registrationType !== "REGULAR") {
      warnings.push(
        `Business registration type is ${business.registrationType}. Confirm the applicable return type before using this report.`
      );
    }

    const data = {
      business: {
        id: String(business._id),
        legalName: business.legalName || "",
        tradeName: business.tradeName || "",
        gstin: business.gstin || "",
        registrationType: business.registrationType || "",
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
        purchaseCount: purchases.length,
        purchaseReturnCount: purchaseReturns.length,

        outwardTaxableValue: section31a.taxableValue,
        outwardCgst: section31a.cgst,
        outwardSgst: section31a.sgst,
        outwardIgst: section31a.igst,
        outwardTotalTax: section31a.totalTax,

        potentialItc: potentialItc.totalTax,

        netTaxBeforeVerifiedItc: section31a.totalTax,
      },

      table31: {
        taxableOutwardSupplies: {
          label: "3.1(a) Other than zero-rated, nil-rated and exempted",
          ...section31a,
          invoiceValue: roundMoney(outwardInvoiceValue),
        },

        zeroRateItemsUnclassified: {
          label: "Zero GST rate items - classification required",
          ...finalizeTax(zeroRateOutward),
        },

        zeroRatedSupplies: {
          status: "NOT_CAPTURED",
        },

        nilRatedExemptSupplies: {
          status: "NOT_CAPTURED",
        },

        reverseChargeInwardSupplies: {
          status: "NOT_CAPTURED",
        },

        ecommerceSection9_5: {
          status: "NOT_CAPTURED",
        },
      },

      table32: {
        interStateSuppliesToUnregistered: interStateUnregistered,
        status: "PARTIAL",
      },

      table4: {
        eligibleItc: {
          status: "POTENTIAL_ONLY",
          source: "Registered supplier purchases minus completed purchase returns",
          purchases: finalizeTax(registeredPurchaseTax),
          purchaseReturns: finalizeTax(registeredReturnTax),
          netPotentialItc: potentialItc,
        },

        unregisteredSupplierPurchases: {
          ...finalizeTax(unregisteredPurchaseTax),
          note: "Shown separately; not included in potential ITC.",
        },

        importOfGoods: {
          status: "NOT_CAPTURED",
        },

        importOfServices: {
          status: "NOT_CAPTURED",
        },

        reverseChargeItc: {
          status: "NOT_CAPTURED",
        },

        itcReversals: {
          status: "NOT_CAPTURED",
        },

        ineligibleItc: {
          status: "NOT_CAPTURED",
        },
      },

      table5: {
        inwardExemptNilNonGstSupplies: {
          status: "NOT_CAPTURED",
        },
      },

      table51: {
        interest: {
          status: "NOT_CAPTURED",
        },
        lateFee: {
          status: "NOT_CAPTURED",
        },
      },

      table61: {
        taxPayable: {
          ...section31a,
        },
        itcUtilisation: {
          status: "NOT_CAPTURED",
        },
        cashPayment: {
          status: "NOT_CAPTURED",
        },
        cess: {
          status: "NOT_CAPTURED",
        },
      },

      documents: {
        outward: outwardRows,
        purchases: purchaseRows,
      },

      reportInfo: {
        generatedAt: new Date().toISOString(),
        source:
          "Issued invoices, issued credit/debit notes, received purchases and completed purchase returns",
        filingStatus: "PREVIEW_ONLY",
        itcStatus: "POTENTIAL_ONLY",
        warnings,
      },
    };

    return respond(
      true,
      "GSTR-3B preview generated successfully.",
      data
    );
  } catch (error) {
    console.error("[GSTR-3B REPORT ERROR]", error);

    return respond(
      false,
      "Unable to generate GSTR-3B report.",
      null,
      500
    );
  }
}
