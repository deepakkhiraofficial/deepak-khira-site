
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingSupplier from "@/models/BillingSupplier";
import BillingPurchasePayment from "@/models/BillingPurchasePayment";
import BillingPurchasePaymentCounter from "@/models/BillingPurchasePaymentCounter";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";
import type { IBillingPurchasePayment } from "@/models/BillingPurchasePayment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PaymentMode = IBillingPurchasePayment["paymentMode"];

type TransactionResult = {
  payment: any;
  purchase: any;
  supplierBalance: number;
};

const ALLOWED_PAYMENT_MODES: readonly PaymentMode[] = [
  "CASH",
  "UPI",
  "BANK",
  "CHEQUE",
  "OTHER",
];

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getFinancialYear(date: Date): string {
  // Indian financial year: 1 April to 31 March.
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
  }).formatToParts(date);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);

  const startYear = month >= 4 ? year : year - 1;

  return `${startYear}-${startYear + 1}`;
}

function getPaymentNumber(sequence: number, financialYear: string): string {
  return `PAY-${financialYear}-${String(sequence).padStart(4, "0")}`;
}

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { success: false, message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    }
  );
}

function isValidObjectId(value: string): boolean {
  return mongoose.Types.ObjectId.isValid(value);
}

async function authenticateAdmin() {
  const admin = await getAuthUser("admin-token");

  if (!admin || admin.role !== "admin" || !isValidObjectId(admin.id)) {
    return null;
  }

  return admin;
}

