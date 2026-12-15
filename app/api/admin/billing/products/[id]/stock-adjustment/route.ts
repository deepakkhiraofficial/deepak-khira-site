
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type AdjustmentType = "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";

class StockAdjustmentError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "StockAdjustmentError";
    this.status = status;
  }
}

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

export async function POST(
  request: NextRequest,
  { params }: RouteContext
) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid product ID.", null, 400);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return respond(false, "Invalid request data.", null, 400);
    }

    const payload = body as Record<string, unknown>;

    const adjustmentType = payload.adjustmentType;
    const quantity = Number(payload.quantity);
    const reason =
      typeof payload.reason === "string" ? payload.reason.trim() : "";

    if (
      adjustmentType !== "ADJUSTMENT_IN" &&
      adjustmentType !== "ADJUSTMENT_OUT"
    ) {
      return respond(
        false,
        "Adjustment type must be ADJUSTMENT_IN or ADJUSTMENT_OUT.",
        null,
        400
      );
    }

    if (
      typeof payload.quantity !== "number" &&
      typeof payload.quantity !== "string"
    ) {
      return respond(false, "Quantity must be a valid number.", null, 400);
    }

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(Number(quantity.toFixed(3)))
    ) {
      return respond(
        false,
        "Quantity must be greater than zero.",
        null,
        400
      );
    }

    // Limit quantity precision to three decimal places.
    if (Math.abs(quantity - Number(quantity.toFixed(3))) > 0.000001) {
      return respond(
        false,
        "Quantity can have a maximum of 3 decimal places.",
        null,
        400
      );
    }

    if (!reason || reason.length > 500) {
      return respond(
        false,
        "A reason is required and must not exceed 500 characters.",
        null,
        400
      );
    }

    session = await mongoose.startSession();

    let responseData: Record<string, unknown> | null = null;

    await session.withTransaction(async () => {
      const product = await BillingProduct.findOne({
        _id: id,
        ownerId: admin.id,
        productType: "GOODS",
        isActive: true,
      }).session(session);

      if (!product) {
        throw new StockAdjustmentError(
          "Active goods product not found.",
          404
        );
      }

      const currentStock = Number(product.currentStock ?? 0);

      if (!Number.isFinite(currentStock) || currentStock < 0) {
        throw new StockAdjustmentError(
          "Product has an invalid current stock balance.",
          409
        );
      }

      const isStockIn = adjustmentType === "ADJUSTMENT_IN";

      if (!isStockIn && quantity > currentStock) {
        throw new StockAdjustmentError(
          `Insufficient stock. Available stock is ${currentStock}.`,
          409
        );
      }

      const newStock = isStockIn
        ? currentStock + quantity
        : currentStock - quantity;

      if (!Number.isFinite(newStock) || newStock < 0) {
        throw new StockAdjustmentError(
          "Invalid resulting stock balance.",
          400
        );
      }

      // Atomic stock update. The balance condition protects against
      // concurrent updates and prevents negative stock.
      const stockFilter: Record<string, unknown> = {
        _id: product._id,
        ownerId: admin.id,
        businessProfileId: product.businessProfileId,
        productType: "GOODS",
        isActive: true,
        $and: [{ currentStock: currentStock }],
      };

      if (!isStockIn) {
        (stockFilter.$and as Record<string, unknown>[]).push({
          currentStock: { $gte: quantity },
        });
      }

      const updatedProduct = await BillingProduct.findOneAndUpdate(
        stockFilter,
        {
          $inc: {
            currentStock: isStockIn ? quantity : -quantity,
          },
        },
        {
          new: true,
          session,
          runValidators: true,
        }
      );

      if (!updatedProduct) {
        throw new StockAdjustmentError(
          "Stock changed during this request. Please refresh and try again.",
          409
        );
      }

      const adjustmentReferenceId = new mongoose.Types.ObjectId();
      const adjustmentNumber = `ADJ-${adjustmentReferenceId
        .toString()
        .slice(-10)
        .toUpperCase()}`;

      const movementDate = new Date();

      await BillingStockLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: product.businessProfileId,
            productId: product._id,

            movementType: adjustmentType,
            referenceModel: "MANUAL",
            referenceId: adjustmentReferenceId,
            referenceNumber: adjustmentNumber,

            quantityIn: isStockIn ? quantity : 0,
            quantityOut: isStockIn ? 0 : quantity,
            balanceAfter: newStock,

            unit: product.unit || "PCS",
            movementDate,
            notes: reason,
          },
        ],
        { session }
      );

      responseData = {
        productId: updatedProduct._id,
        productName: updatedProduct.name,
        adjustmentNumber,
        adjustmentType,
        quantity,
        previousStock: currentStock,
        currentStock: newStock,
        unit: updatedProduct.unit || "PCS",
        reason,
        movementDate,
        stockUpdated: true,
        ledgerUpdated: true,
      };
    });

    return respond(
      true,
      "Stock adjusted successfully. Product stock and ledger updated.",
      responseData
    );
  } catch (error: unknown) {
    console.error("[STOCK ADJUSTMENT ERROR]", error);

    if (error instanceof StockAdjustmentError) {
      return respond(false, error.message, null, error.status);
    }

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return respond(
        false,
        "Duplicate stock adjustment ledger entry.",
        null,
        409
      );
    }

    if (error instanceof mongoose.Error.ValidationError) {
      return respond(
        false,
        "Stock adjustment validation failed.",
        null,
        400
      );
    }

    return respond(
      false,
      "Internal server error. Stock adjustment was not committed.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
