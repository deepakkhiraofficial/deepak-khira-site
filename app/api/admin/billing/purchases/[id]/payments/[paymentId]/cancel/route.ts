
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingPurchasePayment from "@/models/BillingPurchasePayment";
import BillingSupplier from "@/models/BillingSupplier";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function POST(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ id: string; paymentId: string }>;
  }
) {
  let session: mongoose.ClientSession | null = null;

  try {
    await connectDB();

    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
        { status: 401 }
      );
    }

    session = await mongoose.startSession();

    const { id, paymentId } = await params;

    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(paymentId)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid purchase or payment ID." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const cancellationReason = String(
      body.cancellationReason || ""
    ).trim();

    if (cancellationReason.length < 5) {
      return NextResponse.json(
        {
          success: false,
          message: "Cancellation reason must be at least 5 characters.",
        },
        { status: 400 }
      );
    }

    const result: {
      payment: any;
      purchase: any;
      supplierBalance: number;
    } = {
      payment: null,
      purchase: null,
      supplierBalance: 0,
    };

    await session.withTransaction(async () => {
      const purchase = await BillingPurchase.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!purchase) {
        throw new Error("PURCHASE_NOT_FOUND");
      }

      const payment = await BillingPurchasePayment.findOne({
        _id: paymentId,
        purchaseId: purchase._id,
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
      }).session(session);

      if (!payment) {
        throw new Error("PAYMENT_NOT_FOUND");
      }

      if (payment.isCancelled) {
        throw new Error("PAYMENT_ALREADY_CANCELLED");
      }

      const supplier = await BillingSupplier.findOne({
        _id: payment.supplierId,
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
      }).session(session);

      if (!supplier) {
        throw new Error("SUPPLIER_NOT_FOUND");
      }

      const paymentAmount = roundMoney(Number(payment.amount || 0));
      const currentPaid = roundMoney(Number(purchase.amountPaid || 0));

      if (paymentAmount <= 0 || currentPaid < paymentAmount) {
        throw new Error("INVALID_PAYMENT_BALANCE");
      }

      // Check that a reversal has not already been created.
      const existingReversal = await BillingSupplierLedger.findOne({
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
        supplierId: supplier._id,
        referenceModel: "BillingPurchasePayment",
        referenceId: payment._id,
        transactionType: "ADJUSTMENT",
      }).session(session);

      if (existingReversal) {
        throw new Error("REVERSAL_ALREADY_EXISTS");
      }

      // Calculate supplier balance before reversal.
      const openingLedgerEntry = await BillingSupplierLedger.findOne({
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
        supplierId: supplier._id,
        transactionType: "OPENING_BALANCE",
      }).session(session);

      const openingBalance = openingLedgerEntry
        ? 0
        : Number(supplier.openingBalance || 0) *
          (supplier.balanceType === "ADVANCE" ? -1 : 1);

      const ledgerTotals = await BillingSupplierLedger.aggregate([
        {
          $match: {
            ownerId: new mongoose.Types.ObjectId(admin.id),
            businessProfileId: purchase.businessProfileId,
            supplierId: supplier._id,
          },
        },
        {
          $group: {
            _id: null,
            debit: { $sum: "$debitAmount" },
            credit: { $sum: "$creditAmount" },
          },
        },
      ]).session(session);

      const supplierBalance = roundMoney(
        openingBalance +
          Number(ledgerTotals[0]?.credit || 0) -
          Number(ledgerTotals[0]?.debit || 0)
      );

      // Restore purchase outstanding balance.
      const newAmountPaid = roundMoney(
        currentPaid - paymentAmount
      );

      const newBalanceDue = roundMoney(
        Number(purchase.grandTotal || 0) - newAmountPaid
      );

      const newPaymentStatus =
        newBalanceDue <= 0
          ? "PAID"
          : newAmountPaid > 0
          ? "PARTIAL"
          : "UNPAID";

      // Mark original payment as cancelled; do not delete it.
      payment.isCancelled = true;
      payment.cancellationReason = cancellationReason;

      await payment.save({ session });

      // Reverse the original payment with a CREDIT entry.
      const newSupplierBalance = roundMoney(
        supplierBalance + paymentAmount
      );

      await BillingSupplierLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: purchase.businessProfileId,
            supplierId: supplier._id,
            transactionType: "ADJUSTMENT",
            entrySide: "CREDIT",
            referenceModel: "BillingPurchasePayment",
            referenceId: payment._id,
            referenceNumber: payment.paymentNumber,
            debitAmount: 0,
            creditAmount: paymentAmount,
            balanceAfter: newSupplierBalance,
            transactionDate: new Date(),
            paymentMode: payment.paymentMode,
            notes: `Payment reversal: ${cancellationReason}`,
          },
        ],
        { session }
      );

      purchase.amountPaid = newAmountPaid;
      purchase.balanceDue = newBalanceDue;
      purchase.paymentStatus = newPaymentStatus;

      await purchase.save({ session });

      result.payment = payment;
      result.purchase = purchase;
      result.supplierBalance = newSupplierBalance;
    });

    return NextResponse.json({
      success: true,
      message: "Payment cancelled and ledger reversal recorded successfully.",
      data: {
        payment: {
          _id: result.payment._id,
          paymentNumber: result.payment.paymentNumber,
          amount: result.payment.amount,
          isCancelled: result.payment.isCancelled,
          cancellationReason: result.payment.cancellationReason,
        },
        purchase: {
          _id: result.purchase._id,
          purchaseNumber: result.purchase.purchaseNumber,
          grandTotal: result.purchase.grandTotal,
          amountPaid: result.purchase.amountPaid,
          balanceDue: result.purchase.balanceDue,
          paymentStatus: result.purchase.paymentStatus,
        },
        supplierBalance: result.supplierBalance,
      },
    });
  } catch (error: any) {
    console.error("CANCEL PURCHASE PAYMENT ERROR:", error);

    const errors: Record<string, { message: string; status: number }> = {
      PURCHASE_NOT_FOUND: {
        message: "Purchase not found.",
        status: 404,
      },
      PAYMENT_NOT_FOUND: {
        message: "Payment not found.",
        status: 404,
      },
      PAYMENT_ALREADY_CANCELLED: {
        message: "This payment is already cancelled.",
        status: 409,
      },
      SUPPLIER_NOT_FOUND: {
        message: "Supplier not found.",
        status: 404,
      },
      INVALID_PAYMENT_BALANCE: {
        message: "Payment amount is inconsistent with purchase balance.",
        status: 409,
      },
      REVERSAL_ALREADY_EXISTS: {
        message: "A reversal entry already exists for this payment.",
        status: 409,
      },
    };

    const knownError = errors[error?.message];

    return NextResponse.json(
      {
        success: false,
        message: knownError?.message || "Failed to cancel payment.",
      },
      { status: knownError?.status || 500 }
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
