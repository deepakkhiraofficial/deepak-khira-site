
import type {
  ExtractedPdfPage,
  PositionedTextItem,
} from "./extractText";

// =====================================================
// TYPES
// =====================================================

export interface ParsedPurchaseItem {
  srNo: number;
  description: string;
  mrp: number | null;
  hsnCode: string;
  caseQuantity: number | null;
  pcsQuantity: number | null;
  rateInclusiveTax: number | null;
  rate: number | null;
  gstRate: number | null;
  discountPercent: number | null;
  additionalDiscountPercent: number | null;
  amount: number | null;
  raw: Record<string, string>;
}

export interface InvoiceReconciliation {
  productAmountTotal: number;
  taxableValue: number | null;
  cgst: number | null;
  sgst: number | null;
  totalGst: number | null;
  roundOff: number;
  invoiceTotal: number | null;
  calculatedInvoiceTotal: number | null;
  taxableDifference: number | null;
  invoiceDifference: number | null;
  taxableMatched: boolean | null;
  invoiceMatched: boolean | null;

  // true = product amounts include GST
  // false = product amounts are taxable value
  productAmountIncludesGst?: boolean;
}

export interface PurchaseTableParseResult {
  items: ParsedPurchaseItem[];
  totalRows: number;
  warnings: string[];
  reconciliation: InvoiceReconciliation;
}

interface RowAnchor {
  srNo: number;
  y: number;
}

// =====================================================
// CONSTANTS
// =====================================================

const PDF_COLUMNS = {
  serial: [20, 35],
  description: [35, 183.29],
  hsn: [183.29, 231.75],
  mrp: [231.75, 274.01],
  caseQuantity: [274.01, 311.51],
  pcsQuantity: [311.51, 344.29],
  freeQuantity: [344.29, 366.75],
  rate: [366.75, 400],
  grossAmount: [390, 438.78],
  discount: [438.78, 468.78],
  scheme: [468.78, 492.78],
  sgst: [492.78, 515.28],
  cgst: [515.28, 540],
  amount: [540, 585],
} as const;

const ROW_Y_TOLERANCE = 2.5;
const MATCH_TOLERANCE = 0.02;

// =====================================================
// COMMON HELPERS
// =====================================================

function toNumber(value: string): number | null {
  const cleaned = value
    .replace(/,/g, "")
    .replace(/%/g, "")
    .replace(/[₹\s]/g, "")
    .trim();

  if (!cleaned) return null;

  const parsed = Number(cleaned);

  return Number.isFinite(parsed) ? parsed : null;
}

