
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingInvoice from "@/models/BillingInvoice";
import BillingDebitNote from "@/models/BillingDebitNote";
import BillingDebitNoteCounter from "@/models/BillingDebitNoteCounter";
import BillingProduct from "@/models/BillingProduct";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GST_RATES = [0, 0.1, 0.25, 3, 5, 12, 18, 28];

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json({ success, message, data }, { status });
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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

function validDate(value: unknown) {
  if (!value) return null;

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

function getIndiaDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getFinancialYear(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();

  const startYear = month >= 3 ? year : year - 1;

  return `${startYear}-${startYear + 1}`;
}

// GET: Debit Note list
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
    const status = (params.get("status") || "").trim();
    const invoiceId = (params.get("invoiceId") || "").trim();
    const businessProfileId = (
      params.get("businessProfileId") || ""
    ).trim();

    const filter: Record<string, any> = {
      ownerId: admin.id,
    };

    if (businessProfileId) {
      if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
        return respond(false, "Invalid business profile ID.", null, 400);
      }

      filter.businessProfileId = businessProfileId;
    }

    if (invoiceId) {
      if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
        return respond(false, "Invalid invoice ID.", null, 400);
      }

      filter.invoiceId = invoiceId;
    }

    if (status) {
      if (!["DRAFT", "ISSUED", "CANCELLED"].includes(status)) {
        return respond(false, "Invalid debit note status.", null, 400);
      }

      filter.status = status;
    }

    if (search) {
      filter.$or = [
        { debitNoteNumber: { $regex: search, $options: "i" } },
        { invoiceNumber: { $regex: search, $options: "i" } },
        {
          "customerSnapshot.customerName": {
            $regex: search,
            $options: "i",
          },
        },
      ];
    }

    const [debitNotes, total] = await Promise.all([
      BillingDebitNote.find(filter)
        .sort({ debitNoteDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingDebitNote.countDocuments(filter),
    ]);

    return respond(
      true,
      "Debit notes fetched successfully.",
      {
        debitNotes,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    );
  } catch (error) {
    console.error("[DEBIT NOTES GET ERROR]", error);

    return respond(
      false,
      "Unable to fetch debit notes.",
      null,
      500
    );
  }
}

// POST: Create DRAFT Debit Note
export async function POST(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const body = await request.json();

    const invoiceId = String(body.invoiceId || "").trim();

    if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
      return respond(false, "Valid invoice ID is required.", null, 400);
    }

    const allowedReasons = [
      "UNDER_BILLING",
      "PRICE_DIFFERENCE",
      "ADDITIONAL_CHARGES",
      "FREIGHT_CHARGES",
      "TAX_ADJUSTMENT",
      "OTHER",
    ];

    const reason = String(body.reason || "").trim();

    if (!allowedReasons.includes(reason)) {
      return respond(false, "Invalid debit note reason.", null, 400);
    }

    const reasonDescription = String(
      body.reasonDescription || ""
    ).trim();

    if (reason === "OTHER" && !reasonDescription) {
      return respond(
        false,
        "Please provide a description for the selected reason.",
        null,
        400
      );
    }

    const debitNoteDate = body.debitNoteDate
      ? validDate(body.debitNoteDate)
      : new Date();

    if (!debitNoteDate) {
      return respond(false, "Invalid debit note date.", null, 400);
    }

    if (
      getIndiaDate(debitNoteDate) >
      getIndiaDate(new Date())
    ) {
      return respond(
        false,
        "Debit note date cannot be in the future.",
        null,
        400
      );
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return respond(
        false,
        "At least one debit note item is required.",
        null,
        400
      );
    }

    if (body.items.length > 100) {
      return respond(
        false,
        "Maximum 100 items are allowed.",
        null,
        400
      );
    }

    const invoice = await BillingInvoice.findOne({
      _id: invoiceId,
      ownerId: admin.id,
    }).lean();

    if (!invoice) {
      return respond(false, "Invoice not found.", null, 404);
    }

    if (invoice.status !== "ISSUED") {
      return respond(
        false,
        "Debit note can only be created against an issued invoice.",
        null,
        400
      );
    }

    if (
      !invoice.customerId ||
      !invoice.businessProfileId ||
      !["INTRA_STATE", "INTER_STATE"].includes(invoice.supplyType)
    ) {
      return respond(
        false,
        "Original invoice information is incomplete.",
        null,
        400
      );
    }

    const calculatedItems: any[] = [];

    for (const requestedItem of body.items) {
      const name = String(requestedItem.name || "").trim();

      if (!name) {
        return respond(
          false,
          "Every debit note item must have a name.",
          null,
          400
        );
      }

      const quantity = Number(requestedItem.quantity);
      const rate = Number(requestedItem.rate);
      const discount = Number(requestedItem.discount ?? 0);
      const gstRate = Number(requestedItem.gstRate ?? 0);

      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(rate) ||
        rate < 0 ||
        !Number.isFinite(discount) ||
        discount < 0 ||
        !Number.isFinite(gstRate) ||
        !GST_RATES.includes(gstRate)
      ) {
        return respond(
          false,
          `Invalid quantity, rate, discount or GST rate for ${name}.`,
          null,
          400
        );
      }

      const taxType = String(
        requestedItem.taxType || "EXCLUSIVE"
      ).toUpperCase();

      if (!["EXCLUSIVE", "INCLUSIVE"].includes(taxType)) {
        return respond(
          false,
          `Invalid tax type for ${name}.`,
          null,
          400
        );
      }

      const productType = String(
        requestedItem.productType || "SERVICE"
      ).toUpperCase();

      if (!["GOODS", "SERVICE"].includes(productType)) {
        return respond(
          false,
          `Invalid product type for ${name}.`,
          null,
          400
        );
      }

      const itemSubtotal = roundMoney(quantity * rate);

      if (discount > itemSubtotal) {
        return respond(
          false,
          `Discount cannot exceed item subtotal for ${name}.`,
          null,
          400
        );
      }

      let productId: mongoose.Types.ObjectId | null = null;
      let finalName = name;

      let hsnSacCode = String(
        requestedItem.hsnSacCode || ""
      ).trim();

      let unit = String(requestedItem.unit || "PCS").trim();
      let finalProductType = productType;

      if (requestedItem.productId) {
        if (
          !mongoose.Types.ObjectId.isValid(
            String(requestedItem.productId)
          )
        ) {
          return respond(
            false,
            `Invalid product ID for ${name}.`,
            null,
            400
          );
        }

        const product = await BillingProduct.findOne({
          _id: requestedItem.productId,
          ownerId: admin.id,
          businessProfileId: invoice.businessProfileId,
          isActive: true,
        }).lean();

        if (!product) {
          return respond(
            false,
            `Product not found or inactive: ${name}.`,
            null,
            404
          );
        }

        productId = product._id as mongoose.Types.ObjectId;
        finalName = product.name;
        hsnSacCode = product.hsnSacCode;
        unit = product.unit;
        finalProductType = product.productType;
      }

      // Discount is treated as a currency amount.
      const amountAfterDiscount = roundMoney(
        itemSubtotal - discount
      );

      // Calculate taxable value only once.
      const taxableValue =
        taxType === "INCLUSIVE"
          ? gstRate === 0
            ? amountAfterDiscount
            : roundMoney(
                amountAfterDiscount / (1 + gstRate / 100)
              )
          : amountAfterDiscount;

      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;

      if (invoice.supplyType === "INTRA_STATE") {
        const halfGstRate = gstRate / 2;

        cgstAmount = roundMoney(
          (taxableValue * halfGstRate) / 100
        );

        sgstAmount = roundMoney(
          (taxableValue * halfGstRate) / 100
        );
      } else {
        igstAmount = roundMoney(
          (taxableValue * gstRate) / 100
        );
      }

      const totalTax = roundMoney(
        cgstAmount + sgstAmount + igstAmount
      );

      const totalAmount = roundMoney(
        taxableValue + totalTax
      );

      const invoiceItemIndex =
        requestedItem.invoiceItemIndex === undefined ||
        requestedItem.invoiceItemIndex === null ||
        requestedItem.invoiceItemIndex === ""
          ? null
          : Number(requestedItem.invoiceItemIndex);

      if (
        invoiceItemIndex !== null &&
        (
          !Number.isInteger(invoiceItemIndex) ||
          invoiceItemIndex < 0 ||
          invoiceItemIndex >= invoice.items.length
        )
      ) {
        return respond(
          false,
          `Invalid original invoice item index for ${name}.`,
          null,
          400
        );
      }

      calculatedItems.push({
        invoiceItemIndex,
        productId,
        name: finalName,
        productType: finalProductType,
        hsnSacCode,
        quantity,
        unit,
        rate,
        discount,
        gstRate,
        taxableValue,
        cgstAmount,
        sgstAmount,
        igstAmount,
        totalAmount,
        taxType,
      });
    }

    const subtotal = roundMoney(
      calculatedItems.reduce(
        (sum, item) => sum + item.rate * item.quantity,
        0
      )
    );

    const totalDiscount = roundMoney(
      calculatedItems.reduce(
        (sum, item) => sum + item.discount,
        0
      )
    );

    const taxableAmount = roundMoney(
      calculatedItems.reduce(
        (sum, item) => sum + item.taxableValue,
        0
      )
    );

    const totalCgst = roundMoney(
      calculatedItems.reduce(
        (sum, item) => sum + item.cgstAmount,
        0
      )
    );

    const totalSgst = roundMoney(
      calculatedItems.reduce(
        (sum, item) => sum + item.sgstAmount,
        0
      )
    );

    const totalIgst = roundMoney(
      calculatedItems.reduce(
        (sum, item) => sum + item.igstAmount,
        0
      )
    );

    const exactTotal = roundMoney(
      taxableAmount + totalCgst + totalSgst + totalIgst
    );

    const grandTotal = Math.round(exactTotal);
    const roundOff = roundMoney(grandTotal - exactTotal);

    const financialYear = getFinancialYear(debitNoteDate);

    // Generate debit note number.
    let counter;

    try {
      counter = await BillingDebitNoteCounter.findOneAndUpdate(
        {
          ownerId: admin.id,
          businessProfileId: invoice.businessProfileId,
          financialYear,
        },
        {
          $inc: { sequence: 1 },
          $setOnInsert: {
            ownerId: admin.id,
            businessProfileId: invoice.businessProfileId,
            financialYear,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          runValidators: true,
        }
      );
    } catch (counterError: any) {
      if (counterError?.code !== 11000) {
        throw counterError;
      }

      counter = await BillingDebitNoteCounter.findOneAndUpdate(
        {
          ownerId: admin.id,
          businessProfileId: invoice.businessProfileId,
          financialYear,
        },
        { $inc: { sequence: 1 } },
        {
          returnDocument: "after",
          runValidators: true,
        }
      );
    }

    if (!counter) {
      throw new Error("Unable to generate debit note number.");
    }

    const debitNoteNumber =
      `DN-${financialYear}-${String(counter.sequence).padStart(4, "0")}`;

    const debitNote = await BillingDebitNote.create({
      ownerId: admin.id,
      businessProfileId: invoice.businessProfileId,
      customerId: invoice.customerId,
      invoiceId: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      debitNoteNumber,
      debitNoteDate,
      reason,
      reasonDescription,
      sellerSnapshot: invoice.sellerSnapshot || {},
      customerSnapshot: invoice.customerSnapshot || {},
      placeOfSupply: invoice.placeOfSupply || "",
      stateCode: invoice.placeOfSupplyStateCode || "",
      supplyType: invoice.supplyType,
      items: calculatedItems,
      subtotal,
      totalDiscount,
      taxableAmount,
      totalCgst,
      totalSgst,
      totalIgst,
      roundOff,
      grandTotal,
      status: "DRAFT",
      notes: String(body.notes || "").trim(),
    });

    return respond(
      true,
      "Draft debit note created successfully.",
      debitNote,
      201
    );
  } catch (error: any) {
    if (error?.code === 11000) {
      return respond(
        false,
        "Duplicate debit note number. Please retry.",
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400);
    }

    console.error("[DEBIT NOTES POST ERROR]", error);

    return respond(
      false,
      "Unable to create debit note.",
      null,
      500
    );
  }
}
