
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

type PaymentAllocationInput = {
  invoiceId: string;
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

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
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

// POST: Receive customer payment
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
      allocations?: PaymentAllocationInput[];
      notes?: string;
    };

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    const customerId = String(body.customerId || "").trim();

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    const amount = Number(body.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return respond(false, "Enter a valid payment amount.", null, 400);
    }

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

    const paymentDate = body.paymentDate
      ? new Date(body.paymentDate)
      : new Date();

    if (Number.isNaN(paymentDate.getTime())) {
      return respond(false, "Invalid payment date.", null, 400);
    }

    const rawAllocations = body.allocations ?? [];

    if (!Array.isArray(rawAllocations)) {
      return respond(false, "Invalid payment allocations.", null, 400);
    }

    if (rawAllocations.length > 100) {
      return respond(false, "Maximum 100 invoice allocations allowed.", null, 400);
    }

    const seenInvoiceIds = new Set<string>();

    const allocations = rawAllocations.map((item) => {
      const invoiceId = String(item?.invoiceId || "").trim();
      const allocationAmount = Number(item?.amount);

      if (
        !mongoose.Types.ObjectId.isValid(invoiceId) ||
        !Number.isFinite(allocationAmount) ||
        allocationAmount <= 0
      ) {
        throw new Error("INVALID_ALLOCATION");
      }

      if (seenInvoiceIds.has(invoiceId)) {
        throw new Error("DUPLICATE_INVOICE_ALLOCATION");
      }

      seenInvoiceIds.add(invoiceId);

      return {
        invoiceId,
        amount: roundMoney(allocationAmount),
      };
    });

    const allocatedAmount = roundMoney(
      allocations.reduce((total, item) => total + item.amount, 0)
    );

    if (allocatedAmount > roundMoney(amount)) {
      return respond(
        false,
        "Allocated amount cannot exceed the payment amount.",
        null,
        400
      );
    }

    const advanceAmount = roundMoney(amount - allocatedAmount);

    session = await mongoose.startSession();

    let result: any = null;

    await session.withTransaction(async () => {
      const customer = await BillingCustomer.findOne({
        _id: customerId,
        ownerId: admin.id,
      }).session(session);

      if (!customer || !customer.isActive) {
        throw new Error("CUSTOMER_NOT_FOUND");
      }

      const invoices: any[] = [];

      // Validate all invoices before changing any invoice.
      for (const allocation of allocations) {
        const invoice = await BillingInvoice.findOne({
          _id: allocation.invoiceId,
          ownerId: admin.id,
          businessProfileId: customer.businessProfileId,
          customerId: customer._id,
        }).session(session);

        if (!invoice) {
          throw new Error("INVOICE_NOT_FOUND");
        }

        if (invoice.status !== "ISSUED") {
          throw new Error("INVOICE_NOT_ISSUED");
        }

        const currentBalanceDue = roundMoney(
          Number(invoice.balanceDue || 0)
        );

        if (currentBalanceDue <= 0) {
          throw new Error("NO_BALANCE_DUE");
        }

        if (allocation.amount > currentBalanceDue) {
          throw new Error(
            `PAYMENT_EXCEEDS_INVOICE_BALANCE:${invoice.invoiceNumber}`
          );
        }

        invoices.push({
          invoice,
          amount: allocation.amount,
        });
      }

      // Generate payment receipt number.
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

      // Calculate the customer's current ledger balance.
      // RECEIVABLE is positive; PAYABLE is negative.
      const openingLedgerEntry = await BillingCustomerLedger.findOne({
        ownerId: admin.id,
        businessProfileId: customer.businessProfileId,
        customerId: customer._id,
        transactionType: "OPENING_BALANCE",
      }).session(session);

      const openingBalance = openingLedgerEntry
        ? 0
        : Number(customer.openingBalance || 0) *
          (customer.balanceType === "PAYABLE" ? -1 : 1);

      const existingLedgerEntries = await BillingCustomerLedger.find({
        ownerId: admin.id,
        businessProfileId: customer.businessProfileId,
        customerId: customer._id,
      }).session(session);

      let customerBalance = roundMoney(
        openingBalance +
          existingLedgerEntries.reduce(
            (total, entry) =>
              total +
              Number(entry.debitAmount || 0) -
              Number(entry.creditAmount || 0),
            0
          )
      );

      // Ensure every allocated invoice has its original SALE ledger entry.
      // This also handles invoices issued before SALE ledger posting was added.
      for (const { invoice } of invoices) {
        const existingSaleEntry = await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: customer.businessProfileId,
          customerId: customer._id,
          referenceModel: "BillingInvoice",
          referenceId: invoice._id,
          transactionType: "SALE",
        }).session(session);

        if (!existingSaleEntry) {
          const saleAmount = roundMoney(Number(invoice.grandTotal || 0));

          if (saleAmount <= 0) {
            throw new Error("INVALID_INVOICE_AMOUNT");
          }

          customerBalance = roundMoney(customerBalance + saleAmount);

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
                debitAmount: saleAmount,
                creditAmount: 0,
                balanceAfter: customerBalance,
                transactionDate: invoice.invoiceDate,
                notes: `Sale against invoice ${invoice.invoiceNumber}`,
              },
            ],
            { session }
          );
        }
      }

      // Create payment receipt.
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
            amount: roundMoney(amount),
            allocatedAmount,
            advanceAmount,
            allocations: invoices.map(({ invoice, amount }) => ({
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

      // A received payment reduces customer receivable.
      customerBalance = roundMoney(customerBalance - amount);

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
            creditAmount: roundMoney(amount),
            balanceAfter: customerBalance,
            transactionDate: paymentDate,
            paymentMode,
            notes: `Customer payment received ${paymentNumber}`,
          },
        ],
        { session }
      );

      // Update only the amounts allocated to invoices.
      for (const { invoice, amount: allocationAmount } of invoices) {
        invoice.amountPaid = roundMoney(
          Number(invoice.amountPaid || 0) + allocationAmount
        );

        invoice.balanceDue = roundMoney(
          Number(invoice.balanceDue || 0) - allocationAmount
        );

        if (invoice.balanceDue < 0 && invoice.balanceDue > -0.01) {
          invoice.balanceDue = 0;
        }

        invoice.paymentStatus =
          invoice.balanceDue <= 0
            ? "PAID"
            : invoice.amountPaid > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session });
      }

      result = {
        payment,
        customerBalance,
        invoices: invoices.map(({ invoice }) => ({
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
      "Customer payment recorded successfully.",
      {
        payment: result.payment,
        customerBalance: result.customerBalance,
        invoices: result.invoices,
      },
      201
    );
  } catch (error: any) {
    console.error("CREATE CUSTOMER PAYMENT ERROR:", error);

    const message = String(error?.message || "");

    if (message === "INVALID_ALLOCATION") {
      return respond(false, "Every allocation needs a valid invoice ID and positive amount.", null, 400);
    }

    if (message === "DUPLICATE_INVOICE_ALLOCATION") {
      return respond(false, "Duplicate invoice allocations are not allowed.", null, 400);
    }

    const errors: Record<string, { message: string; status: number }> = {
      CUSTOMER_NOT_FOUND: {
        message: "Active customer not found.",
        status: 404,
      },
      INVOICE_NOT_FOUND: {
        message: "One or more invoices do not belong to this customer.",
        status: 404,
      },
      INVOICE_NOT_ISSUED: {
        message: "Only issued invoices can receive payments.",
        status: 400,
      },
      NO_BALANCE_DUE: {
        message: "One or more invoices have no outstanding balance.",
        status: 400,
      },
      INVALID_INVOICE_AMOUNT: {
        message: "Invalid invoice amount found.",
        status: 400,
      },
      PAYMENT_COUNTER_FAILED: {
        message: "Could not generate payment receipt number.",
        status: 500,
      },
    };

    if (errors[message]) {
      const errorInfo = errors[message];
      return respond(false, errorInfo.message, null, errorInfo.status);
    }

    if (message.startsWith("PAYMENT_EXCEEDS_INVOICE_BALANCE:")) {
      const invoiceNumber = message.split(":")[1] || "";

      return respond(
        false,
        `Payment allocation exceeds outstanding balance for invoice ${invoiceNumber}.`,
        null,
        400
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