function moneyRound(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function cleanDescription(value: string): string {
  return value
    .replace(/\bMRP\s*[:.]?\s*[\d,]+(?:\.\d{1,2})?\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s+([),])/g, "$1")
    .replace(/([(])\s+/g, "$1")
    .trim();
}

function getColumnText(
  items: PositionedTextItem[],
  minX: number,
  maxX: number
): string {
  return items
    .filter(
      (item) => item.x >= minX && item.x < maxX
    )
    .sort((a, b) => a.x - b.x)
    .map((item) => item.text.trim())
    .filter(Boolean)
    .join(" ")
    .trim();
}

function calculateProductTotal(
  items: ParsedPurchaseItem[]
): number {
  return moneyRound(
    items.reduce(
      (sum, item) => sum + (item.amount ?? 0),
      0
    )
  );
}

// =====================================================
// MARG ROW HELPERS
// =====================================================

function getAnchors(
  items: PositionedTextItem[]
): RowAnchor[] {
  const anchors = items
    .filter((item) => {
      const serialText = item.text.trim();

      return (
        item.x >= PDF_COLUMNS.serial[0] &&
        item.x <= PDF_COLUMNS.serial[1] &&
        /^\d{1,2}\.?$/.test(serialText)
      );
    })
    .map((item) => ({
      srNo: Number(item.text.trim().replace(".", "")),
      y: item.y,
    }))
    .filter((anchor) => anchor.srNo > 0);

  const uniqueAnchors = new Map<number, RowAnchor>();

  for (const anchor of anchors) {
    if (!uniqueAnchors.has(anchor.srNo)) {
      uniqueAnchors.set(anchor.srNo, anchor);
    }
  }

  return [...uniqueAnchors.values()].sort(
    (a, b) => a.y - b.y
  );
}

function getItemsForAnchor(
  items: PositionedTextItem[],
  anchors: RowAnchor[],
  anchorIndex: number
): PositionedTextItem[] {
  const anchor = anchors[anchorIndex];

  if (!anchor) return [];

  return items.filter((item) => {
    const distance = Math.abs(item.y - anchor.y);

    if (distance > ROW_Y_TOLERANCE) {
      return false;
    }

    let nearestDistance = Infinity;

    for (const current of anchors) {
      nearestDistance = Math.min(
        nearestDistance,
        Math.abs(item.y - current.y)
      );
    }

    return distance <= nearestDistance + 0.01;
  });
}

// =====================================================
// MARG SUMMARY
// =====================================================

function extractMargSummary(fullText: string) {
  const normalized = fullText
    .replace(/\r/g, "")
    .replace(/,/g, "");

  const summaryMatch = normalized.match(
    /\bTOTAL\s+(\d+\.\d{2})\s+(\d+\.\d{2})\s+(\d+\.\d{2})\s+(\d+\.\d{2})\s+(\d+\.\d{2})\s+(\d+\.\d{2})/i
  );

  let taxableValue: number | null = null;
  let cgst: number | null = null;
  let sgst: number | null = null;

  if (summaryMatch) {
    taxableValue = toNumber(summaryMatch[3]);
    sgst = toNumber(summaryMatch[4]);
    cgst = toNumber(summaryMatch[5]);
  }

  const grandTotalMatch = normalized.match(
    /\bG\s*TOTAL\b[\s\S]{0,120}?(\d+\.\d{2})/i
  );

  const fallbackTotalMatch = normalized.match(
    /\bINVOICE\s+TOTAL\s*[:\-]?\s*([\d.]+)/i
  );

  const invoiceTotal = grandTotalMatch
    ? toNumber(grandTotalMatch[1])
    : fallbackTotalMatch
      ? toNumber(fallbackTotalMatch[1])
      : null;

  const roundMatch = normalized.match(
    /ROUND\s*OFF(?:\s*\(\s*[+-]+\s*\))?\s*([+-]?\s*\d+\.\d{2})/i
  );

  const roundOff = roundMatch
    ? toNumber(roundMatch[1]) ?? 0
    : 0;

  return {
    taxableValue,
    cgst,
    sgst,
    invoiceTotal,
    roundOff,
  };
}

// =====================================================
// SHARED RECONCILIATION
// =====================================================

function buildReconciliation(
  items: ParsedPurchaseItem[],
  summary: {
    taxableValue: number | null;
    cgst: number | null;
    sgst: number | null;
    invoiceTotal: number | null;
    roundOff: number;
  },
  productAmountIncludesGst: boolean
): InvoiceReconciliation {
  const productAmountTotal = calculateProductTotal(items);

  const totalGst =
    summary.cgst !== null && summary.sgst !== null
      ? moneyRound(summary.cgst + summary.sgst)
      : null;

  const expectedProductAmount =
    summary.taxableValue !== null
      ? productAmountIncludesGst && totalGst !== null
        ? moneyRound(summary.taxableValue + totalGst)
        : summary.taxableValue
      : null;

  const taxableDifference =
    expectedProductAmount !== null
      ? moneyRound(productAmountTotal - expectedProductAmount)
      : null;

  const calculatedInvoiceTotal =
    summary.taxableValue !== null && totalGst !== null
      ? moneyRound(
          summary.taxableValue +
            totalGst +
            summary.roundOff
        )
      : null;

  const invoiceDifference =
    calculatedInvoiceTotal !== null &&
    summary.invoiceTotal !== null
      ? moneyRound(
          calculatedInvoiceTotal - summary.invoiceTotal
        )
      : null;

  return {
    productAmountTotal,
    taxableValue: summary.taxableValue,
    cgst: summary.cgst,
    sgst: summary.sgst,
    totalGst,
    roundOff: summary.roundOff,
    invoiceTotal: summary.invoiceTotal,
    calculatedInvoiceTotal,
    taxableDifference,
    invoiceDifference,
    taxableMatched:
      taxableDifference !== null
        ? Math.abs(taxableDifference) <= MATCH_TOLERANCE
        : null,
    invoiceMatched:
      invoiceDifference !== null
        ? Math.abs(invoiceDifference) <= MATCH_TOLERANCE
        : null,
    productAmountIncludesGst,
  };
}

function addReconciliationWarnings(
  warnings: string[],
  reconciliation: InvoiceReconciliation
): void {
  if (reconciliation.taxableMatched === false) {
    warnings.push(
      `Product amount does not match expected taxable amount. Difference: ₹${reconciliation.taxableDifference?.toFixed(2)}`
    );
  }

  if (reconciliation.invoiceMatched === false) {
    warnings.push(
      `Invoice total mismatch. Difference: ₹${reconciliation.invoiceDifference?.toFixed(2)}`
    );
  }

  if (reconciliation.taxableMatched === null) {
    warnings.push(
      "Taxable value or GST summary was not found in the PDF."
    );
  }

  if (reconciliation.invoiceMatched === null) {
    warnings.push(
      "Invoice total could not be verified from the PDF summary."
    );
  }
}

// =====================================================
// PARVATI SUMMARY EXTRACTION
// =====================================================

function extractParvatiSummary(fullText: string) {
  const normalized = fullText.replace(/\r/g, "");

  const cgstMatch = normalized.match(
    /CGST\s*@\s*[\d.]+\s*%\s*([\d,]+\.\d{2})/i
  );

  const sgstMatch = normalized.match(
    /SGST\s*@\s*[\d.]+\s*%\s*([\d,]+\.\d{2})/i
  );

  const taxableMatch = normalized.match(
    /([\d,]+\.\d{2})\s+Add\s*:\s*CGST/i
  );

  /*
   * IMPORTANT:
   * Extract Grand Total only from the line containing
   * "Grand Total".
   *
   * Do not scan 100-200 characters after Grand Total.
   * That can accidentally capture GST summary amount
   * such as 969.60.
   */

  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const grandTotalLine = lines.find((line) =>
    /Grand\s+Total/i.test(line)
  );

  let invoiceTotal: number | null = null;

  if (grandTotalLine) {
    const amountMatches = [
      ...grandTotalLine.matchAll(
        /(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}/g
      ),
    ];

    if (amountMatches.length > 0) {
      const lastAmount =
        amountMatches[amountMatches.length - 1][0];

      invoiceTotal = toNumber(lastAmount);
    }
  }

  const roundMatch = normalized.match(
    /Rounded\s+Off\s*\(\s*(-|\+)?\s*\)\s*([\d,]+\.\d{2})/i
  );

  const roundAmount = roundMatch
    ? toNumber(roundMatch[2]) ?? 0
    : 0;

  const roundOff =
    roundMatch?.[1] === "-"
      ? -roundAmount
      : roundAmount;

  return {
    taxableValue: taxableMatch
      ? toNumber(taxableMatch[1])
      : null,

    cgst: cgstMatch
      ? toNumber(cgstMatch[1])
      : null,

    sgst: sgstMatch
      ? toNumber(sgstMatch[1])
      : null,

    invoiceTotal,
    roundOff,
  };
}

// =====================================================
// PARVATI PRODUCT PARSER
// =====================================================

function parseParvatiPurchaseTable(
  pages: ExtractedPdfPage[],
  fullText: string
): PurchaseTableParseResult {
  const warnings: string[] = [];

  const uniqueItems = new Map<number, ParsedPurchaseItem>();

  /*
   * Expected format:
   *
   * 1. OSCAR FOREVER DEO GREY 150ML 249/- 33072
   * 24.00 Pcs. 0.33 CASE 249.00 91.05 2 % 2,141.50
   */

  const productRegex =
    /^\s*(\d{1,2})[.)]\s*(.*?)\s+(\d+(?:\.\d{1,2})?)\s*\/-\s+(\d{4,8})\s+(\d+(?:\.\d+)?)\s*Pcs?\.?\s+(\d+(?:\.\d+)?)\s*CASE\s+([\d,]+(?:\.\d{2})?)\s+([\d,]+(?:\.\d{2})?)\s+(\d+(?:\.\d+)?)\s*%\s+([\d,]+(?:\.\d{2})?)\s*$/i;

  for (const page of pages) {
    for (const line of page.text.split(/\r?\n/)) {
      const match = line.match(productRegex);

      if (!match) continue;

      const [
        ,
        sr,
        descriptionRaw,
        mrpRaw,
        hsn,
        pcsRaw,
        caseRaw,
        listPriceRaw,
        purchaseRateRaw,
        discountRaw,
        amountRaw,
      ] = match;

      const srNo = Number(sr);

      if (!Number.isInteger(srNo) || srNo <= 0) {
        continue;
      }

      const item: ParsedPurchaseItem = {
        srNo,
        description: cleanDescription(descriptionRaw),
        mrp: toNumber(mrpRaw),
        hsnCode: hsn,
        caseQuantity: toNumber(caseRaw),
        pcsQuantity: toNumber(pcsRaw),
        rateInclusiveTax: null,
        rate: toNumber(purchaseRateRaw),
        gstRate: 18,
        discountPercent: toNumber(discountRaw),
        additionalDiscountPercent: null,
        amount: toNumber(amountRaw),

        raw: {
          description: descriptionRaw,
          mrp: mrpRaw,
          hsnCode: hsn,
          pcsQuantity: pcsRaw,
          caseQuantity: caseRaw,
          listPrice: listPriceRaw,
          purchaseRate: purchaseRateRaw,
          discountPercent: discountRaw,
          amount: amountRaw,
          gstRate: "18",
        },
      };

      // Original Copy and Duplicate Copy:
      // same serial number is imported only once.
      if (!uniqueItems.has(srNo)) {
        uniqueItems.set(srNo, item);
      }
    }
  }

  const items = [...uniqueItems.values()].sort(
    (a, b) => a.srNo - b.srNo
  );

  if (items.length === 0) {
    warnings.push(
      "PARVATI format detected, but product rows could not be parsed."
    );
  }

  const summary = extractParvatiSummary(fullText);

  const reconciliation = buildReconciliation(
    items,
    summary,
    false
  );

  if (items.length !== 6) {
    warnings.push(
      `Expected 6 PARVATI product rows, but detected ${items.length}.`
    );
  }

  for (const item of items) {
    if (!item.description) {
      warnings.push(
        `Row ${item.srNo}: description missing.`
      );
    }

    if (!item.hsnCode) {
      warnings.push(
        `Row ${item.srNo}: HSN missing.`
      );
    }

    if (item.pcsQuantity === null || item.pcsQuantity <= 0) {
      warnings.push(
        `Row ${item.srNo}: PCS quantity missing or invalid.`
      );
    }

    if (item.amount === null || item.amount <= 0) {
      warnings.push(
        `Row ${item.srNo}: amount missing or invalid.`
      );
    }

    if (item.rate === null || item.rate <= 0) {
      warnings.push(
        `Row ${item.srNo}: purchase rate missing or invalid.`
      );
    }
  }

  addReconciliationWarnings(
    warnings,
    reconciliation
  );

  return {
    items,
    totalRows: items.length,
    warnings,
    reconciliation,
  };
}

