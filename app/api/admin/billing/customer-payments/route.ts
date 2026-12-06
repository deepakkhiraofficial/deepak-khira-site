
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingCustomer from "@/models/BillingCustomer";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCustomerPayment from "@/models/BillingCustomerPayment";
import BillingCustomerPaymentCounter from "@/models/BillingCustomerPaymentCounter";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FIFOAllocation = {
  invoice: any;
  amount: number;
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

// Use integer paise internally to avoid floating-point money errors.
function toPaise(value: number) {
  return Math.round((value + Number.EPSILON) * 100);
}

function fromPaise(value: number) {
  return value / 100;
}

function roundMoney(value: number) {
  return fromPaise(toPaise(value));
}

function getFinancialYear(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();

  const startYear = month >= 3 ? year : year - 1;

  return `${startYear}-${startYear + 1}`;
}

function getPaymentNumber(sequence: number, financialYear: string) {
  return `CP-${financialYear}-${String(sequence).padStart(4, "0")}`;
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

// GET: Fetch customer payments
export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;

    const customerId = params.get("customerId") || "";
    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(params.get("limit")) || 20)
    );

    const filter: Record<string, any> = {
      ownerId: admin.id,
    };

    if (customerId) {
      if (!mongoose.Types.ObjectId.isValid(customerId)) {
        return respond(false, "Invalid customer ID.", null, 400);
      }

      filter.customerId = customerId;
    }

    const [payments, total] = await Promise.all([
      BillingCustomerPayment.find(filter)
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingCustomerPayment.countDocuments(filter),
    ]);

    return respond(true, "Customer payments fetched successfully.", {
      payments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GET CUSTOMER PAYMENTS ERROR:", error);

    return respond(
      false,
      "Failed to fetch customer payments.",
      null,
      500
    );
  }
}

