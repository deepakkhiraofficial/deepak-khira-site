
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

// POST: Receive Purchase and Update Stock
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
      return respond(false, "Invalid purchase ID.", null, 400);
    }

    session = await mongoose.startSession();

    let responseData: any = null;

    await session.withTransaction(async () => {
      // Find purchase inside transaction
      const purchase = await BillingPurchase.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!purchase) {
        throw new Error("Purchase bill not found.");
      }

      if (purchase.purchaseStatus === "RECEIVED") {
        throw new Error("This purchase has already been received.");
      }

      if (purchase.purchaseStatus === "CANCELLED") {
        throw new Error("Cancelled purchase cannot be received.");
      }

      if (purchase.purchaseStatus !== "DRAFT") {
        throw new Error("Only draft purchases can be received.");
      }

      if (!purchase.items || purchase.items.length === 0) {
        throw new Error("Purchase has no items.");
      }

      const ledgerEntries: any[] = [];

      // Process each purchase item
      for (const item of purchase.items) {
        const product = await BillingProduct.findOne({
          _id: item.productId,
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          productType: "GOODS",
        }).session(session);

        if (!product) {
          throw new Error(
            `Product not found: ${item.productName}`
          );
        }

        const quantity = Number(item.quantity);

        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new Error(
            `Invalid purchase quantity for ${item.productName}.`
          );
        }

        // Existing older products may not have currentStock.
        // For those products, use openingStock as the starting balance.
        const currentStock =
          typeof product.currentStock === "number"
            ? product.currentStock
            : Number(product.openingStock || 0);

        if (!Number.isFinite(currentStock) || currentStock < 0) {
          throw new Error(
            `Invalid current stock for ${item.productName}.`
          );
        }

        const newStock = currentStock + quantity;

        // Update stock within the same transaction
        product.currentStock = newStock;
        await product.save({ session });

        ledgerEntries.push({
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          productId: product._id,

          movementType: "PURCHASE",
          referenceModel: "BillingPurchase",
          referenceId: purchase._id,
          referenceNumber: purchase.purchaseNumber,

          quantityIn: quantity,
          quantityOut: 0,
          balanceAfter: newStock,

          unit: item.unit || product.unit || "PCS",
          movementDate: new Date(),
          notes: `Stock received from purchase ${purchase.purchaseNumber}`,
        });
      }

      // Create stock ledger entries
      if (ledgerEntries.length > 0) {
        await BillingStockLedger.create(
          ledgerEntries,
          { session }
        );
      }

      // Mark purchase as received
      purchase.purchaseStatus = "RECEIVED";
      purchase.receivedAt = new Date();

      await purchase.save({ session });

      responseData = {
        purchaseId: purchase._id,
        purchaseNumber: purchase.purchaseNumber,
        purchaseStatus: purchase.purchaseStatus,
        receivedAt: purchase.receivedAt,
        itemsReceived: ledgerEntries.length,
        stockUpdated: true,
      };
    });

    return respond(
      true,
      "Purchase received successfully. Product stock and stock ledger updated.",
      responseData
    );
  } catch (error: any) {
    console.error("[PURCHASE RECEIVE]", error);

    const message =
      error?.message || "Unable to receive purchase.";

    const status =
      message === "Purchase bill not found."
        ? 404
        : message.includes("already been received") ||
          message.includes("Cancelled") ||
          message.includes("Only draft")
        ? 409
        : 400;

    return respond(false, message, null, status);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
