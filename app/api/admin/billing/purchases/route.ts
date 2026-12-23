
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingPurchaseCounter from "@/models/BillingPurchaseCounter";
import BillingSupplier from "@/models/BillingSupplier";
import BillingProduct from "@/models/BillingProduct";
import BusinessProfile from "@/models/BusinessProfile";

import {
  coordinateProductIdentity,
} from "@/lib/billing/productIdentity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GST_RATES = [0, 0.1, 0.25, 3, 5, 12, 18, 28];

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json(
    { success, message, data },
    { status }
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

function validDate(value: unknown, fallback = new Date()) {
  if (!value) return fallback;

  const date = new Date(String(value));

  return Number.isNaN(date.getTime()) ? null : date;
}

function getFinancialYear(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();

  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;

  return `${startYear}-${endYear}`;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// GET: List and search purchase bills
export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;

    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(params.get("limit")) || 10)
    );

    const search = (params.get("search") || "").trim();
    const businessProfileId = params.get("businessProfileId") || "";
    const supplierId = params.get("supplierId") || "";
    const status = params.get("status") || "";
    const paymentStatus = params.get("paymentStatus") || "";

    const filter: Record<string, any> = {
      ownerId: admin.id,
    };

    if (businessProfileId) {
      if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
        return respond(false, "Invalid business profile ID.", null, 400);
      }

      filter.businessProfileId = businessProfileId;
    }

    if (supplierId) {
      if (!mongoose.Types.ObjectId.isValid(supplierId)) {
        return respond(false, "Invalid supplier ID.", null, 400);
      }

      filter.supplierId = supplierId;
    }

    if (status) {
      if (!["DRAFT", "RECEIVED", "CANCELLED"].includes(status)) {
        return respond(false, "Invalid purchase status.", null, 400);
      }

      filter.purchaseStatus = status;
    }

    if (paymentStatus) {
      if (!["UNPAID", "PARTIAL", "PAID"].includes(paymentStatus)) {
        return respond(false, "Invalid payment status.", null, 400);
      }

      filter.paymentStatus = paymentStatus;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { purchaseNumber: { $regex: escaped, $options: "i" } },
        { supplierInvoiceNumber: { $regex: escaped, $options: "i" } },
        { "supplier.supplierName": { $regex: escaped, $options: "i" } },
      ];
    }

    const [purchases, total] = await Promise.all([
      BillingPurchase.find(filter)
        .sort({ purchaseDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingPurchase.countDocuments(filter),
    ]);

    return respond(
      true,
      "Purchase bills fetched successfully.",
      {
        purchases,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      }
    );
  } catch (error) {
    console.error("[PURCHASE GET]", error);

    return respond(
      false,
      "Unable to fetch purchase bills.",
      null,
      500
    );
  }
}