// =====================================================
// MARG PARSER
// =====================================================

function parseMargPurchaseTable(
  pages: ExtractedPdfPage[],
  fullText: string
): PurchaseTableParseResult {
  const warnings: string[] = [];
  const parsedItems: ParsedPurchaseItem[] = [];

  const textPages = pages.filter(
    (page) => page.items.length > 0
  );

  if (textPages.length === 0) {
    return {
      items: [],
      totalRows: 0,
      warnings: [
        "No positioned text available. Neither PDF text extraction nor OCR produced usable table positions.",
      ],
      reconciliation: buildReconciliation(
        [],
        {
          taxableValue: null,
          cgst: null,
          sgst: null,
          invoiceTotal: null,
          roundOff: 0,
        },
        true
      ),
    };
  }

  for (const page of textPages) {
    const anchors = getAnchors(page.items);

    if (anchors.length === 0) {
      warnings.push(
        `Page ${page.pageNumber}: product row anchors were not detected.`
      );
      continue;
    }

    for (let index = 0; index < anchors.length; index++) {
      const anchor = anchors[index];

      const rowItems = getItemsForAnchor(
        page.items,
        anchors,
        index
      );

      const descriptionRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.description
      );

      const hsnRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.hsn
      );

      const mrpRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.mrp
      );

      const caseRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.caseQuantity
      );

      const pcsRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.pcsQuantity
      );

      const freeRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.freeQuantity
      );

      const rateRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.rate
      );

      const grossAmountRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.grossAmount
      );

      const discountRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.discount
      );

      const schemeRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.scheme
      );

      const sgstRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.sgst
      );

      const cgstRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.cgst
      );

      const amountRaw = getColumnText(
        rowItems,
        ...PDF_COLUMNS.amount
      );

      const sgstRate = toNumber(sgstRaw);
      const cgstRate = toNumber(cgstRaw);

      const gstRate =
        sgstRate !== null && cgstRate !== null
          ? moneyRound(sgstRate + cgstRate)
          : null;

      const description = cleanDescription(descriptionRaw);

      const item: ParsedPurchaseItem = {
        srNo: anchor.srNo,
        description,
        mrp: toNumber(mrpRaw),
        hsnCode: hsnRaw.replace(/\s+/g, ""),
        caseQuantity: toNumber(caseRaw),
        pcsQuantity: toNumber(pcsRaw),
        rateInclusiveTax: toNumber(grossAmountRaw),
        rate: toNumber(rateRaw),
        gstRate,
        discountPercent: toNumber(discountRaw),
        additionalDiscountPercent: toNumber(schemeRaw),
        amount: toNumber(amountRaw),

        raw: {
          description: descriptionRaw,
          mrp: mrpRaw,
          hsnCode: hsnRaw,
          caseQuantity: caseRaw,
          pcsQuantity: pcsRaw,
          freeQuantity: freeRaw,
          rateInclusiveTax: grossAmountRaw,
          rate: rateRaw,
          gstRate: gstRate?.toString() ?? "",
          sgstRate: sgstRaw,
          cgstRate: cgstRaw,
          discountPercent: discountRaw,
          additionalDiscountPercent: schemeRaw,
          amount: amountRaw,
        },
      };

      if (!description) {
        warnings.push(
          `Page ${page.pageNumber}, row ${anchor.srNo}: description not detected.`
        );
      }

      if (!item.hsnCode) {
        warnings.push(
          `Page ${page.pageNumber}, row ${anchor.srNo}: HSN not detected.`
        );
      }

      if (item.pcsQuantity === null) {
        warnings.push(
          `Page ${page.pageNumber}, row ${anchor.srNo}: PCS quantity not detected.`
        );
      }

      if (item.amount === null) {
        warnings.push(
          `Page ${page.pageNumber}, row ${anchor.srNo}: amount not detected.`
        );
      }

      parsedItems.push(item);
    }
  }

  // Deduplicate repeated invoice copies.
  const uniqueItems = new Map<number, ParsedPurchaseItem>();

  for (const item of parsedItems) {
    if (!uniqueItems.has(item.srNo)) {
      uniqueItems.set(item.srNo, item);
    }
  }

  const items = [...uniqueItems.values()].sort(
    (a, b) => a.srNo - b.srNo
  );

  const reconciliation = buildReconciliation(
    items,
    extractMargSummary(fullText),
    true
  );

  addReconciliationWarnings(
    warnings,
    reconciliation
  );

  return {
    items,
    totalRows: items.length,
    warnings,
    reconciliation,
  };
}