// --------------------------------------------------
// GET: Fetch purchase payment history
// --------------------------------------------------

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await authenticateAdmin();

    if (!admin) {
      return jsonError("Unauthorized access.", 401);
    }

    const { id } = await params;

    if (!isValidObjectId(id)) {
      return jsonError("Invalid purchase ID.", 400);
    }

    await connectDB();

    const purchase = await BillingPurchase.findOne({
      _id: id,
      ownerId: admin.id,
    })
      .select(
        "_id businessProfileId supplierId purchaseNumber grandTotal returnedTotal amountPaid balanceDue paymentStatus purchaseStatus"
      )
      .lean();

    if (!purchase) {
      return jsonError("Purchase not found.", 404);
    }

    const payments = await BillingPurchasePayment.find({
      purchaseId: purchase._id,
      ownerId: admin.id,
      businessProfileId: purchase.businessProfileId,
      isCancelled: false,
    })
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();

    return NextResponse.json(
      {
        success: true,
        message: "Purchase payments fetched successfully.",
        data: {
          purchase: {
            _id: purchase._id,
            purchaseNumber: purchase.purchaseNumber,
            grandTotal: purchase.grandTotal,
            returnedTotal: purchase.returnedTotal,
            amountPaid: purchase.amountPaid,
            balanceDue: purchase.balanceDue,
            paymentStatus: purchase.paymentStatus,
            purchaseStatus: purchase.purchaseStatus,
          },
          payments,
          amountPaid: purchase.amountPaid,
          balanceDue: purchase.balanceDue,
          paymentStatus: purchase.paymentStatus,
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("GET PURCHASE PAYMENTS ERROR:", error);

    return jsonError("Failed to fetch purchase payments.", 500);
  }
}

// --------------------------------------------------
// POST: Record supplier payment
// --------------------------------------------------

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authenticateAdmin();

    if (!admin) {
      return jsonError("Unauthorized access.", 401);
    }

    const { id } = await params;

    if (!isValidObjectId(id)) {
      return jsonError("Invalid purchase ID.", 400);
    }

    // Parse request body safely.
    let body: Record<string, unknown>;

    try {
      const parsed = await request.json();

      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        return jsonError("Invalid request body.", 400);
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return jsonError("Invalid JSON request body.", 400);
    }

    // Validate amount. INR payments are stored to 2 decimal places.
    const amountInput =
      typeof body.amount === "number" || typeof body.amount === "string"
        ? String(body.amount).trim()
        : "";

    if (!/^\d+(\.\d{1,2})?$/.test(amountInput)) {
      return jsonError(
        "Enter a valid payment amount with up to 2 decimal places.",
        400
      );
    }

    const amount = Number(amountInput);

    if (!Number.isFinite(amount) || amount <= 0) {
      return jsonError("Payment amount must be greater than zero.", 400);
    }

    // Validate payment mode.
    const rawPaymentMode =
      typeof body.paymentMode === "string"
        ? body.paymentMode.trim().toUpperCase()
        : "";

    if (
      !ALLOWED_PAYMENT_MODES.includes(rawPaymentMode as PaymentMode)
    ) {
      return jsonError("Invalid payment mode.", 400);
    }

    const paymentMode = rawPaymentMode as PaymentMode;

    // Validate payment date.
    let paymentDate = new Date();

    if (body.paymentDate !== undefined && body.paymentDate !== null) {
      if (
        typeof body.paymentDate !== "string" ||
        !body.paymentDate.trim()
      ) {
        return jsonError("Invalid payment date.", 400);
      }

      paymentDate = new Date(body.paymentDate);
    }

    if (Number.isNaN(paymentDate.getTime())) {
      return jsonError("Invalid payment date.", 400);
    }

    // Validate optional text fields.
    const transactionReference =
      typeof body.transactionReference === "string"
        ? body.transactionReference.trim()
        : "";

    const notes =
      typeof body.notes === "string" ? body.notes.trim() : "";

    if (transactionReference.length > 100) {
      return jsonError(
        "Transaction reference cannot exceed 100 characters.",
        400
      );
    }

    if (notes.length > 1000) {
      return jsonError("Notes cannot exceed 1000 characters.", 400);
    }

    await connectDB();

    session = await mongoose.startSession();

    // The transaction result is assigned inside withTransaction.
    const transactionResult: TransactionResult = {
      payment: null,
      purchase: null,
      supplierBalance: 0,
    };

    await session.withTransaction(
      async () => {
        // 1. Fetch purchase under the authenticated owner.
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

        // 2. Verify supplier belongs to this owner and business.
        const supplier = await BillingSupplier.findOne({
          _id: purchase.supplierId,
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
        }).session(session);

        if (!supplier) {
          throw new Error("SUPPLIER_NOT_FOUND");
        }

        // 3. Calculate outstanding balance.
        // Returns must reduce the payable amount.
        const grandTotal = roundMoney(Number(purchase.grandTotal || 0));
        const returnedTotal = roundMoney(
          Number(purchase.returnedTotal || 0)
        );
        const alreadyPaid = roundMoney(
          Number(purchase.amountPaid || 0)
        );

        if (
          !Number.isFinite(grandTotal) ||
          !Number.isFinite(returnedTotal) ||
          !Number.isFinite(alreadyPaid) ||
          grandTotal < 0 ||
          returnedTotal < 0 ||
          alreadyPaid < 0
        ) {
          throw new Error("INVALID_PURCHASE_TOTALS");
        }

        const calculatedBalanceDue = Math.max(
          0,
          roundMoney(grandTotal - returnedTotal - alreadyPaid)
        );

        const storedBalanceDue = roundMoney(
          Number(purchase.balanceDue || 0)
        );

        console.log("PURCHASE BALANCE DEBUG:", {
          purchaseNumber: purchase.purchaseNumber,
          grandTotal: purchase.grandTotal,
          returnedTotal: purchase.returnedTotal,
          amountPaid: purchase.amountPaid,
          storedBalanceDue: purchase.balanceDue,
          calculatedBalanceDue,
        });

        // Prevent silently posting payments against inconsistent balances.
        if (Math.abs(storedBalanceDue - calculatedBalanceDue) > 0.01) {
          throw new Error("PURCHASE_BALANCE_MISMATCH");
        }

        if (calculatedBalanceDue <= 0) {
          throw new Error("NO_BALANCE_DUE");
        }

        if (amount > calculatedBalanceDue) {
          throw new Error("PAYMENT_EXCEEDS_BALANCE");
        }

        // 4. Generate a unique payment number for this financial year.
        const financialYear = getFinancialYear(paymentDate);

        const counter =
          await BillingPurchasePaymentCounter.findOneAndUpdate(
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
              new: true,
              session,
              runValidators: true,
            }
          );

        if (!counter || counter.sequence < 1) {
          throw new Error("PAYMENT_COUNTER_FAILED");
        }

        const paymentNumber = getPaymentNumber(
          counter.sequence,
          financialYear
        );

        // 5. Calculate supplier ledger balance from existing entries.
        const openingLedgerEntry = await BillingSupplierLedger.findOne({
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          supplierId: supplier._id,
          transactionType: "OPENING_BALANCE",
        }).session(session);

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
              totalDebit: { $sum: "$debitAmount" },
              totalCredit: { $sum: "$creditAmount" },
            },
          },
        ]).session(session);

        const totalDebit = Number(ledgerTotals[0]?.totalDebit || 0);
        const totalCredit = Number(ledgerTotals[0]?.totalCredit || 0);

        // Legacy compatibility: use supplier opening balance only when
        // an opening ledger entry does not already exist.
        let openingContribution = 0;

        if (!openingLedgerEntry) {
          const openingBalance = Number(supplier.openingBalance || 0);

          openingContribution =
            supplier.balanceType === "ADVANCE"
              ? -openingBalance
              : openingBalance;
        }

        let supplierBalance = roundMoney(
          openingContribution + totalCredit - totalDebit
        );

        // 6. Ensure purchase liability exists exactly once.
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
          const purchaseAmount = roundMoney(
            Number(purchase.grandTotal || 0)
          );

          supplierBalance = roundMoney(
            supplierBalance + purchaseAmount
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
                creditAmount: purchaseAmount,
                balanceAfter: supplierBalance,
                transactionDate:
                  purchase.receivedAt || purchase.purchaseDate,
                notes: `Purchase bill ${purchase.purchaseNumber}`,
              },
            ],
            { session }
          );
        }

        // 7. Calculate new purchase balances.
        const newAmountPaid = roundMoney(alreadyPaid + amount);

        const newBalanceDue = Math.max(
          0,
          roundMoney(grandTotal - returnedTotal - newAmountPaid)
        );

        const paymentStatus:
          | "PAID"
          | "PARTIAL"
          | "UNPAID" =
          newBalanceDue <= 0
            ? "PAID"
            : newAmountPaid > 0
              ? "PARTIAL"
              : "UNPAID";

        // 8. Create payment record.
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
              transactionReference,
              notes,
              isCancelled: false,
            },
          ],
          { session }
        );

        if (!payment) {
          throw new Error("PAYMENT_CREATION_FAILED");
        }

        // 9. Update supplier ledger balance.
        supplierBalance = roundMoney(supplierBalance - amount);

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
              notes:
                notes ||
                `Payment against ${purchase.purchaseNumber}`,
            },
          ],
          { session }
        );

        // 10. Update purchase financial summary.
        purchase.amountPaid = newAmountPaid;
        purchase.balanceDue = newBalanceDue;
        purchase.paymentStatus = paymentStatus;

        await purchase.save({ session });

        // 11. Prepare transaction response.
        transactionResult.payment = payment;
        transactionResult.purchase = purchase;
        transactionResult.supplierBalance = supplierBalance;
      },
      {
        readPreference: "primary",
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      }
    );

    if (
      !transactionResult.payment ||
      !transactionResult.purchase
    ) {
      throw new Error("PAYMENT_TRANSACTION_FAILED");
    }

    return NextResponse.json(
      {
        success: true,
        message: "Supplier payment recorded successfully.",
        data: {
          payment: transactionResult.payment,
          purchase: {
            _id: transactionResult.purchase._id,
            purchaseNumber: transactionResult.purchase.purchaseNumber,
            grandTotal: transactionResult.purchase.grandTotal,
            returnedTotal: transactionResult.purchase.returnedTotal,
            amountPaid: transactionResult.purchase.amountPaid,
            balanceDue: transactionResult.purchase.balanceDue,
            paymentStatus: transactionResult.purchase.paymentStatus,
          },
          supplierBalance: transactionResult.supplierBalance,
        },
      },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error: unknown) {
    console.error("CREATE PURCHASE PAYMENT ERROR:", error);

    const message =
      error instanceof Error ? error.message : "";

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
      INVALID_PURCHASE_TOTALS: {
        message: "Purchase financial data is invalid. Please verify the purchase.",
        status: 409,
      },
      PURCHASE_BALANCE_MISMATCH: {
        message:
          "Purchase balance is inconsistent. Please reconcile this purchase before recording payment.",
        status: 409,
      },
      PAYMENT_CREATION_FAILED: {
        message: "Could not create the payment record.",
        status: 500,
      },
      PAYMENT_TRANSACTION_FAILED: {
        message: "Payment transaction could not be completed.",
        status: 500,
      },
    };

    const knownError = errors[message];

    if (knownError) {
      return jsonError(knownError.message, knownError.status);
    }

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === 11000
    ) {
      return jsonError(
        "A duplicate payment or ledger reference was detected. Please refresh and verify the payment history.",
        409
      );
    }

    return jsonError("Failed to record supplier payment.", 500);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
