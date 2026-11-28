
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingPurchaseReturn from "@/models/BillingPurchaseReturn";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";
import BillingSupplier from "@/models/BillingSupplier";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";

const round2 = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(req: NextRequest, { params }: RouteContext) {
  const admin = await getAuthUser("admin-token");

  if (!admin || admin.role !== "admin") {
    return NextResponse.json(
      { success: false, message: "Unauthorized access." },
      { status: 401 }
    );
  }

  const { id } = await params;

  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { success: false, message: "Invalid Purchase Return ID." },
      { status: 400 }
    );
  }

  let body: { cancellationReason?: string };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const cancellationReason = body.cancellationReason?.trim();

  if (!cancellationReason || cancellationReason.length < 5) {
    return NextResponse.json(
      {
        success: false,
        message: "Cancellation reason must be at least 5 characters.",
      },
      { status: 400 }
    );
  }

  await connectDB();

  const session = await mongoose.startSession();

  let cancelledReturn: any = null;

  try {
    await session.withTransaction(async () => {
      // 1. Find the completed return.
      const purchaseReturn = await BillingPurchaseReturn.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!purchaseReturn) {
        throw new Error("RETURN_NOT_FOUND");
      }

      if (purchaseReturn.returnStatus !== "COMPLETED") {
        throw new Error("RETURN_ALREADY_CANCELLED");
      }

      // 2. Lock the original purchase to serialize return operations.
      const purchase = await BillingPurchase.findOneAndUpdate(
        {
          _id: purchaseReturn.purchaseId,
          ownerId: admin.id,
          businessProfileId: purchaseReturn.businessProfileId,
          purchaseStatus: "RECEIVED",
        },
        {
          $inc: { returnVersion: 1 },
        },
        {
          new: true,
          session,
        }
      );

      if (!purchase) {
        throw new Error("PURCHASE_NOT_FOUND");
      }

      // 3. Verify supplier.
      const supplier = await BillingSupplier.findOne({
        _id: purchaseReturn.supplierId,
        ownerId: admin.id,
        businessProfileId: purchaseReturn.businessProfileId,
      }).session(session);

      if (!supplier) {
        throw new Error("SUPPLIER_NOT_FOUND");
      }

      // 4. Group returned quantities by product.
      const stockByProduct = new Map<
        string,
        {
          productId: mongoose.Types.ObjectId;
          quantity: number;
          unit: string;
          productName: string;
        }
      >();

      for (const item of purchaseReturn.items as any[]) {
        const key = item.productId.toString();
        const existing = stockByProduct.get(key);

        if (existing) {
          existing.quantity = round2(
            existing.quantity + Number(item.quantity)
          );
        } else {
          stockByProduct.set(key, {
            productId: item.productId,
            quantity: Number(item.quantity),
            unit: item.unit || "PCS",
            productName: item.productName,
          });
        }
      }

      // 5. Restore stock and create reversal stock ledger entries.
      for (const stockItem of stockByProduct.values()) {
        const product = await BillingProduct.findOne({
          _id: stockItem.productId,
          ownerId: admin.id,
          businessProfileId: purchaseReturn.businessProfileId,
          productType: "GOODS",
        }).session(session);

        if (!product) {
          throw new Error(`PRODUCT_NOT_FOUND:${stockItem.productName}`);
        }

        const currentStock =
          typeof product.currentStock === "number"
            ? product.currentStock
            : Number(product.openingStock || 0);

        product.currentStock = round2(
          currentStock + stockItem.quantity
        );

        await product.save({ session });

        await BillingStockLedger.create(
          [
            {
              ownerId: admin.id,
              businessProfileId: purchaseReturn.businessProfileId,
              productId: stockItem.productId,
              movementType: "ADJUSTMENT_IN",
              referenceModel: "BillingPurchaseReturn",
              referenceId: purchaseReturn._id,
              referenceNumber: purchaseReturn.returnNumber,
              quantityIn: stockItem.quantity,
              quantityOut: 0,
              balanceAfter: product.currentStock,
              unit: stockItem.unit,
              movementDate: new Date(),
              notes: `Cancellation reversal of purchase return ${purchaseReturn.returnNumber}`,
            },
          ],
          { session }
        );
      }

      // 6. Calculate supplier ledger balance before reversal.
      const openingLedger = await BillingSupplierLedger.findOne({
        ownerId: admin.id,
        businessProfileId: purchaseReturn.businessProfileId,
        supplierId: supplier._id,
        transactionType: "OPENING_BALANCE",
      })
        .session(session)
        .lean();

      const ledgerTotals = await BillingSupplierLedger.aggregate([
        {
          $match: {
            ownerId: new mongoose.Types.ObjectId(admin.id),
            businessProfileId: purchaseReturn.businessProfileId,
            supplierId: supplier._id,
          },
        },
        {
          $group: {
            _id: null,
            totalDebit: { $sum: "$debitAmount" },
            totalCredit: { $sum: "$creditAmount" },
          },
        },
      ]).session(session);

      const totalDebit = Number(ledgerTotals[0]?.totalDebit || 0);
      const totalCredit = Number(ledgerTotals[0]?.totalCredit || 0);

      let openingContribution = 0;

      if (!openingLedger) {
        const openingBalance = Number(supplier.openingBalance || 0);

        openingContribution =
          supplier.balanceType === "ADVANCE"
            ? -openingBalance
            : openingBalance;
      }

      const balanceBeforeReversal = round2(
        openingContribution + totalCredit - totalDebit
      );

      const returnAmount = Number(purchaseReturn.grandTotal || 0);

      const balanceAfterReversal = round2(
        balanceBeforeReversal + returnAmount
      );

      // 7. Create supplier ledger CREDIT reversal.
      await BillingSupplierLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: purchaseReturn.businessProfileId,
            supplierId: supplier._id,
            transactionType: "ADJUSTMENT",
            entrySide: "CREDIT",
            referenceModel: "BillingPurchaseReturn",
            referenceId: purchaseReturn._id,
            referenceNumber: purchaseReturn.returnNumber,
            debitAmount: 0,
            creditAmount: returnAmount,
            balanceAfter: balanceAfterReversal,
            transactionDate: new Date(),
            notes: `Cancellation reversal of purchase return ${purchaseReturn.returnNumber}`,
          },
        ],
        { session }
      );

      // 8. Reverse purchase returnedTotal.
      const oldReturnedTotal = Number(purchase.returnedTotal || 0);

      if (oldReturnedTotal + 0.01 < returnAmount) {
        throw new Error("PURCHASE_RETURN_TOTAL_MISMATCH");
      }

      const newReturnedTotal = round2(
        Math.max(0, oldReturnedTotal - returnAmount)
      );

      purchase.returnedTotal = newReturnedTotal;

      purchase.balanceDue = Math.max(
        0,
        round2(
          Number(purchase.grandTotal) -
            Number(purchase.amountPaid || 0) -
            newReturnedTotal
        )
      );

      await purchase.save({ session });

      // 9. Mark return as cancelled.
      purchaseReturn.returnStatus = "CANCELLED";
      purchaseReturn.cancellationReason = cancellationReason;

      await purchaseReturn.save({ session });

      cancelledReturn = {
        _id: purchaseReturn._id,
        returnNumber: purchaseReturn.returnNumber,
        returnStatus: purchaseReturn.returnStatus,
        grandTotal: returnAmount,
        returnedTotal: newReturnedTotal,
        purchaseBalanceDue: purchase.balanceDue,
        supplierBalanceAfter: balanceAfterReversal,
        cancellationReason,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Purchase Return cancelled successfully.",
      data: cancelledReturn,
    });
  } catch (error: any) {
    console.error("PURCHASE_RETURN_CANCEL_ERROR:", error);

    const message = String(error?.message || "");

    const errors: Record<string, { message: string; status: number }> = {
      RETURN_NOT_FOUND: {
        message: "Purchase Return not found.",
        status: 404,
      },
      RETURN_ALREADY_CANCELLED: {
        message: "This Purchase Return is already cancelled.",
        status: 400,
      },
      PURCHASE_NOT_FOUND: {
        message: "Original Purchase not found or is not received.",
        status: 404,
      },
      SUPPLIER_NOT_FOUND: {
        message: "Supplier not found.",
        status: 404,
      },
      PURCHASE_RETURN_TOTAL_MISMATCH: {
        message: "Purchase returned total does not match this return.",
        status: 409,
      },
    };

    if (errors[message]) {
      return NextResponse.json(
        {
          success: false,
          message: errors[message].message,
        },
        { status: errors[message].status }
      );
    }

    if (message.startsWith("PRODUCT_NOT_FOUND:")) {
      return NextResponse.json(
        {
          success: false,
          message: message.replace("PRODUCT_NOT_FOUND:", ""),
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to cancel Purchase Return.",
        error:
          process.env.NODE_ENV === "development"
            ? message
            : undefined,
      },
      { status: 500 }
    );
  } finally {
    await session.endSession();
  }
}
