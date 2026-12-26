
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BillingInvoice from "@/models/BillingInvoice";
import BillingCreditNote from "@/models/BillingCreditNote";
import BillingCreditNoteCounter from "@/models/BillingCreditNoteCounter";
import {
  coordinateProductIdentity,
  ProductIdentityCoordinationError,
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
  return NextResponse.json({ success, message, data }, { status });
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getFinancialYear(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();

  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;

  return `${startYear}-${endYear}`;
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


// GET: List credit notes
export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdminPermission(
      "admin.gst.credit-notes.view"
    );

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
        return respond(false, "Invalid credit note status.", null, 400);
      }

      filter.status = status;
    }

    if (search) {
      filter.$or = [
        { creditNoteNumber: { $regex: search, $options: "i" } },
        { invoiceNumber: { $regex: search, $options: "i" } },
        { "customerSnapshot.customerName": { $regex: search, $options: "i" } },
      ];
    }

    const [creditNotes, total] = await Promise.all([
      BillingCreditNote.find(filter)
        .sort({ creditNoteDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingCreditNote.countDocuments(filter),
    ]);

    return respond(
      true,
      "Credit notes fetched successfully.",
      {
        creditNotes,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    );
  } catch (error) {
    console.error("[CREDIT NOTES GET ERROR]", error);

    return respond(
      false,
      "Unable to fetch credit notes.",
      null,
      500
    );
  }
}

// POST: Create a draft credit note
export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdminPermission(
      "admin.gst.credit-notes.manage"
    );

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const body = await request.json();

    const invoiceId = String(body.invoiceId || "").trim();

    if (!mongoose.Types.ObjectId.isValid(invoiceId)) {
      return respond(false, "Valid invoice ID is required.", null, 400);
    }

    const reason = String(body.reason || "").trim();

    const allowedReasons = [
      "SALES_RETURN",
      "DISCOUNT",
      "PRICE_DIFFERENCE",
      "QUALITY_ISSUE",
      "OTHER",
    ];

    if (!allowedReasons.includes(reason)) {
      return respond(false, "Invalid credit note reason.", null, 400);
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

    const creditNoteDate = body.creditNoteDate
      ? validDate(body.creditNoteDate)
      : new Date();

    if (!creditNoteDate) {
      return respond(false, "Invalid credit note date.", null, 400);
    }

    const selectedDate = getIndiaDate(creditNoteDate);
const todayDate = getIndiaDate(new Date());

if (selectedDate > todayDate) {
  return respond(
    false,
    "Credit note date cannot be in the future.",
    null,
    400
  );
}

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return respond(
        false,
        "At least one credit note item is required.",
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
        "Credit note can only be created against an issued invoice.",
        null,
        400
      );
    }

    if (
      !invoice.customerId ||
      !invoice.businessProfileId ||
      !Array.isArray(invoice.items) ||
      invoice.items.length === 0
    ) {
      return respond(
        false,
        "Invoice is missing customer, business or item information.",
        null,
        400
      );
    }

    if (
      !["INTRA_STATE", "INTER_STATE"].includes(invoice.supplyType)
    ) {
      return respond(
        false,
        "Invoice has an invalid supply type.",
        null,
        400
      );
    }

    // Prevent duplicate invoice item indexes in one request.
    const requestedIndexes = body.items.map((item: any) =>
      Number(item.invoiceItemIndex)
    );

    if (
      requestedIndexes.some(
        (index: number) =>
          !Number.isInteger(index) ||
          index < 0 ||
          index >= invoice.items.length
      )
    ) {
      return respond(
        false,
        "One or more invoice item indexes are invalid.",
        null,
        400
      );
    }

    if (new Set(requestedIndexes).size !== requestedIndexes.length) {
      return respond(
        false,
        "Duplicate invoice items are not allowed in one credit note.",
        null,
        400
      );
    }

    // Only GOODS items that will be restocked participate in product identity locking.
    // SERVICE items and GOODS items with restock:false do not lock product identity.
    const requestedRestockProductIds: string[] = Array.from(
      new Set<string>(
        body.items
          .map((requestedItem: any): string | null => {
            const invoiceItemIndex = Number(requestedItem.invoiceItemIndex);
            const originalItem = invoice.items[invoiceItemIndex] as any;
    
            const restock =
              originalItem?.productType === "GOODS" &&
              requestedItem.restock !== false;
    
            if (!restock || !originalItem?.productId) return null;
    
            const productId = String(originalItem.productId);
    
            if (!mongoose.Types.ObjectId.isValid(productId)) {
              throw new Error("INVALID_CREDIT_NOTE_PRODUCT_ID");
            }
    
            return productId;
          })
          .filter((id: string | null): id is string => id !== null)
      )
    );
    const financialYear = getFinancialYear(creditNoteDate);

    const session = await mongoose.startSession();
    let createdCreditNote: any = null;

    try {
      await session.withTransaction(async () => {
        if (!session) {
          throw new Error("CREDIT_NOTE_SESSION_NOT_INITIALIZED");
        }

        if (requestedRestockProductIds.length > 0) {
          await coordinateProductIdentity({
            productIds: requestedRestockProductIds,
            ownerId: admin.id,
            businessProfileId: invoice.businessProfileId,
            session,
          });
        }

        // Include both DRAFT and ISSUED notes.
        // This reserves quantities while a draft is pending.
        const existingCreditNotes = await BillingCreditNote.find({
          ownerId: admin.id,
          businessProfileId: invoice.businessProfileId,
          invoiceId: invoice._id,
          status: { $in: ["DRAFT", "ISSUED"] },
        })
          .select("items.invoiceItemIndex items.quantity")
          .session(session)
          .lean();

        const alreadyCredited = new Map<number, number>();

        for (const note of existingCreditNotes) {
          for (const item of note.items || []) {
            const index = Number(item.invoiceItemIndex);
            const quantity = Number(item.quantity || 0);

            alreadyCredited.set(
              index,
              roundMoney((alreadyCredited.get(index) || 0) + quantity)
            );
          }
        }

        const calculatedItems: any[] = [];

        for (const requestedItem of body.items) {
          const invoiceItemIndex = Number(requestedItem.invoiceItemIndex);
          const originalItem = invoice.items[invoiceItemIndex] as any;
          const quantity = Number(requestedItem.quantity);

          if (!Number.isFinite(quantity) || quantity <= 0) {
            throw new Error(`INVALID_RETURN_QUANTITY:${originalItem.name}`);
          }

          const originalQuantity = Number(originalItem.quantity || 0);

          if (!Number.isFinite(originalQuantity) || originalQuantity <= 0) {
            throw new Error(`INVALID_ORIGINAL_INVOICE_QUANTITY:${originalItem.name}`);
          }

          const alreadyQuantity =
            alreadyCredited.get(invoiceItemIndex) || 0;

          const remainingQuantity = roundMoney(
            originalQuantity - alreadyQuantity
          );

          if (quantity > remainingQuantity + 0.000001) {
            throw new Error(
              `RETURN_QUANTITY_EXCEEDED:${originalItem.name}:${remainingQuantity}`
            );
          }

          const rate = Number(originalItem.rate || 0);
          const originalDiscount = Number(originalItem.discount || 0);
          const originalTaxable = Number(originalItem.taxableValue || 0);
          const originalCgst = Number(originalItem.cgstAmount || 0);
          const originalSgst = Number(originalItem.sgstAmount || 0);
          const originalIgst = Number(originalItem.igstAmount || 0);
          const originalTotal = Number(originalItem.totalAmount || 0);
          const gstRate = Number(originalItem.gstRate || 0);

          if (
            ![
              rate,
              originalDiscount,
              originalTaxable,
              originalCgst,
              originalSgst,
              originalIgst,
              originalTotal,
              gstRate,
            ].every(Number.isFinite) ||
            rate < 0 ||
            originalDiscount < 0 ||
            originalTaxable < 0 ||
            originalCgst < 0 ||
            originalSgst < 0 ||
            originalIgst < 0 ||
            originalTotal < 0 ||
            !GST_RATES.includes(gstRate)
          ) {
            throw new Error(`INVALID_ORIGINAL_INVOICE_AMOUNTS:${originalItem.name}`);
          }

          const ratio = quantity / originalQuantity;
          const subtotal = roundMoney(rate * quantity);
          const discount = roundMoney(originalDiscount * ratio);
          const taxableValue = roundMoney(originalTaxable * ratio);
          const cgstAmount = roundMoney(originalCgst * ratio);
          const sgstAmount = roundMoney(originalSgst * ratio);
          const igstAmount = roundMoney(originalIgst * ratio);
          const totalAmount = roundMoney(
            taxableValue + cgstAmount + sgstAmount + igstAmount
          );

          const restock =
            originalItem.productType === "GOODS" &&
            requestedItem.restock !== false;

          calculatedItems.push({
            invoiceItemIndex,
            productId: originalItem.productId || null,
            name: originalItem.name,
            brand: String(originalItem.brand || "").trim(),
            productType: originalItem.productType || "GOODS",
            hsnSacCode: originalItem.hsnSacCode || "",
            quantity,
            unit: originalItem.unit || "PCS",
            rate,
            discount,
            gstRate,
            taxableValue,
            cgstAmount,
            sgstAmount,
            igstAmount,
            totalAmount,
            taxType: originalItem.taxType || "EXCLUSIVE",
            restock,
          });

          
        }
        

        const subtotal = roundMoney(
          calculatedItems.reduce(
            (sum, item) => sum + item.rate * item.quantity,
            0
          )
        );

        const totalDiscount = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.discount, 0)
        );

        const taxableAmount = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.taxableValue, 0)
        );

        const totalCgst = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.cgstAmount, 0)
        );

        const totalSgst = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.sgstAmount, 0)
        );

        const totalIgst = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.igstAmount, 0)
        );

        const exactTotal = roundMoney(
          taxableAmount + totalCgst + totalSgst + totalIgst
        );

        const grandTotal = Math.round(exactTotal);
        const roundOff = roundMoney(grandTotal - exactTotal);

        // Generate the number and create the draft in the same transaction.
        const counter = await BillingCreditNoteCounter.findOneAndUpdate(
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
            session,
          }
        );

        if (!counter) {
          throw new Error("Unable to generate credit note number.");
        }

        const creditNoteNumber =
          `CN-${financialYear}-${String(counter.sequence).padStart(4, "0")}`;

        const [creditNote] = await BillingCreditNote.create(
          [
            {
              ownerId: admin.id,
              businessProfileId: invoice.businessProfileId,
              customerId: invoice.customerId,
              invoiceId: invoice._id,
              invoiceNumber: invoice.invoiceNumber,
              creditNoteNumber,
              creditNoteDate,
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
            },
          ],
          { session }
        );

        createdCreditNote = creditNote;
      });
    } finally {
      await session.endSession();
    }

    if (!createdCreditNote) {
      throw new Error("Unable to create draft credit note.");
    }

    return respond(
      true,
      "Draft credit note created successfully.",
      createdCreditNote,
      201
    );
  } catch (error: any) {
    if (error?.message === "INVALID_CREDIT_NOTE_PRODUCT_ID") {
      return respond(false, "Credit note contains an invalid product reference.", null, 400);
    }

    if (error?.message?.startsWith("INVALID_RETURN_QUANTITY:")) {
      const productName = error.message.split(":").slice(1).join(":");
      return respond(false, `Invalid return quantity for ${productName}.`, null, 400);
    }

    if (error?.message?.startsWith("INVALID_ORIGINAL_INVOICE_QUANTITY:")) {
      const productName = error.message.split(":").slice(1).join(":");
      return respond(false, `Original invoice quantity is invalid for ${productName}.`, null, 400);
    }

    if (error?.message?.startsWith("RETURN_QUANTITY_EXCEEDED:")) {
      const [, productName, remainingQuantity] = error.message.split(":");
      return respond(
        false,
        `Return quantity for ${productName} exceeds the remaining invoice quantity. Remaining: ${remainingQuantity}.`,
        null,
        400
      );
    }

    if (error?.message?.startsWith("INVALID_ORIGINAL_INVOICE_AMOUNTS:")) {
      const productName = error.message.split(":").slice(1).join(":");
      return respond(false, `Original invoice amounts are invalid for ${productName}.`, null, 400);
    }

    if (error instanceof ProductIdentityCoordinationError) {
      return respond(false, error.message, null, 409);
    }

    if (error?.code === 11000) {
      return respond(
        false,
        "Duplicate credit note number. Please retry.",
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400);
    }

    console.error("[CREDIT NOTES POST ERROR]", error);

    return respond(
      false,
      error?.message || "Unable to create credit note.",
      null,
      500
    );
  }
}
