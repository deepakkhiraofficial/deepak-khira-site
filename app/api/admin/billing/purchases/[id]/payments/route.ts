
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingSupplier from "@/models/BillingSupplier";
import BillingPurchasePayment from "@/models/BillingPurchasePayment";
import BillingPurchasePaymentCounter from "@/models/BillingPurchasePaymentCounter";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getFinancialYear(date: Date) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();

  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;

  return `${startYear}-${endYear}`;
}

function getPaymentNumber(sequence: number, financialYear: string) {
  return `PAY-${financialYear}-${String(sequence).padStart(4, "0")}`;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();

    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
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

    const purchase = await BillingPurchase.findOne({
      _id: id,
      ownerId: admin.id,
    });

    if (!purchase) {
      return NextResponse.json(
        { success: false, message: "Purchase not found." },
        { status: 404 }
      );
    }

    const payments = await BillingPurchasePayment.find({
      purchaseId: purchase._id,
      ownerId: admin.id,
      isCancelled: false,
    }).sort({ paymentDate: -1, createdAt: -1 });

    return NextResponse.json({
      success: true,
      message: "Purchase payments fetched successfully.",
      data: {
        payments,
        amountPaid: purchase.amountPaid,
        balanceDue: purchase.balanceDue,
        paymentStatus: purchase.paymentStatus,
      },
    });
  } catch (error) {
    console.error("GET PURCHASE PAYMENTS ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch purchase payments." },
      { status: 500 }
    );
  }
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) {
    let session: mongoose.ClientSession | null = null;
  
    try {
      // 1. First connect MongoDB
      await connectDB();
  
      // 2. Then authenticate admin
      const admin = await getAuthUser("admin-token");
  
      if (!admin || admin.role !== "admin") {
        return NextResponse.json(
          {
            success: false,
            message: "Unauthorized access.",
          },
          { status: 401 }
        );
      }
  
      // 3. Start session only after DB connection
      session = await mongoose.startSession();
  
      const { id } = await params;
  
      // Aapka existing POST function code yahan se continue hoga
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid purchase ID." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const amount = Number(body.amount);
    const paymentMode = String(body.paymentMode || "").toUpperCase();

    const allowedModes = ["CASH", "UPI", "BANK", "CHEQUE", "OTHER"];

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { success: false, message: "Enter a valid payment amount." },
        { status: 400 }
      );
    }

    if (!allowedModes.includes(paymentMode)) {
      return NextResponse.json(
        { success: false, message: "Invalid payment mode." },
        { status: 400 }
      );
    }

    const paymentDate = body.paymentDate
      ? new Date(body.paymentDate)
      : new Date();

    if (Number.isNaN(paymentDate.getTime())) {
      return NextResponse.json(
        { success: false, message: "Invalid payment date." },
        { status: 400 }
      );
    }

    const transactionResult: {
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

      if (purchase.purchaseStatus !== "RECEIVED") {
        throw new Error("PURCHASE_NOT_RECEIVED");
      }

      const supplier = await BillingSupplier.findOne({
        _id: purchase.supplierId,
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
      }).session(session);

      if (!supplier) {
        throw new Error("SUPPLIER_NOT_FOUND");
      }

      const currentBalanceDue = roundMoney(
        Number(purchase.balanceDue || 0)
      );

      if (currentBalanceDue <= 0) {
        throw new Error("NO_BALANCE_DUE");
      }

      if (roundMoney(amount) > currentBalanceDue) {
        throw new Error("PAYMENT_EXCEEDS_BALANCE");
      }

      const financialYear = getFinancialYear(paymentDate);

      const counter = await BillingPurchasePaymentCounter.findOneAndUpdate(
        {
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          financialYear,
        },
        {
          $inc: { sequence: 1 },
          $setOnInsert: {
            ownerId: admin.id,
            businessProfileId: purchase.businessProfileId,
            financialYear,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          session,
        }
      );

      if (!counter) {
        throw new Error("PAYMENT_COUNTER_FAILED");
      }

      const paymentNumber = getPaymentNumber(
        counter.sequence,
        financialYear
      );

      // Opening balance is stored on the supplier.
      // If an opening ledger entry already exists, do not count it twice.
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

      const existingLedgerEntries = await BillingSupplierLedger.find({
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
        supplierId: supplier._id,
      }).session(session);

      let supplierBalance = roundMoney(
        openingBalance +
          existingLedgerEntries.reduce(
            (total, entry) =>
              total +
              Number(entry.creditAmount || 0) -
              Number(entry.debitAmount || 0),
            0
          )
      );

      // Ensure the received purchase has a supplier liability entry.
      // This also supports purchases received before the supplier ledger
      // was added to the Receive API.
      const existingPurchaseEntry =
        await BillingSupplierLedger.findOne({
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          supplierId: supplier._id,
          referenceModel: "BillingPurchase",
          referenceId: purchase._id,
          transactionType: "PURCHASE",
        }).session(session);

      if (!existingPurchaseEntry) {
        supplierBalance = roundMoney(
          supplierBalance + Number(purchase.grandTotal || 0)
        );

        await BillingSupplierLedger.create(
          [
            {
              ownerId: admin.id,
              businessProfileId: purchase.businessProfileId,
              supplierId: supplier._id,
              transactionType: "PURCHASE",
              entrySide: "CREDIT",
              referenceModel: "BillingPurchase",
              referenceId: purchase._id,
              referenceNumber: purchase.purchaseNumber,
              debitAmount: 0,
              creditAmount: Number(purchase.grandTotal || 0),
              balanceAfter: supplierBalance,
              transactionDate: purchase.receivedAt || purchase.purchaseDate,
              notes: `Purchase bill ${purchase.purchaseNumber}`,
            },
          ],
          { session }
        );
      }

      const newAmountPaid = roundMoney(
        Number(purchase.amountPaid || 0) + amount
      );

      const newBalanceDue = roundMoney(
        Number(purchase.grandTotal || 0) - newAmountPaid
      );

      const paymentStatus =
        newBalanceDue <= 0
          ? "PAID"
          : newAmountPaid > 0
          ? "PARTIAL"
          : "UNPAID";

      supplierBalance = roundMoney(supplierBalance - amount);

      const [payment] = await BillingPurchasePayment.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: purchase.businessProfileId,
            supplierId: supplier._id,
            purchaseId: purchase._id,
            paymentNumber,
            amount,
            paymentDate,
            paymentMode,
            transactionReference: body.transactionReference || "",
            notes: body.notes || "",
            isCancelled: false,
          },
        ],
        { session }
      );

      await BillingSupplierLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: purchase.businessProfileId,
            supplierId: supplier._id,
            transactionType: "PAYMENT",
            entrySide: "DEBIT",
            referenceModel: "BillingPurchasePayment",
            referenceId: payment._id,
            referenceNumber: paymentNumber,
            debitAmount: amount,
            creditAmount: 0,
            balanceAfter: supplierBalance,
            transactionDate: paymentDate,
            paymentMode,
            notes: `Payment against ${purchase.purchaseNumber}`,
          },
        ],
        { session }
      );

      purchase.amountPaid = newAmountPaid;
      purchase.balanceDue = newBalanceDue;
      purchase.paymentStatus = paymentStatus;

      await purchase.save({ session });

      transactionResult.payment = payment;
      transactionResult.purchase = purchase;
      transactionResult.supplierBalance = supplierBalance;
    });

    return NextResponse.json({
      success: true,
      message: "Supplier payment recorded successfully.",
      data: {
        payment: transactionResult.payment,
        purchase: {
          _id: transactionResult.purchase._id,
          purchaseNumber: transactionResult.purchase.purchaseNumber,
          grandTotal: transactionResult.purchase.grandTotal,
          amountPaid: transactionResult.purchase.amountPaid,
          balanceDue: transactionResult.purchase.balanceDue,
          paymentStatus: transactionResult.purchase.paymentStatus,
        },
        supplierBalance: transactionResult.supplierBalance,
      },
    });
  } catch (error: any) {
    console.error("CREATE PURCHASE PAYMENT ERROR:", error);

    const errors: Record<string, { message: string; status: number }> = {
      PURCHASE_NOT_FOUND: {
        message: "Purchase not found.",
        status: 404,
      },
      PURCHASE_NOT_RECEIVED: {
        message: "Only received purchases can accept payments.",
        status: 400,
      },
      SUPPLIER_NOT_FOUND: {
        message: "Supplier not found.",
        status: 404,
      },
      NO_BALANCE_DUE: {
        message: "This purchase has no balance due.",
        status: 400,
      },
      PAYMENT_EXCEEDS_BALANCE: {
        message: "Payment cannot exceed the remaining balance.",
        status: 400,
      },
      PAYMENT_COUNTER_FAILED: {
        message: "Could not generate payment number.",
        status: 500,
      },
    };

    const knownError = errors[error?.message];

    return NextResponse.json(
      {
        success: false,
        message: knownError?.message || "Failed to record supplier payment.",
      },
      { status: knownError?.status || 500 }
    );
} finally {
    if (session) {
      await session.endSession();
    }
  }
}