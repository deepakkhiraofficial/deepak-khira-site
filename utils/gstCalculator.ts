
import Decimal from "decimal.js";

/**
 * KhiraMart GST Calculation Engine
 * Supports:
 * - GST Inclusive / Exclusive
 * - CGST + SGST
 * - IGST
 * - Item-wise discount
 * - Multiple GST rates
 * - Invoice totals and round-off
 */

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

// ------------------------------------
// TYPES
// ------------------------------------

export type GSTSupplyType = "INTRA_STATE" | "INTER_STATE";

export type RoundOffMode = "NONE" | "NEAREST_RUPEE";

export interface GSTItemInput {
  productId?: string;

  productName: string;
  sku?: string;
  hsnCode: string;
  unit?: string;

  quantity: number;
  rate: number;

  discount?: number;

  gstRate: number;

  priceIncludesGST?: boolean;
}

export interface GSTInvoiceInput {
  supplierStateCode: string;
  placeOfSupplyCode: string;

  items: GSTItemInput[];

  roundOffMode?: RoundOffMode;
}

export interface GSTItemResult {
  productId?: string;
  productName: string;
  sku: string;
  hsnCode: string;
  unit: string;

  quantity: number;
  rate: number;

  priceIncludesGST: boolean;

  grossAmount: number;
  discount: number;
  taxableValue: number;

  gstRate: number;

  cgstRate: number;
  sgstRate: number;
  igstRate: number;

  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;

  totalTax: number;
  totalAmount: number;
}

export interface GSTInvoiceResult {
  supplyType: GSTSupplyType;

  subtotal: number;
  totalDiscount: number;
  taxableValue: number;

  totalCgst: number;
  totalSgst: number;
  totalIgst: number;

  totalTax: number;

  roundOff: number;
  grandTotal: number;

  items: GSTItemResult[];
}

// ------------------------------------
// HELPERS
// ------------------------------------

const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);

function decimal(value: number, field: string): Decimal {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    throw new Error(`${field} must be a valid number`);
  }

  return new Decimal(value);
}

function money(value: Decimal): number {
  return value.toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  ).toNumber();
}

function validateStateCode(
  code: string,
  field: string
): void {
  if (!/^[0-9]{2}$/.test(code)) {
    throw new Error(`${field} must be a valid 2-digit state code`);
  }
}

// ------------------------------------
// SUPPLY TYPE
// ------------------------------------

export function getSupplyType(
  supplierStateCode: string,
  placeOfSupplyCode: string
): GSTSupplyType {
  validateStateCode(
    supplierStateCode,
    "Supplier state code"
  );

  validateStateCode(
    placeOfSupplyCode,
    "Place of supply code"
  );

  return supplierStateCode === placeOfSupplyCode
    ? "INTRA_STATE"
    : "INTER_STATE";
}

// ------------------------------------
// SINGLE ITEM GST CALCULATION
// ------------------------------------