// POST: Create Draft Purchase Bill
export async function POST(request: NextRequest) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    let body: any;

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    const {
      businessProfileId,
      supplierId,
      supplierInvoiceNumber,
      purchaseDate,
      dueDate,
      items,
      otherCharges = 0,
      roundOff = 0,
      notes = "",
    } = body;

    if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return respond(false, "Select a valid business profile.", null, 400);
    }

    if (!mongoose.Types.ObjectId.isValid(supplierId)) {
      return respond(false, "Select a valid supplier.", null, 400);
    }

    if (
      typeof supplierInvoiceNumber !== "string" ||
      !supplierInvoiceNumber.trim()
    ) {
      return respond(false, "Supplier invoice number is required.", null, 400);
    }

    if (!Array.isArray(items) || items.length === 0) {
      return respond(false, "At least one purchase item is required.", null, 400);
    }

    if (items.length > 100) {
      return respond(false, "Maximum 100 items are allowed.", null, 400);
    }

    const parsedPurchaseDate = validDate(purchaseDate);

    if (!parsedPurchaseDate) {
      return respond(false, "Invalid purchase date.", null, 400);
    }

    const parsedDueDate = dueDate ? validDate(dueDate) : null;

    if (dueDate && !parsedDueDate) {
      return respond(false, "Invalid due date.", null, 400);
    }

    const charges = Number(otherCharges);
    const parsedRoundOff = Number(roundOff);

    if (!Number.isFinite(charges) || charges < 0) {
      return respond(false, "Invalid other charges.", null, 400);
    }

    // Supplier invoice round-off is a small adjustment; prevent arbitrary totals.
    if (!Number.isFinite(parsedRoundOff) || Math.abs(parsedRoundOff) > 1) {
      return respond(false, "Round-off must be between -1 and +1.", null, 400);
    }

    await connectDB();

    // Verify business ownership
    const business = await BusinessProfile.findOne({
      _id: businessProfileId,
      ownerId: admin.id,
      isActive: true,
    }).lean();

    if (!business) {
      return respond(false, "Active business profile not found.", null, 404);
    }

    // Verify supplier ownership and business
    const supplier = await BillingSupplier.findOne({
      _id: supplierId,
      ownerId: admin.id,
      businessProfileId,
      isActive: true,
    }).lean();

    if (!supplier) {
      return respond(false, "Active supplier not found.", null, 404);
    }

    const buyerStateCode = String(business.stateCode || "");
    const supplierStateCode = String(supplier.stateCode || "");

    if (
      !/^\d{2}$/.test(buyerStateCode) ||
      !/^\d{2}$/.test(supplierStateCode)
    ) {
      return respond(
        false,
        "Valid business and supplier state codes are required for GST calculation.",
        null,
        400
      );
    }

    // Verify products belong to the same business
    const productIds = items.map((item: any) => item.productId);

    if (!productIds.every((id: unknown) =>
      typeof id === "string" && mongoose.Types.ObjectId.isValid(id)
    )) {
      return respond(false, "Every item must have a valid product ID.", null, 400);
    }

    const uniqueProductIds = [...new Set(productIds)];

    const products = await BillingProduct.find({
      _id: { $in: uniqueProductIds },
      ownerId: admin.id,
      businessProfileId,
      isActive: true,
      productType: "GOODS",
    }).lean();

    if (products.length !== uniqueProductIds.length) {
      return respond(
        false,
        "One or more products are unavailable or are not goods.",
        null,
        400
      );
    }

    const productMap = new Map(
      products.map((product: any) => [String(product._id), product])
    );

    const intraState = supplierStateCode === buyerStateCode;

    let subtotal = 0;
    let totalDiscount = 0;
    let taxableValue = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    const purchaseItems = items.map((item: any) => {
      const product: any = productMap.get(String(item.productId));

      const quantity = Number(item.quantity);
      const rate = Number(item.rate ?? product.purchasePrice);
      const discount = Number(item.discount ?? 0);

      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        !Number.isFinite(discount) ||
        discount < 0
      ) {
        throw new Error(`Invalid quantity, rate or discount for ${product.name}.`);
      }

      const gstRate = Number(product.gstRate);

      if (!GST_RATES.includes(gstRate)) {
        throw new Error(`Invalid GST rate for ${product.name}.`);
      }

      const requestedTaxType = item.taxType;
      const taxType =
        requestedTaxType === "INCLUSIVE" || requestedTaxType === "EXCLUSIVE"
          ? requestedTaxType
          : product.taxType || "EXCLUSIVE";

      // Supplier PDF imports may provide the final GST-inclusive row amount.
      // When present, use it as the line total while retaining the PDF's
      // per-unit purchase rate in the saved item.
      const hasInclusiveLineAmount =
        item.lineAmountInclusive !== null &&
        item.lineAmountInclusive !== undefined &&
        Number.isFinite(Number(item.lineAmountInclusive));

      const hasTaxableLineAmount =
        item.lineAmountTaxable !== null &&
        item.lineAmountTaxable !== undefined &&
        Number.isFinite(Number(item.lineAmountTaxable));

      const lineAmountInclusive = hasInclusiveLineAmount
        ? roundMoney(Number(item.lineAmountInclusive))
        : null;

      const lineAmountTaxable = hasTaxableLineAmount
        ? roundMoney(Number(item.lineAmountTaxable))
        : null;

      if (
        (lineAmountInclusive !== null && lineAmountInclusive < 0) ||
        (lineAmountTaxable !== null && lineAmountTaxable < 0)
      ) {
        throw new Error(`Invalid PDF line amount for ${product.name}.`);
      }

      if (lineAmountInclusive !== null && lineAmountTaxable !== null) {
        throw new Error(`Only one PDF line amount basis is allowed for ${product.name}.`);
      }

      const grossAmount =
        lineAmountInclusive ??
        lineAmountTaxable ??
        roundMoney(quantity * rate);

      if (discount > grossAmount) {
        throw new Error(`Discount cannot exceed item amount for ${product.name}.`);
      }

      const amountAfterDiscount = roundMoney(grossAmount - discount);
      const effectiveTaxType =
        lineAmountInclusive !== null
          ? "INCLUSIVE"
          : lineAmountTaxable !== null
            ? "EXCLUSIVE"
            : taxType;

      const itemTaxableValue =
        effectiveTaxType === "INCLUSIVE"
          ? roundMoney(amountAfterDiscount / (1 + gstRate / 100))
          : amountAfterDiscount;

      const itemTax =
        effectiveTaxType === "INCLUSIVE"
          ? roundMoney(amountAfterDiscount - itemTaxableValue)
          : roundMoney(itemTaxableValue * gstRate / 100);

      const cgstAmount = intraState ? roundMoney(itemTax / 2) : 0;
      const sgstAmount = intraState ? roundMoney(itemTax - cgstAmount) : 0;
      const igstAmount = intraState ? 0 : itemTax;

      const lineTotal =
        effectiveTaxType === "INCLUSIVE"
          ? amountAfterDiscount
          : roundMoney(itemTaxableValue + itemTax);

      subtotal += effectiveTaxType === "INCLUSIVE" ? itemTaxableValue : grossAmount;
      totalDiscount += discount;
      taxableValue += itemTaxableValue;
      totalCgst += cgstAmount;
      totalSgst += sgstAmount;
      totalIgst += igstAmount;


      return {
        productId: product._id,
        productName: product.name,
        sku: product.sku || "",
        hsnSacCode: product.hsnSacCode,
        unit: product.unit || "PCS",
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
        taxType: effectiveTaxType,
      };
    });

    subtotal = roundMoney(subtotal);
    totalDiscount = roundMoney(totalDiscount);
    taxableValue = roundMoney(taxableValue);
    totalCgst = roundMoney(totalCgst);
    totalSgst = roundMoney(totalSgst);
    totalIgst = roundMoney(totalIgst);

    const totalTax = roundMoney(totalCgst + totalSgst + totalIgst);
    const grandTotal = roundMoney(taxableValue + totalTax + charges + parsedRoundOff);

    if (grandTotal < 0) {
      return respond(false, "Grand total cannot be negative.", null, 400);
    }

    const financialYear = getFinancialYear(parsedPurchaseDate);

    const supplierSnapshot = {
      supplierName: supplier.supplierName,
      companyName: supplier.companyName || "",
      gstin: supplier.gstin || "",
      phone: supplier.phone || "",
      email: supplier.email || "",
      billingAddress: supplier.billingAddress || "",
      city: supplier.city || "",
      state: supplier.state || "",
      stateCode: supplier.stateCode || "",
      pincode: supplier.pincode || "",
      supplierType: supplier.supplierType,
    };

    // Generate number and save draft in one transaction
    session = await mongoose.startSession();

    let createdPurchase: any = null;

    await session.withTransaction(async () => {
      if (!session) {
        throw new Error("PURCHASE_SESSION_NOT_INITIALIZED");
      }
    
      await coordinateProductIdentity({
        productIds: uniqueProductIds,
        ownerId: admin.id,
        businessProfileId,
        session,
      });

      // The first product read and purchase-item calculation happened before
      // the transaction. Re-read after coordination to reject stale snapshots.
      const currentProducts = await BillingProduct.find({
        _id: { $in: uniqueProductIds },
        ownerId: admin.id,
        businessProfileId,
        isActive: true,
        productType: "GOODS",
      })
        .session(session)
        .lean();

      if (currentProducts.length !== uniqueProductIds.length) {
        throw new Error("PURCHASE_PRODUCTS_CHANGED");
      }

      const originalProductMap = new Map(
        products.map((product: any) => [String(product._id), product])
      );

      const currentProductMap = new Map(
        currentProducts.map((product: any) => [String(product._id), product])
      );

      // These fields affect the saved purchase snapshot or its GST calculation.
      // If any changed since the initial read, do not save stale purchaseItems.
      const snapshotFields = [
        "name",
        "brand",
        "sku",
        "barcode",
        "productType",
        "size",
        "unit",
        "hsnSacCode",
        "purchasePrice",
        "gstRate",
        "taxType",
      ];

      for (const productId of uniqueProductIds) {
        const original: any = originalProductMap.get(String(productId));
        const current: any = currentProductMap.get(String(productId));

        if (!original || !current) {
          throw new Error("PURCHASE_PRODUCTS_CHANGED");
        }

        const changed = snapshotFields.some((field) => {
          return String(original[field] ?? "") !== String(current[field] ?? "");
        });

        if (changed) {
          throw new Error("PURCHASE_PRODUCTS_CHANGED");
        }
      }

      const counter = await BillingPurchaseCounter.findOneAndUpdate(
        {
          ownerId: admin.id,
          businessProfileId,
          financialYear,
        },
        {
          $inc: { sequence: 1 },
          $setOnInsert: {
            ownerId: admin.id,
            businessProfileId,
            financialYear,
          },
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true,
          session,
        }
      );

      const sequence = counter.sequence;
      const purchaseNumber =
        `PUR-${financialYear}-${String(sequence).padStart(4, "0")}`;

      const created = await BillingPurchase.create(
        [
          {
            ownerId: admin.id,
            businessProfileId,
            supplierId,

            purchaseNumber,
            supplierInvoiceNumber: supplierInvoiceNumber.trim(),

            purchaseDate: parsedPurchaseDate,
            dueDate: parsedDueDate,

            supplier: supplierSnapshot,

            placeOfSupply: {
              state: business.state,
              stateCode: buyerStateCode,
            },

            supplyType: intraState ? "INTRA_STATE" : "INTER_STATE",

            items: purchaseItems,

            subtotal,
            totalDiscount,
            taxableValue,

            totalCgst,
            totalSgst,
            totalIgst,
            totalTax,

            otherCharges: charges,
            roundOff: parsedRoundOff,
            grandTotal,

            amountPaid: 0,
            balanceDue: grandTotal,

            purchaseStatus: "DRAFT",
            paymentStatus: "UNPAID",

            notes: String(notes || "").trim(),
          },
        ],
        { session }
      );

      createdPurchase = created[0];
    });

    return respond(
      true,
      "Draft purchase bill created successfully. Stock has not been updated yet.",
      createdPurchase,
      201
    );
  } catch (error: any) {
    console.error("[PURCHASE POST]", error);

    if (error?.message === "PURCHASE_PRODUCTS_CHANGED") {
      return respond(
        false,
        "One or more products changed while creating this purchase. Refresh the products and try again.",
        null,
        409
      );
    }

    if (error?.name === "ProductIdentityCoordinationError") {
      return respond(
        false,
        "Unable to coordinate product updates. Refresh the products and try again.",
        null,
        409
      );
    }

    return respond(
      false,
      error?.message || "Unable to create purchase bill.",
      null,
      error?.code === 11000 ? 409 : 400
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
