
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
import BillingCustomerPaymentCounter from "@/models/BillingCustomerPaymentCounter";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FIFOAllocation = {
  invoice: any;
  amountPaise: number;
};

const ALLOWED_PAYMENT_MODES = [
  "CASH",
  "BANK_TRANSFER",
  "UPI",
  "CHEQUE",
  "CARD",
  "OTHER",
] as const;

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

function toPaise(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

function fromPaise(value: number): number {
  return value / 100;
}

function getFinancialYear(date: Date): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();

  const startYear = month >= 3 ? year : year - 1;

  return `${startYear}-${startYear + 1}`;
}

function getPaymentNumber(
  sequence: number,
  financialYear: string
): string {
  return `CP-${financialYear}-${String(sequence).padStart(4, "0")}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

async function verifyBusinessProfile(
  ownerId: string,
  businessProfileId: string,
  session?: mongoose.ClientSession
) {
  if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
    return null;
  }

  let query = BusinessProfile.findOne({
    _id: businessProfileId,
    ownerId,
    isActive: true,
  });

  if (session) {
    query = query.session(session);
  }

  return query;
}

// ----------------------------------------------------
// GET: Customer payment history
// ----------------------------------------------------

export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin(
      "admin.distributor.customer-payments.view"
    );

    if (!admin) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;

    const businessProfileId =
      String(params.get("businessProfileId") || "").trim();

    if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return respond(
        false,
        "Valid business profile is required.",
        null,
        400
      );
    }

    const profile = await verifyBusinessProfile(
      admin.id,
      businessProfileId
    );

    if (!profile) {
      return respond(
        false,
        "Active business profile not found.",
        null,
        404
      );
    }

    const customerId = String(params.get("customerId") || "").trim();
    const status = String(params.get("status") || "").trim().toUpperCase();
    const paymentMode = String(
      params.get("paymentMode") || ""
    ).trim().toUpperCase();

    const search = String(params.get("search") || "").trim();
    const fromDate = params.get("fromDate");
    const toDate = params.get("toDate");

    const page = Math.max(
      1,
      Math.floor(Number(params.get("page")) || 1)
    );

    const limit = Math.min(
      100,
      Math.max(1, Math.floor(Number(params.get("limit")) || 20))
    );

    if (
      customerId &&
      !mongoose.Types.ObjectId.isValid(customerId)
    ) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    if (
      status &&
      !["POSTED", "CANCELLED"].includes(status)
    ) {
      return respond(false, "Invalid payment status.", null, 400);
    }

    if (
      paymentMode &&
      !ALLOWED_PAYMENT_MODES.includes(
        paymentMode as (typeof ALLOWED_PAYMENT_MODES)[number]
      )
    ) {
      return respond(false, "Invalid payment mode.", null, 400);
    }

    const filter: Record<string, any> = {
      ownerId: new mongoose.Types.ObjectId(admin.id),
      businessProfileId: new mongoose.Types.ObjectId(
        businessProfileId
      ),
    };

    if (customerId) {
      filter.customerId = new mongoose.Types.ObjectId(customerId);
    }

    if (status) {
      filter.status = status;
    }

    if (paymentMode) {
      filter.paymentMode = paymentMode;
    }

    if (fromDate || toDate) {
      const dateFilter: Record<string, Date> = {};

      if (fromDate) {
        const start = new Date(`${fromDate}T00:00:00.000Z`);

        if (Number.isNaN(start.getTime())) {
          return respond(false, "Invalid from date.", null, 400);
        }

        dateFilter.$gte = start;
      }

      if (toDate) {
        const end = new Date(`${toDate}T23:59:59.999Z`);

        if (Number.isNaN(end.getTime())) {
          return respond(false, "Invalid to date.", null, 400);
        }

        dateFilter.$lte = end;
      }

      if (
        dateFilter.$gte &&
        dateFilter.$lte &&
        dateFilter.$gte > dateFilter.$lte
      ) {
        return respond(
          false,
          "From date cannot be after to date.",
          null,
          400
        );
      }

      filter.paymentDate = dateFilter;
    }

    if (search) {
      const safeSearch = new RegExp(escapeRegex(search), "i");
    
      // Search customer name and business/shop name
      // strictly within the selected owner and business profile.
      const matchingCustomers = await BillingCustomer.find({
        ownerId: new mongoose.Types.ObjectId(admin.id),
        businessProfileId: new mongoose.Types.ObjectId(businessProfileId),
        $or: [
          { customerName: safeSearch },
          { businessName: safeSearch },
        ],
      })
        .select("_id")
        .lean();
    
      const matchingCustomerIds = matchingCustomers.map(
        (customer) => customer._id
      );
    
      filter.$or = [
        { paymentNumber: safeSearch },
        { transactionReference: safeSearch },
        { customerId: { $in: matchingCustomerIds } },
      ];
    }
    const [payments, total] = await Promise.all([
      BillingCustomerPayment.find(filter)
        .populate({
          path: "customerId",
          select: "customerName businessName phone",
          match: {
            ownerId: admin.id,
            businessProfileId,
          },
        })
        .sort({ paymentDate: -1, createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingCustomerPayment.countDocuments(filter),
    ]);

    return respond(
      true,
      "Customer payments fetched successfully.",
      {
        payments,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      }
    );
  } catch (error) {
    console.error("DISTRIBUTOR GET CUSTOMER PAYMENTS ERROR:", error);

    return respond(
      false,
      "Failed to fetch customer payments.",
      null,
      500
    );
  }
}

// ----------------------------------------------------
// POST: Receive payment with strict FIFO allocation
// ----------------------------------------------------

export async function POST(request: NextRequest) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authorizeAdmin(
      "admin.distributor.customer-payments.manage"
    );

    if (!admin) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    let body: {
      businessProfileId?: string;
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
      return respond(
        false,
        "Invalid JSON request body.",
        null,
        400
      );
    }

    const businessProfileId = String(
      body.businessProfileId || ""
    ).trim();

    const customerId = String(body.customerId || "").trim();

    if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return respond(
        false,
        "Valid business profile is required.",
        null,
        400
      );
    }

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    const amount = Number(body.amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isSafeInteger(toPaise(amount))
    ) {
      return respond(
        false,
        "Enter a valid payment amount.",
        null,
        400
      );
    }

    const paymentPaise = toPaise(amount);

    if (paymentPaise <= 0) {
      return respond(
        false,
        "Payment amount must be greater than zero.",
        null,
        400
      );
    }

    const paymentMode = String(body.paymentMode || "")
      .trim()
      .toUpperCase();

    if (
      !ALLOWED_PAYMENT_MODES.includes(
        paymentMode as (typeof ALLOWED_PAYMENT_MODES)[number]
      )
    ) {
      return respond(false, "Invalid payment mode.", null, 400);
    }

    const paymentDate = body.paymentDate
      ? new Date(body.paymentDate)
      : new Date();

    if (Number.isNaN(paymentDate.getTime())) {
      return respond(false, "Invalid payment date.", null, 400);
    }

    const transactionReference = String(
      body.transactionReference || ""
    ).trim();

    const notes = String(body.notes || "").trim();

    if (transactionReference.length > 150) {
      return respond(
        false,
        "Transaction reference cannot exceed 150 characters.",
        null,
        400
      );
    }

    if (notes.length > 2000) {
      return respond(
        false,
        "Notes cannot exceed 2000 characters.",
        null,
        400
      );
    }

    session = await mongoose.startSession();

    let result: any = null;

    await session.withTransaction(async () => {
      // Verify active business profile belongs to this admin.
      const profile = await verifyBusinessProfile(
        admin.id,
        businessProfileId,
        session!
      );

      if (!profile) {
        throw new Error("BUSINESS_PROFILE_NOT_FOUND");
      }

      // Verify customer under the same owner and business profile.
      const customer = await BillingCustomer.findOne({
        _id: customerId,
        ownerId: admin.id,
        businessProfileId,
        isActive: true,
      }).session(session!);

      if (!customer) {
        throw new Error("CUSTOMER_NOT_FOUND");
      }

      // Fetch outstanding issued invoices in deterministic FIFO order.
      const outstandingInvoices = await BillingInvoice.find({
        ownerId: admin.id,
        businessProfileId,
        customerId: customer._id,
        status: "ISSUED",
        balanceDue: { $gt: 0 },
      })
        .sort({
          invoiceDate: 1,
          createdAt: 1,
          _id: 1,
        })
        .session(session!);

      let remainingPaise = paymentPaise;

      const allocations: FIFOAllocation[] = [];

      for (const invoice of outstandingInvoices) {
        if (remainingPaise <= 0) {
          break;
        }

        const invoiceBalancePaise = toPaise(
          Number(invoice.balanceDue || 0)
        );

        if (invoiceBalancePaise <= 0) {
          continue;
        }

        // Allocate to the oldest invoice first.
        const allocationPaise = Math.min(
          remainingPaise,
          invoiceBalancePaise
        );

        if (allocationPaise <= 0) {
          break;
        }

        allocations.push({
          invoice,
          amountPaise: allocationPaise,
        });

        remainingPaise -= allocationPaise;

        // If this invoice is not fully cleared,
        // do not allocate anything to the next invoice.
        if (allocationPaise < invoiceBalancePaise) {
          break;
        }
      }

      const allocatedPaise = paymentPaise - remainingPaise;

      const allocatedAmount = fromPaise(allocatedPaise);
      const advanceAmount = fromPaise(remainingPaise);

      // Generate financial-year-specific receipt number.
      const financialYear = getFinancialYear(paymentDate);

      const counter =
        await BillingCustomerPaymentCounter.findOneAndUpdate(
          {
            ownerId: admin.id,
            businessProfileId,
            financialYear,
          },
          {
            $inc: { sequence: 1 },
            $setOnInsert: {
              ownerId: admin.id,
              businessProfileId,
              financialYear,
            },
          },
          {
            upsert: true,
            returnDocument: "after",
            session: session!,
          }
        );

      if (!counter) {
        throw new Error("PAYMENT_COUNTER_FAILED");
      }

      const paymentNumber = getPaymentNumber(
        counter.sequence,
        financialYear
      );

      // Calculate customer balance from the ledger.
      // Positive = receivable; negative = advance/payable.
      const openingLedgerEntry =
        await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId,
          customerId: customer._id,
          transactionType: "OPENING_BALANCE",
        }).session(session!);

      const openingBalancePaise = openingLedgerEntry
        ? 0
        : toPaise(Number(customer.openingBalance || 0)) *
          (customer.balanceType === "PAYABLE" ? -1 : 1);

      const existingLedgerEntries =
        await BillingCustomerLedger.find({
          ownerId: admin.id,
          businessProfileId,
          customerId: customer._id,
        }).session(session!);

      let customerBalancePaise =
        openingBalancePaise +
        existingLedgerEntries.reduce(
          (total: number, entry: any) =>
            total +
            toPaise(Number(entry.debitAmount || 0)) -
            toPaise(Number(entry.creditAmount || 0)),
          0
        );

      // Compatibility fallback:
      // Create missing SALE ledger entries for allocated invoices.
      for (const { invoice } of allocations) {
        const existingSaleEntry =
          await BillingCustomerLedger.findOne({
            ownerId: admin.id,
            businessProfileId,
            customerId: customer._id,
            referenceModel: "BillingInvoice",
            referenceId: invoice._id,
            transactionType: "SALE",
          }).session(session!);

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
                businessProfileId,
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
            { session: session! }
          );
        }
      }

      // Create payment receipt.
      const [payment] = await BillingCustomerPayment.create(
        [
          {
            ownerId: admin.id,
            businessProfileId,
            customerId: customer._id,
            paymentNumber,
            paymentDate,
            paymentMode,
            transactionReference,
            amount: fromPaise(paymentPaise),
            allocatedAmount,
            advanceAmount,
            allocations: allocations.map(({ invoice, amountPaise }) => ({
              invoiceId: invoice._id,
              invoiceNumber: invoice.invoiceNumber,
              amount: fromPaise(amountPaise),
            })),
            status: "POSTED",
            notes,
          },
        ],
        { session: session! }
      );

      // Payment reduces receivable, including any advance portion.
      customerBalancePaise -= paymentPaise;

      await BillingCustomerLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId,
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
        { session: session! }
      );

      // Update only invoices allocated by the server.
      const updatedInvoices = [];

      for (const { invoice, amountPaise } of allocations) {
        const currentBalancePaise = toPaise(
          Number(invoice.balanceDue || 0)
        );

        const currentPaidPaise = toPaise(
          Number(invoice.amountPaid || 0)
        );

        if (
          amountPaise <= 0 ||
          amountPaise > currentBalancePaise
        ) {
          throw new Error("INVOICE_BALANCE_CHANGED");
        }

        const newBalancePaise =
          currentBalancePaise - amountPaise;

        const newPaidPaise =
          currentPaidPaise + amountPaise;

        invoice.amountPaid = fromPaise(newPaidPaise);
        invoice.balanceDue = fromPaise(newBalancePaise);

        invoice.paymentStatus =
          newBalancePaise <= 0
            ? "PAID"
            : newPaidPaise > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session: session! });

        updatedInvoices.push({
          _id: invoice._id,
          invoiceNumber: invoice.invoiceNumber,
          allocatedAmount: fromPaise(amountPaise),
          amountPaid: invoice.amountPaid,
          balanceDue: invoice.balanceDue,
          paymentStatus: invoice.paymentStatus,
        });
      }

      result = {
        payment,
        customerBalance: fromPaise(customerBalancePaise),
        allocatedAmount,
        advanceAmount,
        invoices: updatedInvoices,
      };
    });

    return respond(
      true,
      "Customer payment recorded successfully.",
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
    console.error(
      "DISTRIBUTOR CREATE CUSTOMER PAYMENT ERROR:",
      error
    );

    const message = String(error?.message || "");

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      BUSINESS_PROFILE_NOT_FOUND: {
        message: "Active business profile not found.",
        status: 404,
      },
      CUSTOMER_NOT_FOUND: {
        message: "Active customer not found in this business profile.",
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