// =====================================================
// MAIN SUPPLIER DETECTION
// =====================================================

export function parsePurchaseTable(
  pages: ExtractedPdfPage[]
): PurchaseTableParseResult {
  const fullText = pages
    .map((page) => page.text)
    .join("\n\n");

  if (/PARVATI\s+ENTERPRISES/i.test(fullText)) {
    return parseParvatiPurchaseTable(
      pages,
      fullText
    );
  }

  return parseMargPurchaseTable(
    pages,
    fullText
  );
}

// =====================================================
// RECALCULATE AFTER USER EDITS
// =====================================================

export function recalculatePurchaseReconciliation(
  items: ParsedPurchaseItem[],
  reference: InvoiceReconciliation
): InvoiceReconciliation {
  const productAmountTotal = calculateProductTotal(items);

  const totalGst =
    reference.cgst !== null && reference.sgst !== null
      ? moneyRound(reference.cgst + reference.sgst)
      : null;

  const includesGst =
    reference.productAmountIncludesGst ?? true;

  const expectedProductAmount =
    reference.taxableValue !== null
      ? includesGst && totalGst !== null
        ? moneyRound(reference.taxableValue + totalGst)
        : reference.taxableValue
      : null;

  const taxableDifference =
    expectedProductAmount !== null
      ? moneyRound(productAmountTotal - expectedProductAmount)
      : null;

  const calculatedInvoiceTotal =
    reference.taxableValue !== null && totalGst !== null
      ? moneyRound(
          reference.taxableValue +
            totalGst +
            reference.roundOff
        )
      : null;

  const invoiceDifference =
    calculatedInvoiceTotal !== null &&
    reference.invoiceTotal !== null
      ? moneyRound(
          calculatedInvoiceTotal - reference.invoiceTotal
        )
      : null;

  return {
    ...reference,
    productAmountTotal,
    totalGst,
    calculatedInvoiceTotal,
    taxableDifference,
    invoiceDifference,

    taxableMatched:
      taxableDifference !== null
        ? Math.abs(taxableDifference) <= MATCH_TOLERANCE
        : null,

    invoiceMatched:
      invoiceDifference !== null
        ? Math.abs(invoiceDifference) <= MATCH_TOLERANCE
        : null,
  };
}
