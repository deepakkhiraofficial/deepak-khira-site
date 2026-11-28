
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingPurchasePayment from "@/models/BillingPurchasePayment";
import BillingStockLedger from "@/models/BillingStockLedger";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let session: mongoose.ClientSession | null = null;

  try {
    await connectDB();

    const admin = await getAuthUser("admin-token");

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return NextResponse.json(
        { success: false, message: "Unauthorized admin access." },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid purchase ID." },
        { status: 400 }
      );
    }

    session = await mongoose.startSession();

    let responseData: {
      purchaseId: string;
      purchaseNumber: string;
    } | null = null;

    await session.withTransaction(async () => {
      const purchase = await BillingPurchase.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!purchase) {
        throw new Error("Purchase bill not found.");
      }

      if (purchase.purchaseStatus !== "DRAFT") {
        throw new Error(
          "Only DRAFT purchase bills can be permanently deleted. Received bills must be cancelled and reversed."
        );
      }

      // Safety checks: a draft must not have payments or ledger entries.
      const [paymentCount, stockEntryCount, supplierEntryCount] =
        await Promise.all([
          BillingPurchasePayment.countDocuments({
            purchaseId: purchase._id,
          }).session(session),

          BillingStockLedger.countDocuments({
            referenceModel: "BillingPurchase",
            referenceId: purchase._id,
          }).session(session),

          BillingSupplierLedger.countDocuments({
            referenceModel: "BillingPurchase",
            referenceId: purchase._id,
          }).session(session),
        ]);

      if (paymentCount || stockEntryCount || supplierEntryCount) {
        throw new Error(
          "This draft has related payment or ledger records. It cannot be safely deleted."
        );
      }

      await BillingPurchase.deleteOne({
        _id: purchase._id,
        ownerId: admin.id,
        purchaseStatus: "DRAFT",
      }).session(session);

      responseData = {
        purchaseId: String(purchase._id),
        purchaseNumber: purchase.purchaseNumber,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Draft purchase bill permanently deleted.",
      data: responseData,
    });
  } catch (error) {
    console.error("[PURCHASE DRAFT DELETE]", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unable to delete purchase bill.",
      },
      { status: 400 }
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
