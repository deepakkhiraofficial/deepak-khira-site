
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingDebitNote from "@/models/BillingDebitNote";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCustomer from "@/models/BillingCustomer";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json({ success, message, data }, { status });
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET: Debit Note details
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid debit note ID.", null, 400);
    }

    const debitNote = await BillingDebitNote.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!debitNote) {
      return respond(false, "Debit note not found.", null, 404);
    }

    return respond(
      true,
      "Debit note fetched successfully.",
      debitNote
    );
  } catch (error) {
    console.error("[DEBIT NOTE GET ERROR]", error);

    return respond(
      false,
      "Unable to fetch debit note.",
      null,
      500
    );
  }
}

// PATCH: ISSUE Debit Note
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  const admin = await authorizeAdmin();

  if (!admin) {
    return respond(false, "Unauthorized admin access.", null, 401);
  }

  let session: mongoose.ClientSession | null = null;

  try {
    await connectDB();

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid debit note ID.", null, 400);
    }

    const body = await request.json();
    const action = String(body.action || "").trim().toUpperCase();

    if (action === "CANCEL") {
      return respond(
        false,
        "Debit note cancellation is not enabled yet. Ledger reversal checks are required first.",
        null,
        409
      );
    }

    if (action !== "ISSUE") {
      return respond(
        false,
        "Invalid action. Supported action: ISSUE.",
        null,
        400
      );
    }

    session = await mongoose.startSession();

    let issuedDebitNote: any = null;

    await session.withTransaction(
      async () => {
        const debitNote = await BillingDebitNote.findOne({
          _id: id,
          ownerId: admin.id,
        }).session(session);

        if (!debitNote) {
          throw new Error("DEBIT_NOTE_NOT_FOUND");
        }

        if (debitNote.status !== "DRAFT") {
          throw new Error("DEBIT_NOTE_NOT_DRAFT");
        }

        if (!debitNote.items || debitNote.items.length === 0) {
          throw new Error("DEBIT_NOTE_EMPTY");
        }

        const invoice = await BillingInvoice.findOne({
          _id: debitNote.invoiceId,
          ownerId: admin.id,
          businessProfileId: debitNote.businessProfileId,
        }).session(session);

        if (!invoice) {
          throw new Error("ORIGINAL_INVOICE_NOT_FOUND");
        }

        if (invoice.status !== "ISSUED") {
          throw new Error("ORIGINAL_INVOICE_NOT_ISSUED");
        }

        if (
          invoice.customerId.toString() !==
          debitNote.customerId.toString()
        ) {
          throw new Error("CUSTOMER_MISMATCH");
        }

        const customer = await BillingCustomer.findOne({
          _id: debitNote.customerId,
          ownerId: admin.id,
          businessProfileId: debitNote.businessProfileId,
        }).session(session);

        if (!customer) {
          throw new Error("CUSTOMER_NOT_FOUND");
        }

        // Validate the stored debit note calculations.
        let subtotal = 0;
        let discount = 0;
        let taxable = 0;
        let cgst = 0;
        let sgst = 0;
        let igst = 0;

        for (const item of debitNote.items as any[]) {
          const values = [
            Number(item.quantity),
            Number(item.rate),
            Number(item.discount || 0),
            Number(item.gstRate || 0),
            Number(item.taxableValue),
            Number(item.cgstAmount || 0),
            Number(item.sgstAmount || 0),
            Number(item.igstAmount || 0),
            Number(item.totalAmount),
          ];

          if (
            !values.every(Number.isFinite) ||
            values[0] <= 0 ||
            values[1] < 0 ||
            values[2] < 0 ||
            values[3] < 0 ||
            values[4] < 0 ||
            values[5] < 0 ||
            values[6] < 0 ||
            values[7] < 0 ||
            values[8] < 0
          ) {
            throw new Error("INVALID_DEBIT_NOTE_ITEM");
          }

          if (item.productType === "GOODS" && !item.hsnSacCode) {
            throw new Error("GOODS_HSN_MISSING");
          }

          if (
            item.productType !== "GOODS" &&
            item.productType !== "SERVICE"
          ) {
            throw new Error("INVALID_PRODUCT_TYPE");
          }

          const itemSubtotal = roundMoney(
            Number(item.quantity) * Number(item.rate)
          );

          if (Number(item.discount || 0) > itemSubtotal) {
            throw new Error("INVALID_ITEM_DISCOUNT");
          }

          const calculatedTotal = roundMoney(
            Number(item.taxableValue) +
              Number(item.cgstAmount || 0) +
              Number(item.sgstAmount || 0) +
              Number(item.igstAmount || 0)
          );

          if (
            Math.abs(calculatedTotal - Number(item.totalAmount)) > 0.02
          ) {
            throw new Error("ITEM_TOTAL_MISMATCH");
          }

          if (
            debitNote.supplyType === "INTRA_STATE" &&
            Number(item.igstAmount || 0) > 0
          ) {
            throw new Error("INVALID_INTRA_STATE_TAX");
          }

          if (
            debitNote.supplyType === "INTER_STATE" &&
            (
              Number(item.cgstAmount || 0) > 0 ||
              Number(item.sgstAmount || 0) > 0
            )
          ) {
            throw new Error("INVALID_INTER_STATE_TAX");
          }

          subtotal += itemSubtotal;
          discount += Number(item.discount || 0);
          taxable += Number(item.taxableValue);
          cgst += Number(item.cgstAmount || 0);
          sgst += Number(item.sgstAmount || 0);
          igst += Number(item.igstAmount || 0);
        }

        subtotal = roundMoney(subtotal);
        discount = roundMoney(discount);
        taxable = roundMoney(taxable);
        cgst = roundMoney(cgst);
        sgst = roundMoney(sgst);
        igst = roundMoney(igst);

        if (
          Math.abs(subtotal - Number(debitNote.subtotal)) > 0.02 ||
          Math.abs(discount - Number(debitNote.totalDiscount)) > 0.02 ||
          Math.abs(taxable - Number(debitNote.taxableAmount)) > 0.02 ||
          Math.abs(cgst - Number(debitNote.totalCgst)) > 0.02 ||
          Math.abs(sgst - Number(debitNote.totalSgst)) > 0.02 ||
          Math.abs(igst - Number(debitNote.totalIgst)) > 0.02
        ) {
          throw new Error("DEBIT_NOTE_TOTALS_MISMATCH");
        }

        const exactTotal = roundMoney(
          taxable + cgst + sgst + igst
        );

        const expectedGrandTotal = roundMoney(
          exactTotal + Number(debitNote.roundOff || 0)
        );

        const debitAmount = roundMoney(
          Number(debitNote.grandTotal)
        );

        if (
          !Number.isFinite(debitAmount) ||
          debitAmount <= 0 ||
          Math.abs(expectedGrandTotal - debitAmount) > 0.02
        ) {
          throw new Error("INVALID_DEBIT_AMOUNT");
        }

        // Prevent duplicate customer ledger posting.
        const existingLedger = await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: debitNote.businessProfileId,
          customerId: debitNote.customerId,
          referenceModel: "BillingDebitNote",
          referenceId: debitNote._id,
          transactionType: "DEBIT_NOTE",
        }).session(session);

        if (existingLedger) {
          throw new Error("DEBIT_NOTE_LEDGER_ALREADY_EXISTS");
        }

        // Read customer's existing ledger balance.
        const openingLedger = await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: debitNote.businessProfileId,
          customerId: debitNote.customerId,
          transactionType: "OPENING_BALANCE",
        }).session(session);

        const ledgerTotals = await BillingCustomerLedger.aggregate([
          {
            $match: {
              ownerId: new mongoose.Types.ObjectId(admin.id),
              businessProfileId: debitNote.businessProfileId,
              customerId: debitNote.customerId,
            },
          },
          {
            $group: {
              _id: null,
              debitTotal: { $sum: "$debitAmount" },
              creditTotal: { $sum: "$creditAmount" },
            },
          },
        ]).session(session);

        let openingBalanceAdjustment = 0;

        if (!openingLedger) {
          const openingBalance = Number(customer.openingBalance || 0);

          openingBalanceAdjustment =
            customer.balanceType === "PAYABLE"
              ? -openingBalance
              : openingBalance;
        }

        const previousBalance = roundMoney(
          openingBalanceAdjustment +
            Number(ledgerTotals[0]?.debitTotal || 0) -
            Number(ledgerTotals[0]?.creditTotal || 0)
        );

        const newCustomerBalance = roundMoney(
          previousBalance + debitAmount
        );

        // Create customer DEBIT ledger entry.
        await BillingCustomerLedger.create(
          [
            {
              ownerId: admin.id,
              businessProfileId: debitNote.businessProfileId,
              customerId: debitNote.customerId,
              transactionType: "DEBIT_NOTE",
              entrySide: "DEBIT",
              referenceModel: "BillingDebitNote",
              referenceId: debitNote._id,
              referenceNumber: debitNote.debitNoteNumber,
              debitAmount,
              creditAmount: 0,
              balanceAfter: newCustomerBalance,
              transactionDate: debitNote.debitNoteDate,
              notes: `Debit note issued against invoice ${invoice.invoiceNumber}`,
            },
          ],
          { session }
        );

        // Update invoice debit total and outstanding balance.
        const currentDebitedAmount = Number(
          invoice.debitedAmount || 0
        );

        const currentCreditedAmount = Number(
          invoice.creditedAmount || 0
        );

        const amountPaid = Number(invoice.amountPaid || 0);
        const grandTotal = Number(invoice.grandTotal);

        if (
          ![
            currentDebitedAmount,
            currentCreditedAmount,
            amountPaid,
            grandTotal,
          ].every(Number.isFinite) ||
          currentDebitedAmount < 0 ||
          currentCreditedAmount < 0 ||
          amountPaid < 0 ||
          grandTotal < 0
        ) {
          throw new Error("INVALID_INVOICE_BALANCE");
        }

        const newDebitedAmount = roundMoney(
          currentDebitedAmount + debitAmount
        );

        const newBalanceDue = roundMoney(
          Math.max(
            0,
            grandTotal +
              newDebitedAmount -
              amountPaid -
              currentCreditedAmount
          )
        );

        invoice.debitedAmount = newDebitedAmount;
        invoice.balanceDue = newBalanceDue;

        invoice.paymentStatus =
          newBalanceDue <= 0
            ? "PAID"
            : amountPaid > 0 || currentCreditedAmount > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session });

        // Mark Debit Note issued.
        debitNote.status = "ISSUED";
        await debitNote.save({ session });

        issuedDebitNote = debitNote.toObject();
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      }
    );

    return respond(
      true,
      "Debit note issued successfully. Customer ledger and invoice balance updated.",
      issuedDebitNote
    );
  } catch (error: any) {
    console.error("[DEBIT NOTE ISSUE ERROR]", error);

    const errors: Record<string, { message: string; status: number }> = {
      DEBIT_NOTE_NOT_FOUND: {
        message: "Debit note not found.",
        status: 404,
      },
      DEBIT_NOTE_NOT_DRAFT: {
        message: "Only DRAFT debit notes can be issued.",
        status: 400,
      },
      DEBIT_NOTE_EMPTY: {
        message: "Debit note has no items.",
        status: 400,
      },
      ORIGINAL_INVOICE_NOT_FOUND: {
        message: "Original invoice not found.",
        status: 404,
      },
      ORIGINAL_INVOICE_NOT_ISSUED: {
        message: "Original invoice must be ISSUED.",
        status: 400,
      },
      CUSTOMER_MISMATCH: {
        message: "Debit note customer does not match original invoice.",
        status: 400,
      },
      CUSTOMER_NOT_FOUND: {
        message: "Customer not found.",
        status: 404,
      },
      INVALID_DEBIT_NOTE_ITEM: {
        message: "Debit note contains invalid item amounts.",
        status: 400,
      },
      GOODS_HSN_MISSING: {
        message: "HSN code is required for goods items.",
        status: 400,
      },
      INVALID_PRODUCT_TYPE: {
        message: "Debit note contains an invalid product type.",
        status: 400,
      },
      INVALID_ITEM_DISCOUNT: {
        message: "Item discount cannot exceed its subtotal.",
        status: 400,
      },
      ITEM_TOTAL_MISMATCH: {
        message: "An item total does not match its tax breakup.",
        status: 400,
      },
      INVALID_INTRA_STATE_TAX: {
        message: "Intra-state supply cannot contain IGST.",
        status: 400,
      },
      INVALID_INTER_STATE_TAX: {
        message: "Inter-state supply cannot contain CGST or SGST.",
        status: 400,
      },
      DEBIT_NOTE_TOTALS_MISMATCH: {
        message: "Debit note totals do not match its item calculations.",
        status: 400,
      },
      INVALID_DEBIT_AMOUNT: {
        message: "Debit note grand total is invalid.",
        status: 400,
      },
      DEBIT_NOTE_LEDGER_ALREADY_EXISTS: {
        message: "Customer ledger entry already exists for this debit note.",
        status: 409,
      },
      INVALID_INVOICE_BALANCE: {
        message: "Original invoice payment or total amounts are invalid.",
        status: 400,
      },
    };

    const knownError = errors[error?.message];

    if (knownError) {
      return respond(
        false,
        knownError.message,
        null,
        knownError.status
      );
    }

    if (error?.code === 11000) {
      return respond(
        false,
        "Duplicate customer ledger transaction detected. No changes were committed.",
        null,
        409
      );
    }

    return respond(
      false,
      "Unable to issue debit note. Transaction was rolled back.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
