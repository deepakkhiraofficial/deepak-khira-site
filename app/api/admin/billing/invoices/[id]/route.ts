
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingCustomer from "@/models/BillingCustomer";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";
import BillingInvoice from "@/models/BillingInvoice";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";

import BillingCustomerPayment from "@/models/BillingCustomerPayment";
import {
  coordinateProductIdentity,
  ProductIdentityCoordinationError,
} from "@/lib/billing/productIdentity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function response(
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

async function getAdmin() {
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

function roundQuantity(value: number) {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "";
}

// GET SINGLE INVOICE

// GET SINGLE INVOICE
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return response(false, "Unauthorized access.", null, 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return response(false, "Invalid invoice ID.", null, 400);
    }

    await connectDB();

    // DEBUG: Find invoice without owner filter
    const invoiceById = await BillingInvoice.findById(id)
      .select("_id ownerId invoiceNumber")
      .lean();

    console.log("[INVOICE DEBUG]", {
      database: mongoose.connection.name,
      collection: BillingInvoice.collection.name,
      requestedId: id,
      adminId: admin.id,
      foundById: !!invoiceById,
      invoiceOwnerId: invoiceById?.ownerId?.toString(),
    });

    // Original ownership check
    const invoice = await BillingInvoice.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    
if (!invoice) {
  return response(false, "Invoice not found.", null, 404);
}

// Preserve historical snapshot. Only fetch customer type
// from BillingCustomer when the invoice snapshot lacks it.
const customerSnapshot = (invoice.customerSnapshot || {}) as Record<
  string,
  any
>;

let customerType = customerSnapshot.customerType;

if (!customerType && invoice.customerId) {
  const customer = await BillingCustomer.findOne({
    _id: invoice.customerId,
    ownerId: admin.id,
    businessProfileId: invoice.businessProfileId,
  })
    .select("customerType")
    .lean();

  customerType = customer?.customerType;
}

const enrichedInvoice = {
  ...invoice,
  customerSnapshot: {
    ...customerSnapshot,
    customerType:
      customerType ||
      (customerSnapshot.gstin ? "REGISTERED" : "UNREGISTERED"),
  },
};

return response(
  true,
  "Invoice fetched successfully.",
  enrichedInvoice
);

  } catch (error) {
    console.error("GET SINGLE INVOICE ERROR:", error);

    return response(
      false,
      "Something went wrong while fetching invoice.",
      null,
      500
    );
  }
}

