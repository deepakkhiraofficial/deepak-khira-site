
/**
 * KhiraMart GST Calculator
 * Server-side GST calculation for Indian invoices.
 *
 * Supports:
 * - GST Inclusive / Exclusive pricing
 * - Item-wise fixed discount
 * - CGST + SGST for intra-state supply
 * - IGST for inter-state supply
 * - Invoice-level round off
 */

export type GSTTaxType = "INCLUSIVE" | "EXCLUSIVE";

export type GSTRoundOffMode =
  | "NONE"
  | "NEAREST"
  | "NEAREST_RUPEE"
  | "UP"
  | "DOWN";

  export type RoundOffMode = GSTRoundOffMode;
  
export interface GSTItemInput {
  productId: string;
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

export interface GSTCalculatedItem {
  productId: string;
  productName: string;
  sku: string;
  hsnCode: string;
  unit: string;
  quantity: number;
  rate: number;
  discount: number;
  taxableValue: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  lineTotal: number;
  taxType: GSTTaxType;
}

export interface GSTInvoiceInput {
  supplierStateCode: string;
  placeOfSupplyCode: string;
  items: GSTItemInput[];
  roundOffMode?: GSTRoundOffMode | string;
}

export interface GSTInvoiceResult {
  supplyType: "INTRA_STATE" | "INTER_STATE";
  items: GSTCalculatedItem[];
  subtotal: number;
  totalDiscount: number;
  taxableValue: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalTax: number;
  roundOff: number;
  grandTotal: number;
}

const GST_RATES = [0, 0.1, 0.25, 3, 5, 12, 18, 28];

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error("Invalid monetary calculation.");
  }

  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function validateAmount(
  value: number,
  field: string,
  allowZero = true
): void {
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    (!allowZero && value === 0)
  ) {
    throw new Error(`Invalid ${field}.`);
  }
}

function calculateRoundOff(
  amount: number,
  mode: string
): number {
  let roundedAmount: number;

  switch (mode) {
    case "NONE":
      return 0;

    case "NEAREST":
    case "NEAREST_RUPEE":
      roundedAmount = Math.round(amount);
      break;

    case "UP":
      roundedAmount = Math.ceil(amount);
      break;

    case "DOWN":
      roundedAmount = Math.floor(amount);
      break;

    default:
      throw new Error(`Unsupported GST round-off mode: ${mode}`);
  }

  return roundMoney(roundedAmount - amount);
}

export function calculateGSTInvoice(
  input: GSTInvoiceInput
): GSTInvoiceResult {
  const {
    supplierStateCode,
    placeOfSupplyCode,
    items,
    roundOffMode = "NONE",
  } = input;

  if (!/^\d{2}$/.test(supplierStateCode)) {
    throw new Error("Invalid supplier state code.");
  }

  if (!/^\d{2}$/.test(placeOfSupplyCode)) {
    throw new Error("Invalid place of supply code.");
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("At least one invoice item is required.");
  }

  if (items.length > 100) {
    throw new Error("Maximum 100 invoice items are allowed.");
  }

  const intraState = supplierStateCode === placeOfSupplyCode;

  const supplyType = intraState
    ? "INTRA_STATE"
    : "INTER_STATE";

  let subtotal = 0;
  let totalDiscount = 0;
  let taxableValue = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  const calculatedItems: GSTCalculatedItem[] = items.map(
    (item) => {
      const {
        productId,
        productName,
        sku = "",
        hsnCode,
        unit = "PCS",
        quantity,
        rate,
        discount = 0,
        gstRate,
        priceIncludesGST = false,
      } = item;

      if (!productId || !productName?.trim()) {
        throw new Error("Product ID and name are required.");
      }

      if (!hsnCode?.trim()) {
        throw new Error(`HSN code missing for ${productName}.`);
      }

      validateAmount(quantity, "quantity", false);
      validateAmount(rate, "rate");
      validateAmount(discount, "discount");

      if (!GST_RATES.includes(gstRate)) {
        throw new Error(`Invalid GST rate for ${productName}.`);
      }

      const grossAmount = roundMoney(quantity * rate);

      if (discount > grossAmount) {
        throw new Error(
          `Discount cannot exceed item amount for ${productName}.`
        );
      }

      const amountAfterDiscount = roundMoney(
        grossAmount - discount
      );

      const taxType: GSTTaxType = priceIncludesGST
        ? "INCLUSIVE"
        : "EXCLUSIVE";

      const itemTaxableValue =
        taxType === "INCLUSIVE"
          ? roundMoney(
              amountAfterDiscount / (1 + gstRate / 100)
            )
          : amountAfterDiscount;

      const itemTax = roundMoney(
        itemTaxableValue * gstRate / 100
      );

      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;

      if (intraState) {
        cgstAmount = roundMoney(itemTax / 2);
        sgstAmount = roundMoney(itemTax - cgstAmount);
      } else {
        igstAmount = itemTax;
      }

      const lineTotal = roundMoney(
        itemTaxableValue +
          cgstAmount +
          sgstAmount +
          igstAmount
      );

      subtotal += grossAmount;
      totalDiscount += discount;
      taxableValue += itemTaxableValue;
      totalCgst += cgstAmount;
      totalSgst += sgstAmount;
      totalIgst += igstAmount;

      return {
        productId,
        productName,
        sku,
        hsnCode,
        unit,
        quantity,
        rate,
        discount,
        taxableValue: itemTaxableValue,
        gstRate,
        cgstAmount,
        sgstAmount,
        igstAmount,
        totalTax: itemTax,
        lineTotal,
        taxType,
      };
    }
  );

  subtotal = roundMoney(subtotal);
  totalDiscount = roundMoney(totalDiscount);
  taxableValue = roundMoney(taxableValue);

  totalCgst = roundMoney(totalCgst);
  totalSgst = roundMoney(totalSgst);
  totalIgst = roundMoney(totalIgst);

  const totalTax = roundMoney(
    totalCgst + totalSgst + totalIgst
  );

  const amountBeforeRoundOff = roundMoney(
    taxableValue + totalTax
  );

  const roundOff = calculateRoundOff(
    amountBeforeRoundOff,
    roundOffMode
  );

  const grandTotal = roundMoney(
    amountBeforeRoundOff + roundOff
  );

  return {
    supplyType,
    items: calculatedItems,
    subtotal,
    totalDiscount,
    taxableValue,
    totalCgst,
    totalSgst,
    totalIgst,
    totalTax,
    roundOff,
    grandTotal,
  };
}
