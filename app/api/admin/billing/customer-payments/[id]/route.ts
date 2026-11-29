
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingCustomer from "@/models/BillingCustomer";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCustomerPayment from "@/models/BillingCustomerPayment";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function authorizeAdmin() {
  const admin = await getAuthUser("admin-token");

  if (
    !admin?.id ||
    admin.role !== "admin" ||
    !mongoose.Types.ObjectId.isValid(admin.id)
  ) {
    return null;
  }

  return admin;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid payment ID.", null, 400);
    }

    let body: {
      action?: string;
      reason?: string;
      invoiceId?: string;
      amount?: number;
    };

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    const action = String(body.action || "").trim().toUpperCase();

    if (!["CANCEL", "UNALLOCATE"].includes(action)) {
      return respond(
        false,
        "Action must be CANCEL or UNALLOCATE.",
        null,
        400
      );
    }

    const reason = String(body.reason || "").trim();

    if (action === "CANCEL" && reason.length < 5) {
      return respond(
        false,
        "Cancellation reason must be at least 5 characters.",
        null,
        400
      );
    }

    session = await mongoose.startSession();

    let result: any = null;

    await session.withTransaction(async () => {
      const payment = await BillingCustomerPayment.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!payment) {
        throw new Error("PAYMENT_NOT_FOUND");
      }

      if (payment.status !== "POSTED") {
        throw new Error("PAYMENT_NOT_POSTED");
      }

      const customer = await BillingCustomer.findOne({
        _id: payment.customerId,
        ownerId: admin.id,
        businessProfileId: payment.businessProfileId,
      }).session(session);

      if (!customer) {
        throw new Error("CUSTOMER_NOT_FOUND");
      }

      // PARTIAL ALLOCATION REMOVAL
      // Received money remains with the customer as advance.
      if (action === "UNALLOCATE") {
        const invoiceId = String(body.invoiceId || "").trim();
        const amount = roundMoney(Number(body.amount));

        if (
          !mongoose.Types.ObjectId.isValid(invoiceId) ||
          !Number.isFinite(amount) ||
          amount <= 0
        ) {
          throw new Error("INVALID_UNALLOCATION");
        }

        const allocation = payment.allocations.find(
          (item: any) => String(item.invoiceId) === invoiceId
        );

        if (!allocation) {
          throw new Error("ALLOCATION_NOT_FOUND");
        }

        if (amount > roundMoney(Number(allocation.amount))) {
          throw new Error("UNALLOCATION_EXCEEDS_AMOUNT");
        }

        const invoice = await BillingInvoice.findOne({
          _id: invoiceId,
          ownerId: admin.id,
          businessProfileId: payment.businessProfileId,
          customerId: payment.customerId,
          status: "ISSUED",
        }).session(session);

        if (!invoice) {
          throw new Error("INVOICE_NOT_FOUND");
        }

        const currentAmountPaid = roundMoney(
          Number(invoice.amountPaid || 0)
        );

        if (currentAmountPaid < amount) {
          throw new Error("INVALID_INVOICE_PAID_AMOUNT");
        }

        invoice.amountPaid = roundMoney(
          currentAmountPaid - amount
        );

        invoice.balanceDue = roundMoney(
          Number(invoice.balanceDue || 0) + amount
        );

        invoice.paymentStatus =
          invoice.balanceDue <= 0
            ? "PAID"
            : invoice.amountPaid > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session });

        const remainingAllocation = roundMoney(
          Number(allocation.amount) - amount
        );

        if (remainingAllocation <= 0) {
          payment.allocations = payment.allocations.filter(
            (item: any) => String(item.invoiceId) !== invoiceId
          ) as any;
        } else {
          allocation.amount = remainingAllocation;
        }

        payment.allocatedAmount = roundMoney(
          Number(payment.allocatedAmount || 0) - amount
        );

        payment.advanceAmount = roundMoney(
          Number(payment.advanceAmount || 0) + amount
        );

        await payment.save({ session });

        result = {
          action: "UNALLOCATE",
          paymentNumber: payment.paymentNumber,
          invoiceNumber: invoice.invoiceNumber,
          unallocatedAmount: amount,
          newAdvanceAmount: payment.advanceAmount,
          invoice: {
            amountPaid: invoice.amountPaid,
            balanceDue: invoice.balanceDue,
            paymentStatus: invoice.paymentStatus,
          },
        };

        return;
      }

      // FULL PAYMENT CANCELLATION
      const allocationTotal = roundMoney(
        payment.allocations.reduce(
          (total: number, item: any) =>
            total + Number(item.amount || 0),
          0
        )
      );

      if (
        allocationTotal !==
        roundMoney(Number(payment.allocatedAmount || 0))
      ) {
        throw new Error("ALLOCATION_TOTAL_MISMATCH");
      }

      // Confirm original payment ledger entry exists.
      const originalLedgerEntry =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: payment.businessProfileId,
          customerId: payment.customerId,
          referenceModel: "BillingCustomerPayment",
          referenceId: payment._id,
          transactionType: "PAYMENT",
        }).session(session);

      if (!originalLedgerEntry) {
        throw new Error("PAYMENT_LEDGER_NOT_FOUND");
      }

      if (
        roundMoney(Number(originalLedgerEntry.creditAmount || 0)) !==
        roundMoney(Number(payment.amount))
      ) {
        throw new Error("PAYMENT_LEDGER_AMOUNT_MISMATCH");
      }

      // Prevent duplicate reversal.
      const existingReversal =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: payment.businessProfileId,
          customerId: payment.customerId,
          referenceModel: "BillingCustomerPayment",
          referenceId: payment._id,
          transactionType: "ADJUSTMENT",
        }).session(session);

      if (existingReversal) {
        throw new Error("PAYMENT_ALREADY_REVERSED");
      }

      // Restore every invoice allocation.
      for (const allocation of payment.allocations as any[]) {
        const allocatedAmount = roundMoney(
          Number(allocation.amount)
        );

        const invoice = await BillingInvoice.findOne({
          _id: allocation.invoiceId,
          ownerId: admin.id,
          businessProfileId: payment.businessProfileId,
          customerId: payment.customerId,
          status: "ISSUED",
        }).session(session);

        if (!invoice) {
          throw new Error("INVOICE_NOT_FOUND");
        }

        const currentAmountPaid = roundMoney(
          Number(invoice.amountPaid || 0)
        );

        if (currentAmountPaid < allocatedAmount) {
          throw new Error("INVALID_INVOICE_PAID_AMOUNT");
        }

        invoice.amountPaid = roundMoney(
          currentAmountPaid - allocatedAmount
        );

        invoice.balanceDue = roundMoney(
          Number(invoice.balanceDue || 0) + allocatedAmount
        );

        invoice.paymentStatus =
          invoice.balanceDue <= 0
            ? "PAID"
            : invoice.amountPaid > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session });
      }

      // Calculate customer balance before reversal.
      const openingLedgerEntry =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: payment.businessProfileId,
          customerId: customer._id,
          transactionType: "OPENING_BALANCE",
        }).session(session);

      const openingBalance = openingLedgerEntry
        ? 0
        : Number(customer.openingBalance || 0) *
          (customer.balanceType === "PAYABLE" ? -1 : 1);

      const ledgerEntries = await BillingCustomerLedger.find({
        ownerId: admin.id,
        businessProfileId: payment.businessProfileId,
        customerId: customer._id,
      }).session(session);

      const currentBalance = roundMoney(
        openingBalance +
          ledgerEntries.reduce(
            (total: number, entry: any) =>
              total +
              Number(entry.debitAmount || 0) -
              Number(entry.creditAmount || 0),
            0
          )
      );

      const paymentAmount = roundMoney(Number(payment.amount));

      const balanceAfter = roundMoney(
        currentBalance + paymentAmount
      );

      // Reverse original PAYMENT credit with an ADJUSTMENT debit.
      await BillingCustomerLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: payment.businessProfileId,
            customerId: customer._id,
            transactionType: "ADJUSTMENT",
            entrySide: "DEBIT",
            referenceModel: "BillingCustomerPayment",
            referenceId: payment._id,
            referenceNumber: payment.paymentNumber,
            debitAmount: paymentAmount,
            creditAmount: 0,
            balanceAfter,
            transactionDate: new Date(),
            paymentMode: payment.paymentMode,
            notes: `Payment cancellation reversal: ${reason}`,
          },
        ],
        { session }
      );

      payment.status = "CANCELLED";
      payment.cancellationReason = reason;

      await payment.save({ session });

      result = {
        action: "CANCEL",
        paymentNumber: payment.paymentNumber,
        cancelledAmount: paymentAmount,
        customerBalance: balanceAfter,
        restoredInvoices: payment.allocations.map((item: any) => ({
          invoiceId: item.invoiceId,
          invoiceNumber: item.invoiceNumber,
          restoredAmount: item.amount,
        })),
        status: payment.status,
      };
    });

    return respond(
      true,
      action === "CANCEL"
        ? "Customer payment cancelled and ledger reversed successfully."
        : "Invoice allocation removed and amount converted to customer advance.",
      result
    );
  } catch (error: any) {
    console.error("CUSTOMER PAYMENT ACTION ERROR:", error);

    const message = String(error?.message || "");

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      PAYMENT_NOT_FOUND: {
        message: "Customer payment not found.",
        status: 404,
      },
      PAYMENT_NOT_POSTED: {
        message: "Only posted payments can be modified or cancelled.",
        status: 400,
      },
      CUSTOMER_NOT_FOUND: {
        message: "Customer not found.",
        status: 404,
      },
      INVALID_UNALLOCATION: {
        message: "Enter a valid invoice ID and allocation amount.",
        status: 400,
      },
      ALLOCATION_NOT_FOUND: {
        message: "This payment has no allocation for the selected invoice.",
        status: 404,
      },
      UNALLOCATION_EXCEEDS_AMOUNT: {
        message: "Removal amount exceeds the existing allocation.",
        status: 400,
      },
      INVOICE_NOT_FOUND: {
        message: "An allocated invoice was not found or is not issued.",
        status: 404,
      },
      INVALID_INVOICE_PAID_AMOUNT: {
        message: "Invoice paid amount is inconsistent. Manual review required.",
        status: 409,
      },
      ALLOCATION_TOTAL_MISMATCH: {
        message: "Payment allocation totals do not match. Manual review required.",
        status: 409,
      },
      PAYMENT_LEDGER_NOT_FOUND: {
        message: "Original payment ledger entry is missing. Cancellation blocked.",
        status: 409,
      },
      PAYMENT_LEDGER_AMOUNT_MISMATCH: {
        message: "Payment and ledger amounts do not match. Cancellation blocked.",
        status: 409,
      },
      PAYMENT_ALREADY_REVERSED: {
        message: "A reversal entry already exists for this payment.",
        status: 409,
      },
    };

    if (errors[message]) {
      return respond(
        false,
        errors[message].message,
        null,
        errors[message].status
      );
    }

    return respond(
      false,
      "Failed to process customer payment action.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