// ISSUE / CANCEL INVOICE
export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  const session = await mongoose.startSession();

  try {
    const admin = await getAdmin();

    if (!admin) {
      return response(false, "Unauthorized access.", null, 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return response(false, "Invalid invoice ID.", null, 400);
    }

    const body = await request.json();
    const action = String(body.action || "").trim().toUpperCase();

    if (!["ISSUE", "CANCEL"].includes(action)) {
      return response(
        false,
        "Invalid action. Use ISSUE or CANCEL.",
        null,
        400
      );
    }

    const cancellationReason = String(
      body.cancellationReason || ""
    ).trim();




    if (action === "CANCEL" && cancellationReason.length < 5) {
      return response(
        false,
        "Please provide a cancellation reason (minimum 5 characters).",
        null,
        400
      );
    }

    await connectDB();

    let updatedInvoice: any = null;

    await session.withTransaction(
      async () => {
        const invoice = await BillingInvoice.findOne({
          _id: id,
          ownerId: admin.id,
        }).session(session);

        if (!invoice) {
          throw new Error("INVOICE_NOT_FOUND");
        }

        if (action === "ISSUE" && invoice.status !== "DRAFT") {
          throw new Error("ONLY_DRAFT_CAN_BE_ISSUED");
        }

        if (action === "CANCEL" && invoice.status !== "ISSUED") {
          throw new Error("ONLY_ISSUED_CAN_BE_CANCELLED");
        } 

        // Additional checks for CANCEL action

        if (action === "CANCEL") {
          const amountPaid = Number(invoice.amountPaid || 0);
        
          if (!Number.isFinite(amountPaid) || amountPaid < 0) {
            throw new Error("INVALID_INVOICE_PAYMENT_STATE");
          }
        
          if (amountPaid > 0) {
            throw new Error("INVOICE_HAS_PAYMENTS");
          }
        
          const postedPayment = await BillingCustomerPayment.findOne({
            ownerId: admin.id,
            businessProfileId: invoice.businessProfileId,
            customerId: invoice.customerId,
            status: "POSTED",
            allocations: {
              $elemMatch: {
                invoiceId: invoice._id,
                amount: { $gt: 0 },
              },
            },
          })
            .select("_id paymentNumber")
            .session(session);
        
          if (postedPayment) {
            throw new Error("INVOICE_HAS_PAYMENT_ALLOCATION");
          }
        
          const invalidPaymentState = await BillingInvoice.exists({
            _id: invoice._id,
            ownerId: admin.id,
            businessProfileId: invoice.businessProfileId,
            customerId: invoice.customerId,
            status: "ISSUED",
            $or: [
              { amountPaid: { $gt: 0 } },
              { balanceDue: { $lt: 0 } },
            ],
          }).session(session);
        
          if (invalidPaymentState) {
            throw new Error("INVALID_INVOICE_PAYMENT_STATE");
          }
        }

        
        // Group quantities by product and original source ownership.
        // This preserves the original product owner for stock operations.
        const stockByProduct = new Map<
          string,
          {
            productId: mongoose.Types.ObjectId;
            productOwnerId: string;
            productBusinessProfileId: string;
            quantity: number;
            unit: string;
            productName: string;
          }
        >();

        for (const item of invoice.items) {
          // Services do not affect inventory.
          if (item.productType === "SERVICE") {
            continue;
          }

          const productId = String(item.productId || "");
          const quantity = Number(item.quantity);

          if (
            !mongoose.Types.ObjectId.isValid(productId) ||
            !Number.isFinite(quantity) ||
            quantity <= 0
          ) {
            throw new Error("INVALID_INVOICE_ITEM");
          }

          // Legacy invoices fall back to invoice ownership.
          const productOwnerId = String(
            item.productOwnerId || invoice.ownerId
          );

          const productBusinessProfileId = String(
            item.productBusinessProfileId || invoice.businessProfileId
          );

          if (
            !mongoose.Types.ObjectId.isValid(productOwnerId) ||
            !mongoose.Types.ObjectId.isValid(productBusinessProfileId)
          ) {
            throw new Error("INVALID_PRODUCT_IDENTITY");
          }

          const groupKey =
            `${productId}:${productOwnerId}:${productBusinessProfileId}`;

          const existing = stockByProduct.get(groupKey);

          if (existing) {
            existing.quantity = roundQuantity(
              existing.quantity + quantity
            );
          } else {
            stockByProduct.set(groupKey, {
              productId: new mongoose.Types.ObjectId(productId),
              productOwnerId,
              productBusinessProfileId,
              quantity,
              unit: String(item.unit || "PCS"),
              productName: String(item.name || "Product"),
            });
          }
        }


        // Coordinate each original product identity inside this transaction.
        // This serializes stock operations with other workflows using the same
        // BillingProduct identity without changing the invoice/customer owner.
        for (const stockItem of stockByProduct.values()) {
          await coordinateProductIdentity({
            productIds: [String(stockItem.productId)],
            ownerId: stockItem.productOwnerId,
            businessProfileId: stockItem.productBusinessProfileId,
            session,
          });
        }

        // ISSUE: Deduct stock and create SALE ledger entries.
        if (action === "ISSUE") {
          for (const stockItem of stockByProduct.values()) {
            const product = await BillingProduct.findOne({
              _id: stockItem.productId,
              ownerId: stockItem.productOwnerId,
              businessProfileId: stockItem.productBusinessProfileId,
              productType: "GOODS",
            }).session(session);

            if (!product) {
              throw new Error(
                `PRODUCT_NOT_FOUND:${stockItem.productName}`
              );
            }

            const currentStock = Number(
              product.currentStock ?? product.openingStock ?? 0
            );

            if (
              !Number.isFinite(currentStock) ||
              currentStock + 0.000001 < stockItem.quantity
            ) {
              throw new Error(
                `INSUFFICIENT_STOCK:${stockItem.productName}: Available stock is ${currentStock}.`
              );
            }

            product.currentStock = roundQuantity(
              currentStock - stockItem.quantity
            );

            await product.save({ session });

            await BillingStockLedger.create(
              [
                {
                  ownerId: stockItem.productOwnerId,
                  businessProfileId: stockItem.productBusinessProfileId,
                  productId: stockItem.productId,
                  movementType: "SALE",
                  referenceModel: "BillingInvoice",
                  referenceId: invoice._id,
                  referenceNumber: invoice.invoiceNumber,
                  quantityIn: 0,
                  quantityOut: stockItem.quantity,
                  balanceAfter: product.currentStock,
                  unit: stockItem.unit,
                  movementDate: invoice.invoiceDate,
                  notes: `Sale against invoice ${invoice.invoiceNumber}`,
                },
              ],
              { session }
            );
          }


          // CUSTOMER LEDGER: Record invoice sale as DEBIT.
const customer = await BillingCustomer.findOne({
  _id: invoice.customerId,
  ownerId: admin.id,
  businessProfileId: invoice.businessProfileId,
}).session(session);

if (!customer) {
  throw new Error("CUSTOMER_NOT_FOUND");
}

const invoiceSaleAmount = Number(invoice.grandTotal || 0);

if (!Number.isFinite(invoiceSaleAmount) || invoiceSaleAmount <= 0) {
  throw new Error("INVALID_INVOICE_AMOUNT");
}

// Prevent duplicate SALE ledger entry.
const existingSaleEntry = await BillingCustomerLedger.findOne({
  ownerId: admin.id,
  businessProfileId: invoice.businessProfileId,
  customerId: customer._id,
  referenceModel: "BillingInvoice",
  referenceId: invoice._id,
  transactionType: "SALE",
}).session(session);

if (!existingSaleEntry) {
  // Opening balance is counted only when it has not
  // already been posted to the customer ledger.
  const openingLedgerEntry = await BillingCustomerLedger.findOne({
    ownerId: admin.id,
    businessProfileId: invoice.businessProfileId,
    customerId: customer._id,
    transactionType: "OPENING_BALANCE",
  }).session(session);

  const openingBalance = openingLedgerEntry
    ? 0
    : Number(customer.openingBalance || 0) *
      (customer.balanceType === "PAYABLE" ? -1 : 1);

  const existingLedgerEntries = await BillingCustomerLedger.find({
    ownerId: admin.id,
    businessProfileId: invoice.businessProfileId,
    customerId: customer._id,
  }).session(session);

  const currentCustomerBalance =
    openingBalance +
    existingLedgerEntries.reduce(
      (total, entry) =>
        total +
        Number(entry.debitAmount || 0) -
        Number(entry.creditAmount || 0),
      0
    );

  const balanceAfter = Math.round(
    (currentCustomerBalance + invoiceSaleAmount + Number.EPSILON) * 100
  ) / 100;

  await BillingCustomerLedger.create(
    [
      {
        ownerId: admin.id,
        businessProfileId: invoice.businessProfileId,
        customerId: customer._id,
        transactionType: "SALE",
        entrySide: "DEBIT",
        referenceModel: "BillingInvoice",
        referenceId: invoice._id,
        referenceNumber: invoice.invoiceNumber,
        debitAmount: invoiceSaleAmount,
        creditAmount: 0,
        balanceAfter,
        transactionDate: invoice.invoiceDate,
        notes: `Sale against invoice ${invoice.invoiceNumber}`,
      },
    ],
    { session }
  );
}


          invoice.status = "ISSUED";
        }

        
        // CANCEL: Restore stock and create SALE_RETURN ledger entries.
        if (action === "CANCEL") {
          for (const stockItem of stockByProduct.values()) {
            const product = await BillingProduct.findOne({
              _id: stockItem.productId,
              ownerId: stockItem.productOwnerId,
              businessProfileId: stockItem.productBusinessProfileId,
              productType: "GOODS",
            }).session(session);

            if (!product) {
              throw new Error(
                `PRODUCT_NOT_FOUND:${stockItem.productName}`
              );
            }

            const currentStock = Number(
              product.currentStock ?? product.openingStock ?? 0
            );

            if (!Number.isFinite(currentStock) || currentStock < 0) {
              throw new Error("INVALID_PRODUCT_STOCK");
            }

            product.currentStock = roundQuantity(
              currentStock + stockItem.quantity
            );

            await product.save({ session });

            await BillingStockLedger.create(
              [
                {
                  ownerId: stockItem.productOwnerId,
                  businessProfileId: stockItem.productBusinessProfileId,
                  productId: stockItem.productId,
                  movementType: "SALE_RETURN",
                  referenceModel: "BillingInvoice",
                  referenceId: invoice._id,
                  referenceNumber: invoice.invoiceNumber,
                  quantityIn: stockItem.quantity,
                  quantityOut: 0,
                  balanceAfter: product.currentStock,
                  unit: stockItem.unit,
                  movementDate: new Date(),
                  notes: `Stock restored after cancellation of ${invoice.invoiceNumber}`,
                },
              ],
              { session }
            );
          }



            // Reverse the original customer SALE debit, if it exists.
const customer = await BillingCustomer.findOne({
  _id: invoice.customerId,
  ownerId: admin.id,
  businessProfileId: invoice.businessProfileId,
}).session(session);

if (!customer) {
  throw new Error("CUSTOMER_NOT_FOUND");
}

const saleEntry = await BillingCustomerLedger.findOne({
  ownerId: admin.id,
  businessProfileId: invoice.businessProfileId,
  customerId: customer._id,
  referenceModel: "BillingInvoice",
  referenceId: invoice._id,
  transactionType: "SALE",
}).session(session);

if (saleEntry) {
  const saleDebit = Number(saleEntry.debitAmount || 0);
  const saleCredit = Number(saleEntry.creditAmount || 0);
  const invoiceAmount = Number(invoice.grandTotal || 0);

  if (
    !Number.isFinite(saleDebit) ||
    !Number.isFinite(saleCredit) ||
    saleDebit <= 0 ||
    saleCredit !== 0 ||
    !Number.isFinite(invoiceAmount) ||
    Math.abs(saleDebit - invoiceAmount) > 0.01
  ) {
    throw new Error("SALE_LEDGER_AMOUNT_MISMATCH");
  }

  const existingReversal = await BillingCustomerLedger.findOne({
    ownerId: admin.id,
    businessProfileId: invoice.businessProfileId,
    customerId: customer._id,
    referenceModel: "BillingInvoice",
    referenceId: invoice._id,
    transactionType: "ADJUSTMENT",
  }).session(session);

  if (existingReversal) {
    throw new Error("INVOICE_LEDGER_ALREADY_REVERSED");
  }

  const openingEntry = await BillingCustomerLedger.findOne({
    ownerId: admin.id,
    businessProfileId: invoice.businessProfileId,
    customerId: customer._id,
    transactionType: "OPENING_BALANCE",
  }).session(session);

  const openingBalance = openingEntry
    ? 0
    : Number(customer.openingBalance || 0) *
      (customer.balanceType === "PAYABLE" ? -1 : 1);

  const ledgerEntries = await BillingCustomerLedger.find({
    ownerId: admin.id,
    businessProfileId: invoice.businessProfileId,
    customerId: customer._id,
  }).session(session);

  const currentBalance =
    openingBalance +
    ledgerEntries.reduce(
      (total, entry) =>
        total +
        Number(entry.debitAmount || 0) -
        Number(entry.creditAmount || 0),
      0
    );

  const balanceAfter = Math.round(
    (currentBalance - saleDebit + Number.EPSILON) * 100
  ) / 100;

  await BillingCustomerLedger.create(
    [
      {
        ownerId: admin.id,
        businessProfileId: invoice.businessProfileId,
        customerId: customer._id,
        transactionType: "ADJUSTMENT",
        entrySide: "CREDIT",
        referenceModel: "BillingInvoice",
        referenceId: invoice._id,
        referenceNumber: invoice.invoiceNumber,
        debitAmount: 0,
        creditAmount: saleDebit,
        balanceAfter,
        transactionDate: new Date(),
        notes: `Sale reversal after cancellation of invoice ${invoice.invoiceNumber}: ${cancellationReason}`,
      },
    ],
    { session }
  );
}

          invoice.status = "CANCELLED";
          invoice.cancellationReason = cancellationReason;
        }

        await invoice.save({ session });
        updatedInvoice = invoice;
      },
      {
        readPreference: "primary",
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      }
    );

    return response(
      true,
      action === "ISSUE"
        ? "Invoice issued successfully. Stock updated."
        : "Invoice cancelled successfully. Stock restored.",
      updatedInvoice
    );
  } catch (error) {
    const message = getErrorMessage(error);

    if (message === "INVOICE_NOT_FOUND") {
      return response(false, "Invoice not found.", null, 404);
    }

    if (message === "ONLY_DRAFT_CAN_BE_ISSUED") {
      return response(
        false,
        "Only draft invoices can be issued.",
        null,
        409
      );
    }

    if (message === "ONLY_ISSUED_CAN_BE_CANCELLED") {
      return response(
        false,
        "Only issued invoices can be cancelled.",
        null,
        409
      );
    }

    if (message.startsWith("INSUFFICIENT_STOCK:")) {
      return response(
        false,
        message.replace("INSUFFICIENT_STOCK:", ""),
        null,
        409
      );
    }

    if (message.startsWith("PRODUCT_NOT_FOUND:")) {
      return response(
        false,
        `Product not found: ${message.replace("PRODUCT_NOT_FOUND:", "")}`,
        null,
        404
      );
    }

    if (message === "INVALID_INVOICE_ITEM") {
      return response(
        false,
        "Invoice contains an invalid product or quantity.",
        null,
        400
      );
    }

    if (message === "INVALID_PRODUCT_IDENTITY") {
      return response(
        false,
        "Invoice contains invalid product ownership details.",
        null,
        400
      );
    }

    if (error instanceof ProductIdentityCoordinationError) {
      return response(false, error.message, null, 409);
    }

    if (message === "INVALID_PRODUCT_STOCK") {
      return response(
        false,
        "Product stock value is invalid.",
        null,
        409
      );
    }

    if (message === "INVOICE_HAS_PAYMENTS") {
      return response(
        false,
        "This invoice has received payment. Reverse or cancel the payment first.",
        null,
        409
      );
    }
    
    if (message === "INVOICE_HAS_PAYMENT_ALLOCATION") {
      return response(
        false,
        "This invoice has a posted payment allocation. Cancel or reverse the payment first.",
        null,
        409
      );
    }
    
    if (message === "INVALID_INVOICE_PAYMENT_STATE") {
      return response(
        false,
        "Invoice payment data is inconsistent. Manual review is required.",
        null,
        409
      );
    }
    
    if (message === "SALE_LEDGER_AMOUNT_MISMATCH") {
      return response(
        false,
        "Invoice and customer SALE ledger amounts do not match. Cancellation blocked.",
        null,
        409
      );
    }
    
    if (message === "INVOICE_LEDGER_ALREADY_REVERSED") {
      return response(
        false,
        "A ledger reversal already exists for this invoice. Manual review is required.",
        null,
        409
      );
    }
    
    if (message === "CUSTOMER_NOT_FOUND") {
      return response(false, "Invoice customer not found.", null, 404);
    }

    console.error("UPDATE INVOICE STATUS ERROR:", error);

    return response(
      false,
      "Something went wrong while updating invoice status.",
      null,
      500
    );
  } finally {
    await session.endSession();
  }
}

