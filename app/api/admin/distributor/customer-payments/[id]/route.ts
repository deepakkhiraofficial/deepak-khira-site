
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import {
  requireAdminPermission,
  type AdminPermissionRequirement,
} from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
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

async function authorizeAdmin(
  permission: AdminPermissionRequirement
) {
  const admin = await requireAdminPermission(permission);

  if (
    !admin?.id ||
    admin.role !== "admin" ||
    !mongoose.Types.ObjectId.isValid(admin.id)
  ) {
    return null;
  }

  return admin;
}

async function validateBusinessProfile(
  businessProfileId: string,
  ownerId: string
) {
  if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
    return false;
  }

  const profile = await BusinessProfile.findOne({
    _id: businessProfileId,
    ownerId,
    isActive: true,
  }).select("_id");

  return Boolean(profile);
}

// ============================================================
// GET: PAYMENT DETAIL
// ============================================================

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await authorizeAdmin(
      "admin.distributor.customer-payments.view"
    );

    if (!admin) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid payment ID.", null, 400);
    }

    const businessProfileId =
      request.nextUrl.searchParams.get("businessProfileId") || "";

    if (
      !(await validateBusinessProfile(businessProfileId, admin.id))
    ) {
      return respond(
        false,
        "Invalid or inactive business profile.",
        null,
        400
      );
    }

    const payment = await BillingCustomerPayment.findOne({
      _id: id,
      ownerId: admin.id,
      businessProfileId,
    })
      .populate(
        "customerId",
        "customerName businessName phone alternatePhone email billingAddress"
      )
      .populate(
        "allocations.invoiceId",
        "invoiceNumber invoiceDate status grandTotal amountPaid balanceDue paymentStatus"
      )
      .lean();

    if (!payment) {
      return respond(false, "Customer payment not found.", null, 404);
    }

    const businessProfile = await BusinessProfile.findOne({
      _id: businessProfileId,
      ownerId: admin.id,
      isActive: true,
    })
      .select(
        "legalName tradeName registrationType gstin phone email website address city district state stateCode pincode country"
      )
      .lean();
    
    if (!businessProfile) {
      return respond(
        false,
        "Business profile details not found.",
        null,
        404
      );
    }

    const ledgerEntries = await BillingCustomerLedger.find({
      ownerId: admin.id,
      businessProfileId,
      customerId: payment.customerId?._id ?? payment.customerId,
      referenceModel: "BillingCustomerPayment",
      referenceId: payment._id,
    })
      .sort({ transactionDate: 1, createdAt: 1 })
      .lean();

    return respond(
      true,
      "Customer payment details fetched successfully.",
      {
        payment,
        ledgerEntries,
        businessProfile,
      }
    );
  } catch (error) {
    console.error("GET CUSTOMER PAYMENT DETAIL ERROR:", error);

    return respond(
      false,
      "Failed to fetch customer payment details.",
      null,
      500
    );
  }
}

