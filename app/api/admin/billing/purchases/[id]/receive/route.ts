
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

class PurchaseReceiveError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "PurchaseReceiveError";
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
      return respond(false, "Invalid purchase ID.", null, 400);
    }

    session = await mongoose.startSession();

    let responseData: Record<string, unknown> | null = null;

    await session.withTransaction(async () => {
      // 1. Load purchase inside transaction.
      const purchase = await BillingPurchase.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!purchase) {
        throw new PurchaseReceiveError(
          "Purchase bill not found.",
          404
        );
      }

      if (purchase.purchaseStatus === "RECEIVED") {
        throw new PurchaseReceiveError(
          "This purchase has already been received.",
          409
        );
      }

      if (purchase.purchaseStatus === "CANCELLED") {
        throw new PurchaseReceiveError(
          "Cancelled purchase cannot be received.",
          409
        );
      }

      if (purchase.purchaseStatus !== "DRAFT") {
        throw new PurchaseReceiveError(
          "Only draft purchases can be received.",
          409
        );
      }

      if (!purchase.items?.length) {
        throw new PurchaseReceiveError(
          "Purchase has no items.",
          400
        );
      }

      // 2. Atomically claim the DRAFT purchase.
      // Concurrent requests cannot both claim the same purchase.
      const receivedAt = new Date();

      const claimedPurchase =
        await BillingPurchase.findOneAndUpdate(
          {
            _id: purchase._id,
            ownerId: admin.id,
            purchaseStatus: "DRAFT",
          },
          {
            $set: {
              purchaseStatus: "RECEIVED",
              receivedAt,
            },
          },
          {
            new: true,
            session,
            runValidators: true,
          }
        );

      if (!claimedPurchase) {
        throw new PurchaseReceiveError(
          "Purchase is already being received or is no longer a draft.",
          409
        );
      }

      // 3. Aggregate duplicate product lines.
      const aggregatedItems = new Map<
        string,
        {
          productId: string;
          productName: string;
          quantity: number;
          unit: string;
        }
      >();

      for (const item of purchase.items) {
        const productId = String(item.productId ?? "");
        const productName = String(
          item.productName || "Unknown product"
        );
        const quantity = Number(item.quantity);

        if (!mongoose.Types.ObjectId.isValid(productId)) {
          throw new PurchaseReceiveError(
            `Invalid product ID for ${productName}.`
          );
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
          throw new PurchaseReceiveError(
            `Invalid quantity for ${productName}.`
          );
        }

        const existing = aggregatedItems.get(productId);

        if (existing) {
          existing.quantity += quantity;

          if (!Number.isFinite(existing.quantity)) {
            throw new PurchaseReceiveError(
              `Invalid aggregated quantity for ${productName}.`
            );
          }
        } else {
          aggregatedItems.set(productId, {
            productId,
            productName,
            quantity,
            unit: String(item.unit || "PCS"),
          });
        }
      }

      // 4. Update distributor stock and prepare ledger entries.
      const ledgerEntries: Record<string, unknown>[] = [];

      for (const item of aggregatedItems.values()) {
        const product = await BillingProduct.findOne({
          _id: item.productId,
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          productType: "GOODS",
        }).session(session);

        if (!product) {
          throw new PurchaseReceiveError(
            `Product not found: ${item.productName}`,
            404
          );
        }

        const currentStock = Number(product.currentStock);

        if (!Number.isFinite(currentStock) || currentStock < 0) {
          throw new PurchaseReceiveError(
            `Invalid current stock for ${item.productName}.`
          );
        }

        const newStock = currentStock + item.quantity;

        if (!Number.isFinite(newStock)) {
          throw new PurchaseReceiveError(
            `Invalid resulting stock for ${item.productName}.`
          );
        }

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

          quantityIn: item.quantity,
          quantityOut: 0,
          balanceAfter: newStock,

          unit: item.unit || product.unit || "PCS",
          movementDate: receivedAt,
          notes: `Stock received from purchase ${purchase.purchaseNumber}`,
        });
      }

      // 5. Insert all ledger entries in the same transaction.
      if (ledgerEntries.length > 0) {
        await BillingStockLedger.create(ledgerEntries, {
          session,
          ordered: true,
        });
      }

      responseData = {
        purchaseId: claimedPurchase._id,
        purchaseNumber: claimedPurchase.purchaseNumber,
        purchaseStatus: claimedPurchase.purchaseStatus,
        receivedAt: claimedPurchase.receivedAt,
        itemsReceived: ledgerEntries.length,
        stockUpdated: true,
        transactionCommitted: true,
      };
    });

    return respond(
      true,
      "Purchase received successfully. Stock and ledger updated.",
      responseData
    );
  } catch (error: unknown) {
    console.error("[PURCHASE RECEIVE ERROR]", error);

    if (error instanceof PurchaseReceiveError) {
      return respond(false, error.message, null, error.status);
    }

    // Duplicate ledger entry / unique index conflict.
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return respond(
        false,
        "A stock ledger entry already exists for this purchase. No new stock was committed.",
        null,
        409
      );
    }

    if (error instanceof mongoose.Error.ValidationError) {
      return respond(
        false,
        "Purchase or stock validation failed.",
        null,
        400
      );
    }

    return respond(
      false,
      "Internal server error while receiving purchase. Transaction was not committed.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