// DELETE DRAFT INVOICE ONLY
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await getAdmin();

    if (!admin) {
      return response(false, "Unauthorized access.", null, 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return response(false, "Invalid invoice ID.", null, 400);
    }

    await connectDB();

    session = await mongoose.startSession();

    let deletedInvoiceId: string | null = null;

    await session.withTransaction(async () => {
      if (!session) {
        throw new Error("INVOICE_DELETE_SESSION_NOT_INITIALIZED");
      }

      const invoice = await BillingInvoice.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!invoice) {
        throw new Error("INVOICE_NOT_FOUND");
      }

      if (invoice.status !== "DRAFT") {
        throw new Error("ONLY_DRAFT_INVOICE_CAN_BE_DELETED");
      }

      if (!invoice.businessProfileId) {
        throw new Error("INVOICE_BUSINESS_PROFILE_MISSING");
      }

      // A pending DRAFT invoice reserves every referenced product identity.
      // Use each product's original owner/profile, with invoice ownership as
      // a safe fallback for legacy invoices created before source snapshots.
      const productGroups = new Map<
        string,
        {
          ownerId: string;
          businessProfileId: string;
          productIds: string[];
        }
      >();

      for (const item of invoice.items || []) {
        if (!item?.productId) continue;

        const productId = String(item.productId);
        const productOwnerId = String(item.productOwnerId || invoice.ownerId);
        const productBusinessProfileId = String(
          item.productBusinessProfileId || invoice.businessProfileId
        );

        if (
          !mongoose.Types.ObjectId.isValid(productId) ||
          !mongoose.Types.ObjectId.isValid(productOwnerId) ||
          !mongoose.Types.ObjectId.isValid(productBusinessProfileId)
        ) {
          throw new ProductIdentityCoordinationError(
            `Invalid product identity in invoice: ${productId}`
          );
        }

        const groupKey = `${productOwnerId}:${productBusinessProfileId}`;
        const existingGroup = productGroups.get(groupKey);

        if (existingGroup) {
          if (!existingGroup.productIds.includes(productId)) {
            existingGroup.productIds.push(productId);
          }
        } else {
          productGroups.set(groupKey, {
            ownerId: productOwnerId,
            businessProfileId: productBusinessProfileId,
            productIds: [productId],
          });
        }
      }

      for (const group of productGroups.values()) {
        await coordinateProductIdentity({
          productIds: group.productIds,
          ownerId: group.ownerId,
          businessProfileId: group.businessProfileId,
          session,
        });
      }

      const deleteResult = await BillingInvoice.deleteOne({
        _id: invoice._id,
        ownerId: admin.id,
        businessProfileId: invoice.businessProfileId,
        status: "DRAFT",
      }).session(session);

      if (deleteResult.deletedCount !== 1) {
        throw new Error("INVOICE_DRAFT_DELETE_FAILED");
      }

      deletedInvoiceId = String(invoice._id);
    });

    if (!deletedInvoiceId) {
      throw new Error("INVOICE_DRAFT_DELETE_FAILED");
    }

    return response(
      true,
      "Draft invoice deleted successfully.",
      { _id: deletedInvoiceId }
    );
  } catch (error) {
    const message = getErrorMessage(error);

    if (message === "INVOICE_NOT_FOUND") {
      return response(false, "Invoice not found.", null, 404);
    }

    if (message === "ONLY_DRAFT_INVOICE_CAN_BE_DELETED") {
      return response(
        false,
        "Only draft invoices can be deleted.",
        null,
        409
      );
    }

    if (message === "INVOICE_BUSINESS_PROFILE_MISSING") {
      return response(
        false,
        "Invoice business profile is missing. Manual review is required.",
        null,
        409
      );
    }

    if (message === "INVOICE_DRAFT_DELETE_FAILED") {
      return response(
        false,
        "Draft invoice could not be deleted. Please retry.",
        null,
        409
      );
    }

    if (error instanceof ProductIdentityCoordinationError) {
      return response(false, error.message, null, 409);
    }

    console.error("DELETE DRAFT INVOICE ERROR:", error);

    return response(
      false,
      "Something went wrong while deleting draft invoice.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