export function calculateGSTItem(
  input: GSTItemInput,
  supplyType: GSTSupplyType
): GSTItemResult {

  const quantity = decimal(input.quantity, "Quantity");
  const rate = decimal(input.rate, "Rate");

  const discount = decimal(
    input.discount ?? 0,
    "Discount"
  );

  const gstRate = decimal(
    input.gstRate,
    "GST rate"
  );

  // Input validation

  if (quantity.lte(0)) {
    throw new Error("Quantity must be greater than zero");
  }

  if (rate.lt(0)) {
    throw new Error("Rate cannot be negative");
  }

  if (discount.lt(0)) {
    throw new Error("Discount cannot be negative");
  }

  if (gstRate.lt(0) || gstRate.gt(100)) {
    throw new Error("Invalid GST rate");
  }

  if (!input.productName?.trim()) {
    throw new Error("Product name is required");
  }

  if (!input.hsnCode?.trim()) {
    throw new Error("HSN/SAC code is required");
  }

  // Gross amount

  const grossAmount = quantity.mul(rate);

  if (discount.gt(grossAmount)) {
    throw new Error(
      "Discount cannot exceed gross amount"
    );
  }

  // Amount after discount

  const discountedAmount = grossAmount.minus(discount);

  const priceIncludesGST =
    input.priceIncludesGST ?? false;

  let taxableValue: Decimal;
  let totalTax: Decimal;

  // GST Exclusive

  if (!priceIncludesGST) {

    taxableValue = discountedAmount;

    totalTax = taxableValue
      .mul(gstRate)
      .div(HUNDRED);

  }

  // GST Inclusive

  else {

    taxableValue = discountedAmount
      .mul(HUNDRED)
      .div(HUNDRED.plus(gstRate));

    totalTax = discountedAmount.minus(taxableValue);

  }

  // Round tax at item level

  taxableValue = taxableValue.toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  );

  totalTax = totalTax.toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  );

  // CGST / SGST / IGST

  let cgst = ZERO;
  let sgst = ZERO;
  let igst = ZERO;

  let cgstRate = ZERO;
  let sgstRate = ZERO;
  let igstRate = ZERO;

  if (supplyType === "INTRA_STATE") {

    cgst = totalTax.div(2).toDecimalPlaces(
      2,
      Decimal.ROUND_HALF_UP
    );

    // Remaining paisa goes to SGST
    sgst = totalTax.minus(cgst);

    cgstRate = gstRate.div(2);
    sgstRate = gstRate.div(2);

  } else {

    igst = totalTax;
    igstRate = gstRate;

  }

  // Total item amount

  const finalTax = cgst.plus(sgst).plus(igst);

  const totalAmount = taxableValue.plus(finalTax);

  return {
    productId: input.productId,
    productName: input.productName.trim(),
    sku: input.sku ?? "",
    hsnCode: input.hsnCode.trim(),
    unit: input.unit ?? "PCS",

    quantity: quantity.toNumber(),
    rate: money(rate),

    priceIncludesGST,

    grossAmount: money(grossAmount),
    discount: money(discount),
    taxableValue: money(taxableValue),

    gstRate: money(gstRate),

    cgstRate: money(cgstRate),
    sgstRate: money(sgstRate),
    igstRate: money(igstRate),

    cgstAmount: money(cgst),
    sgstAmount: money(sgst),
    igstAmount: money(igst),

    totalTax: money(finalTax),
    totalAmount: money(totalAmount),
  };
}

// ------------------------------------
// COMPLETE INVOICE GST CALCULATION
// ------------------------------------

export function calculateGSTInvoice(
  input: GSTInvoiceInput
): GSTInvoiceResult {

  if (!input.items || input.items.length === 0) {
    throw new Error(
      "Invoice must contain at least one product"
    );
  }

  const supplyType = getSupplyType(
    input.supplierStateCode,
    input.placeOfSupplyCode
  );

  // Calculate every item separately

  const items = input.items.map((item) =>
    calculateGSTItem(item, supplyType)
  );

  // Aggregate item totals

  const totals = items.reduce(
    (acc, item) => {

      acc.subtotal = acc.subtotal.plus(
        item.grossAmount
      );

      acc.discount = acc.discount.plus(
        item.discount
      );

      acc.taxable = acc.taxable.plus(
        item.taxableValue
      );

      acc.cgst = acc.cgst.plus(
        item.cgstAmount
      );

      acc.sgst = acc.sgst.plus(
        item.sgstAmount
      );

      acc.igst = acc.igst.plus(
        item.igstAmount
      );

      acc.tax = acc.tax.plus(
        item.totalTax
      );

      acc.grandTotal = acc.grandTotal.plus(
        item.totalAmount
      );

      return acc;
    },
    {
      subtotal: ZERO,
      discount: ZERO,
      taxable: ZERO,
      cgst: ZERO,
      sgst: ZERO,
      igst: ZERO,
      tax: ZERO,
      grandTotal: ZERO,
    }
  );

  // Optional nearest rupee round-off

  let roundOff = ZERO;

  if (input.roundOffMode === "NEAREST_RUPEE") {

    const rounded = totals.grandTotal.toDecimalPlaces(
      0,
      Decimal.ROUND_HALF_UP
    );

    roundOff = rounded.minus(totals.grandTotal);

  }

  const grandTotal = totals.grandTotal.plus(roundOff);

  return {
    supplyType,

    subtotal: money(totals.subtotal),
    totalDiscount: money(totals.discount),
    taxableValue: money(totals.taxable),

    totalCgst: money(totals.cgst),
    totalSgst: money(totals.sgst),
    totalIgst: money(totals.igst),

    totalTax: money(totals.tax),

    roundOff: money(roundOff),
    grandTotal: money(grandTotal),

    items,
  };
}

// ------------------------------------
// SIMPLE GST BREAKDOWN
// ------------------------------------

export function getGSTBreakdown(
  invoice: GSTInvoiceResult
) {
  return {
    taxableValue: invoice.taxableValue,

    cgst: invoice.totalCgst,
    sgst: invoice.totalSgst,
    igst: invoice.totalIgst,

    totalGST: invoice.totalTax,

    roundOff: invoice.roundOff,

    grandTotal: invoice.grandTotal,
  };
}