// POST: Receive customer payment with automatic FIFO allocation
export async function POST(request: NextRequest) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    let body: {
      customerId?: string;
      amount?: number;
      paymentDate?: string;
      paymentMode?: string;
      transactionReference?: string;
      notes?: string;
    };

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    // Validate customer
    const customerId = String(body.customerId || "").trim();

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    // Validate payment amount
    const amount = Number(body.amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(toPaise(amount))
    ) {
      return respond(false, "Enter a valid payment amount.", null, 400);
    }

    const paymentPaise = toPaise(amount);

    if (paymentPaise <= 0) {
      return respond(false, "Payment amount must be greater than zero.", null, 400);
    }

    // Validate payment mode
    const allowedModes = [
      "CASH",
      "BANK_TRANSFER",
      "UPI",
      "CHEQUE",
      "CARD",
      "OTHER",
    ];

    const paymentMode = String(body.paymentMode || "")
      .trim()
      .toUpperCase();

    if (!allowedModes.includes(paymentMode)) {
      return respond(false, "Invalid payment mode.", null, 400);
    }

    // Validate payment date
    const paymentDate = body.paymentDate
      ? new Date(body.paymentDate)
      : new Date();

    if (Number.isNaN(paymentDate.getTime())) {
      return respond(false, "Invalid payment date.", null, 400);
    }

    session = await mongoose.startSession();

    let result: any = null;

    await session.withTransaction(async () => {
      // Verify customer ownership and business
      const customer = await BillingCustomer.findOne({
        _id: customerId,
        ownerId: admin.id,
      }).session(session);

      if (!customer || !customer.isActive) {
        throw new Error("CUSTOMER_NOT_FOUND");
      }

      // Fetch ALL issued invoices with outstanding balances.
      // FIFO order:
      // 1. Oldest invoice date
      // 2. Oldest creation date
      // 3. Lowest ObjectId as deterministic tie-breaker
      const outstandingInvoices = await BillingInvoice.find({
        ownerId: admin.id,
        businessProfileId: customer.businessProfileId,
        customerId: customer._id,
        status: "ISSUED",
        balanceDue: { $gt: 0 },
      })
        .sort({
          invoiceDate: 1,
          createdAt: 1,
          _id: 1,
        })
        .session(session);

      // Automatically allocate payment in FIFO order.
      let remainingPaise = paymentPaise;

      const allocations: FIFOAllocation[] = [];

      for (const invoice of outstandingInvoices) {
        if (remainingPaise <= 0) {
          break;
        }

        const balancePaise = toPaise(
          Number(invoice.balanceDue || 0)
        );

        if (balancePaise <= 0) {
          continue;
        }

        const allocationPaise = Math.min(
          remainingPaise,
          balancePaise
        );

        if (allocationPaise <= 0) {
          continue;
        }

        allocations.push({
          invoice,
          amount: fromPaise(allocationPaise),
        });

        remainingPaise -= allocationPaise;
      }

      const allocatedPaise = paymentPaise - remainingPaise;

      const allocatedAmount = fromPaise(allocatedPaise);
      const advanceAmount = fromPaise(remainingPaise);

      // Generate receipt number.
      const financialYear = getFinancialYear(paymentDate);

      const counter =
        await BillingCustomerPaymentCounter.findOneAndUpdate(
          {
            ownerId: admin.id,
            businessProfileId: customer.businessProfileId,
            financialYear,
          },
          {
            $inc: { sequence: 1 },
            $setOnInsert: {
              ownerId: admin.id,
              businessProfileId: customer.businessProfileId,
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

      // Calculate current customer ledger balance.
      // RECEIVABLE = positive
      // PAYABLE = negative
      const openingLedgerEntry =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: customer.businessProfileId,
          customerId: customer._id,
          transactionType: "OPENING_BALANCE",
        }).session(session);

      const openingBalancePaise = openingLedgerEntry
        ? 0
        : toPaise(Number(customer.openingBalance || 0)) *
          (customer.balanceType === "PAYABLE" ? -1 : 1);

      const existingLedgerEntries =
        await BillingCustomerLedger.find({
          ownerId: admin.id,
          businessProfileId: customer.businessProfileId,
          customerId: customer._id,
        }).session(session);

      let customerBalancePaise =
        openingBalancePaise +
        existingLedgerEntries.reduce(
          (total: number, entry: any) =>
            total +
            toPaise(Number(entry.debitAmount || 0)) -
            toPaise(Number(entry.creditAmount || 0)),
          0
        );

      // Ensure SALE ledger entries exist for allocated invoices.
      // This is a compatibility fallback for older invoices.
      for (const { invoice } of allocations) {
        const existingSaleEntry =
          await BillingCustomerLedger.findOne({
            ownerId: admin.id,
            businessProfileId: customer.businessProfileId,
            customerId: customer._id,
            referenceModel: "BillingInvoice",
            referenceId: invoice._id,
            transactionType: "SALE",
          }).session(session);

        if (!existingSaleEntry) {
          const salePaise = toPaise(
            Number(invoice.grandTotal || 0)
          );

          if (salePaise <= 0) {
            throw new Error("INVALID_INVOICE_AMOUNT");
          }

          customerBalancePaise += salePaise;

          await BillingCustomerLedger.create(
            [
              {
                ownerId: admin.id,
                businessProfileId: customer.businessProfileId,
                customerId: customer._id,
                transactionType: "SALE",
                entrySide: "DEBIT",
                referenceModel: "BillingInvoice",
                referenceId: invoice._id,
                referenceNumber: invoice.invoiceNumber,
                debitAmount: fromPaise(salePaise),
                creditAmount: 0,
                balanceAfter: fromPaise(customerBalancePaise),
                transactionDate: invoice.invoiceDate,
                notes: `Sale against invoice ${invoice.invoiceNumber}`,
              },
            ],
            { session }
          );
        }
      }

      // Create payment receipt with server-calculated allocations.
      const [payment] = await BillingCustomerPayment.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: customer.businessProfileId,
            customerId: customer._id,
            paymentNumber,
            paymentDate,
            paymentMode,
            transactionReference: String(
              body.transactionReference || ""
            ).trim(),
            amount: fromPaise(paymentPaise),
            allocatedAmount,
            advanceAmount,
            allocations: allocations.map(({ invoice, amount }) => ({
              invoiceId: invoice._id,
              invoiceNumber: invoice.invoiceNumber,
              amount,
            })),
            status: "POSTED",
            notes: String(body.notes || "").trim(),
          },
        ],
        { session }
      );

      // Payment reduces the customer's receivable balance.
      customerBalancePaise -= paymentPaise;

      // Create one ledger entry for the entire received amount.
      await BillingCustomerLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: customer.businessProfileId,
            customerId: customer._id,
            transactionType: "PAYMENT",
            entrySide: "CREDIT",
            referenceModel: "BillingCustomerPayment",
            referenceId: payment._id,
            referenceNumber: paymentNumber,
            debitAmount: 0,
            creditAmount: fromPaise(paymentPaise),
            balanceAfter: fromPaise(customerBalancePaise),
            transactionDate: paymentDate,
            paymentMode,
            notes: `Customer payment received ${paymentNumber}`,
          },
        ],
        { session }
      );

      // Update allocated invoice balances.
      for (const { invoice, amount: allocationAmount } of allocations) {
        const allocationPaise = toPaise(allocationAmount);

        const currentBalancePaise = toPaise(
          Number(invoice.balanceDue || 0)
        );

        const currentPaidPaise = toPaise(
          Number(invoice.amountPaid || 0)
        );

        if (
          allocationPaise <= 0 ||
          allocationPaise > currentBalancePaise
        ) {
          throw new Error("INVOICE_BALANCE_CHANGED");
        }

        const newBalancePaise =
          currentBalancePaise - allocationPaise;

        const newPaidPaise =
          currentPaidPaise + allocationPaise;

        invoice.amountPaid = fromPaise(newPaidPaise);
        invoice.balanceDue = fromPaise(newBalancePaise);

        invoice.paymentStatus =
          newBalancePaise <= 0
            ? "PAID"
            : newPaidPaise > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session });
      }

      result = {
        payment,
        customerBalance: fromPaise(customerBalancePaise),
        allocatedAmount,
        advanceAmount,
        invoices: allocations.map(({ invoice }) => ({
          _id: invoice._id,
          invoiceNumber: invoice.invoiceNumber,
          amountPaid: invoice.amountPaid,
          balanceDue: invoice.balanceDue,
          paymentStatus: invoice.paymentStatus,
        })),
      };
    });

    return respond(
      true,
      "Customer payment recorded and allocated in FIFO order successfully.",
      {
        payment: result.payment,
        customerBalance: result.customerBalance,
        allocatedAmount: result.allocatedAmount,
        advanceAmount: result.advanceAmount,
        invoices: result.invoices,
      },
      201
    );
  } catch (error: any) {
    console.error("CREATE CUSTOMER PAYMENT ERROR:", error);

    const message = String(error?.message || "");

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      CUSTOMER_NOT_FOUND: {
        message: "Active customer not found.",
        status: 404,
      },
      INVALID_INVOICE_AMOUNT: {
        message: "An allocated invoice has an invalid total amount.",
        status: 409,
      },
      PAYMENT_COUNTER_FAILED: {
        message: "Could not generate payment receipt number.",
        status: 500,
      },
      INVOICE_BALANCE_CHANGED: {
        message: "Invoice balance changed during payment. Please retry.",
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
        "Duplicate payment or ledger reference detected. No payment was recorded.",
        null,
        409
      );
    }

    return respond(
      false,
      "Failed to record customer payment.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