// ============================================================
// PATCH: CANCEL PAYMENT
// ============================================================

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authorizeAdmin(
      "admin.distributor.customer-payments.manage"
    );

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
      businessProfileId?: string;
    };

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    const action = String(body.action || "").trim().toUpperCase();
    const reason = String(body.reason || "").trim();
    const businessProfileId = String(
      body.businessProfileId || ""
    ).trim();

    if (action !== "CANCEL") {
      return respond(
        false,
        "Only CANCEL action is supported.",
        null,
        400
      );
    }

    if (reason.length < 5 || reason.length > 500) {
      return respond(
        false,
        "Cancellation reason must be between 5 and 500 characters.",
        null,
        400
      );
    }

    if (
      !(await validateBusinessProfile(businessProfileId, admin.id))
    ) {
      return respond(
        false,
        "Invalid or inactive business profile.",
        null,
        400
      );
    }

    session = await mongoose.startSession();

    let result: {
      paymentNumber: string;
      cancelledAmount: number;
      customerBalance: number;
      restoredInvoices: Array<{
        invoiceId: mongoose.Types.ObjectId;
        invoiceNumber: string;
        restoredAmount: number;
        balanceDue: number;
        paymentStatus: string;
      }>;
      status: string;
    } | null = null;

    await session.withTransaction(async () => {
      const payment = await BillingCustomerPayment.findOne({
        _id: id,
        ownerId: admin.id,
        businessProfileId,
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
        businessProfileId,
      }).session(session);

      if (!customer) {
        throw new Error("CUSTOMER_NOT_FOUND");
      }

      const paymentAmount = roundMoney(Number(payment.amount));

      if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
        throw new Error("INVALID_PAYMENT_AMOUNT");
      }

      // Verify allocation totals before restoring invoices.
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

      const advanceAmount = roundMoney(
        Number(payment.advanceAmount || 0)
      );

      if (
        roundMoney(allocationTotal + advanceAmount) !== paymentAmount
      ) {
        throw new Error("PAYMENT_TOTAL_MISMATCH");
      }

      // Verify the original payment ledger entry.
      const originalLedgerEntry =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId,
          customerId: customer._id,
          referenceModel: "BillingCustomerPayment",
          referenceId: payment._id,
          transactionType: "PAYMENT",
          entrySide: "CREDIT",
        }).session(session);

      if (!originalLedgerEntry) {
        throw new Error("PAYMENT_LEDGER_NOT_FOUND");
      }

      if (
        roundMoney(Number(originalLedgerEntry.creditAmount || 0)) !==
        paymentAmount
      ) {
        throw new Error("PAYMENT_LEDGER_AMOUNT_MISMATCH");
      }

      // Prevent duplicate reversal.
      const existingReversal =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId,
          customerId: customer._id,
          referenceModel: "BillingCustomerPayment",
          referenceId: payment._id,
          transactionType: "ADJUSTMENT",
        }).session(session);

      if (existingReversal) {
        throw new Error("PAYMENT_ALREADY_REVERSED");
      }

      const restoredInvoices: Array<{
        invoiceId: mongoose.Types.ObjectId;
        invoiceNumber: string;
        restoredAmount: number;
        balanceDue: number;
        paymentStatus: string;
      }> = [];

      // Restore invoice allocations.
      for (const allocation of payment.allocations as any[]) {
        const allocatedAmount = roundMoney(
          Number(allocation.amount)
        );

        if (!Number.isFinite(allocatedAmount) || allocatedAmount <= 0) {
          throw new Error("INVALID_ALLOCATION_AMOUNT");
        }

        const invoice = await BillingInvoice.findOne({
          _id: allocation.invoiceId,
          ownerId: admin.id,
          businessProfileId,
          customerId: customer._id,
          status: "ISSUED",
        }).session(session);

        if (!invoice) {
          throw new Error("INVOICE_NOT_FOUND");
        }

        const currentAmountPaid = roundMoney(
          Number(invoice.amountPaid || 0)
        );

        const currentBalanceDue = roundMoney(
          Number(invoice.balanceDue || 0)
        );

        const grandTotal = roundMoney(
          Number(invoice.grandTotal || 0)
        );

        if (
          currentAmountPaid < allocatedAmount ||
          currentBalanceDue + allocatedAmount > grandTotal + 0.01
        ) {
          throw new Error("INVALID_INVOICE_PAID_AMOUNT");
        }

        invoice.amountPaid = roundMoney(
          currentAmountPaid - allocatedAmount
        );

        invoice.balanceDue = roundMoney(
          currentBalanceDue + allocatedAmount
        );

        invoice.paymentStatus =
          invoice.balanceDue <= 0
            ? "PAID"
            : invoice.amountPaid > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session });

        restoredInvoices.push({
          invoiceId: invoice._id,
          invoiceNumber: invoice.invoiceNumber,
          restoredAmount: allocatedAmount,
          balanceDue: invoice.balanceDue,
          paymentStatus: invoice.paymentStatus,
        });
      }

      // Calculate customer balance including opening balance.
      const openingLedgerEntry =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId,
          customerId: customer._id,
          transactionType: "OPENING_BALANCE",
        }).session(session);

      const openingBalance = openingLedgerEntry
        ? 0
        : Number(customer.openingBalance || 0) *
          (customer.balanceType === "PAYABLE" ? -1 : 1);

      const ledgerEntries = await BillingCustomerLedger.find({
        ownerId: admin.id,
        businessProfileId,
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

      // Reverse the original payment credit.
      const balanceAfter = roundMoney(
        currentBalance + paymentAmount
      );

      await BillingCustomerLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId,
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
        paymentNumber: payment.paymentNumber,
        cancelledAmount: paymentAmount,
        customerBalance: balanceAfter,
        restoredInvoices,
        status: payment.status,
      };
    });

    return respond(
      true,
      "Customer payment cancelled and ledger reversed successfully.",
      result
    );
  } catch (error: any) {
    console.error("CANCEL CUSTOMER PAYMENT ERROR:", error);

    const message = String(error?.message || "");

    const errors: Record<string, { message: string; status: number }> = {
      PAYMENT_NOT_FOUND: {
        message: "Customer payment not found.",
        status: 404,
      },
      PAYMENT_NOT_POSTED: {
        message: "This payment is already cancelled or cannot be cancelled.",
        status: 409,
      },
      CUSTOMER_NOT_FOUND: {
        message: "Customer not found.",
        status: 404,
      },
      INVALID_PAYMENT_AMOUNT: {
        message: "Payment amount is invalid.",
        status: 409,
      },
      ALLOCATION_TOTAL_MISMATCH: {
        message: "Payment allocation totals do not match. Cancellation blocked.",
        status: 409,
      },
      PAYMENT_TOTAL_MISMATCH: {
        message: "Allocated and advance amounts do not match payment amount.",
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
      INVALID_ALLOCATION_AMOUNT: {
        message: "An invoice allocation amount is invalid.",
        status: 409,
      },
      INVOICE_NOT_FOUND: {
        message: "An allocated invoice was not found or is not issued.",
        status: 404,
      },
      INVALID_INVOICE_PAID_AMOUNT: {
        message: "Invoice paid amount is inconsistent. Manual review required.",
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

    if (
      message.includes("E11000") ||
      error?.code === 11000
    ) {
      return respond(
        false,
        "Duplicate payment reversal detected. Please refresh and verify.",
        null,
        409
      );
    }

    return respond(
      false,
      "Failed to cancel customer payment.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
