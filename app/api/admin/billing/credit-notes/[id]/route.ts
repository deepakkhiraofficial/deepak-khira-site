
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingCreditNote from "@/models/BillingCreditNote";
import BillingInvoice from "@/models/BillingInvoice";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";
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

function validateCreditNoteTotals(creditNote: any) {
  if (!Array.isArray(creditNote.items) || creditNote.items.length === 0) {
    throw new Error("CREDIT_NOTE_EMPTY");
  }

  let subtotal = 0;
  let discount = 0;
  let taxable = 0;
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  for (const item of creditNote.items) {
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
      throw new Error("INVALID_CREDIT_NOTE_ITEM");
    }

    if (!Number.isInteger(Number(item.invoiceItemIndex)) ||
        Number(item.invoiceItemIndex) < 0) {
      throw new Error("INVALID_INVOICE_ITEM_INDEX");
    }

    const itemSubtotal = roundMoney(values[0] * values[1]);

    if (values[2] > itemSubtotal + 0.01) {
      throw new Error("INVALID_CREDIT_ITEM_DISCOUNT");
    }

    const calculatedTotal = roundMoney(
      values[4] + values[5] + values[6] + values[7]
    );

    if (Math.abs(calculatedTotal - values[8]) > 0.02) {
      throw new Error("CREDIT_ITEM_TOTAL_MISMATCH");
    }

    if (
      creditNote.supplyType === "INTRA_STATE" &&
      values[7] > 0.01
    ) {
      throw new Error("INVALID_INTRA_STATE_TAX");
    }

    if (
      creditNote.supplyType === "INTER_STATE" &&
      (values[5] > 0.01 || values[6] > 0.01)
    ) {
      throw new Error("INVALID_INTER_STATE_TAX");
    }

    subtotal += itemSubtotal;
    discount += values[2];
    taxable += values[4];
    cgst += values[5];
    sgst += values[6];
    igst += values[7];
  }

  subtotal = roundMoney(subtotal);
  discount = roundMoney(discount);
  taxable = roundMoney(taxable);
  cgst = roundMoney(cgst);
  sgst = roundMoney(sgst);
  igst = roundMoney(igst);

  const documentValues = [
    Number(creditNote.subtotal),
    Number(creditNote.totalDiscount),
    Number(creditNote.taxableAmount),
    Number(creditNote.totalCgst),
    Number(creditNote.totalSgst),
    Number(creditNote.totalIgst),
    Number(creditNote.roundOff || 0),
    Number(creditNote.grandTotal),
  ];

  if (!documentValues.every(Number.isFinite)) {
    throw new Error("INVALID_CREDIT_NOTE_TOTALS");
  }

  if (
    Math.abs(subtotal - documentValues[0]) > 0.02 ||
    Math.abs(discount - documentValues[1]) > 0.02 ||
    Math.abs(taxable - documentValues[2]) > 0.02 ||
    Math.abs(cgst - documentValues[3]) > 0.02 ||
    Math.abs(sgst - documentValues[4]) > 0.02 ||
    Math.abs(igst - documentValues[5]) > 0.02
  ) {
    throw new Error("CREDIT_NOTE_TOTALS_MISMATCH");
  }

  if (
    documentValues[0] < 0 ||
    documentValues[1] < 0 ||
    documentValues[2] < 0 ||
    documentValues[3] < 0 ||
    documentValues[4] < 0 ||
    documentValues[5] < 0 ||
    documentValues[6] < -1 ||
    documentValues[6] > 1
  ) {
    throw new Error("INVALID_CREDIT_NOTE_TOTALS");
  }

  const expectedGrandTotal = roundMoney(
    taxable + cgst + sgst + igst + documentValues[6]
  );

  if (
    Math.abs(expectedGrandTotal - documentValues[7]) > 0.02 ||
    documentValues[7] <= 0
  ) {
    throw new Error("INVALID_CREDIT_AMOUNT");
  }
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

// GET: Credit Note details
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
      return respond(false, "Invalid credit note ID.", null, 400);
    }

    const creditNote = await BillingCreditNote.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!creditNote) {
      return respond(false, "Credit note not found.", null, 404);
    }

    return respond(
      true,
      "Credit note fetched successfully.",
      creditNote
    );
  } catch (error) {
    console.error("[CREDIT NOTE GET ERROR]", error);

    return respond(
      false,
      "Unable to fetch credit note.",
      null,
      500
    );
  }
}

// PATCH: ISSUE or CANCEL Credit Note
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
      return respond(false, "Invalid credit note ID.", null, 400);
    }

    const body = await request.json();
    const action = String(body.action || "").trim().toUpperCase();

    if (action === "CANCEL") {
      return respond(
        false,
        "Credit note cancellation is not enabled yet. Reversal and payment checks must be implemented first.",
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

    let issuedCreditNote: any = null;

    await session.withTransaction(
      async () => {
        const creditNote = await BillingCreditNote.findOne({
          _id: id,
          ownerId: admin.id,
        }).session(session);

        if (!creditNote) {
          throw new Error("CREDIT_NOTE_NOT_FOUND");
        }

        if (creditNote.status !== "DRAFT") {
          throw new Error("CREDIT_NOTE_NOT_DRAFT");
        }

        validateCreditNoteTotals(creditNote);

        const invoice = await BillingInvoice.findOne({
          _id: creditNote.invoiceId,
          ownerId: admin.id,
          businessProfileId: creditNote.businessProfileId,
        }).session(session);

        if (!invoice) {
          throw new Error("ORIGINAL_INVOICE_NOT_FOUND");
        }

        if (invoice.status !== "ISSUED") {
          throw new Error("ORIGINAL_INVOICE_NOT_ISSUED");
        }

        if (    
          invoice.customerId.toString() !==
          creditNote.customerId.toString()
        ) {
          throw new Error("CUSTOMER_MISMATCH");
        }

        const customer = await BillingCustomer.findOne({
          _id: creditNote.customerId,
          ownerId: admin.id,
          businessProfileId: creditNote.businessProfileId,
        }).session(session);

        if (!customer) {
          throw new Error("CUSTOMER_NOT_FOUND");
        }

        const creditAmount = roundMoney(
          Number(creditNote.grandTotal)
        );

        if (!Number.isFinite(creditAmount) || creditAmount <= 0) {
          throw new Error("INVALID_CREDIT_AMOUNT");
        }

        // Recheck cumulative quantities against all already-issued notes.
        const issuedNotes = await BillingCreditNote.find({
          ownerId: admin.id,
          businessProfileId: creditNote.businessProfileId,
          invoiceId: invoice._id,
          status: "ISSUED",
        })
          .select("items.invoiceItemIndex items.quantity")
          .session(session)
          .lean();

        const issuedQuantityByIndex = new Map<number, number>();

        for (const note of issuedNotes) {
          for (const item of note.items || []) {
            const index = Number(item.invoiceItemIndex);
            const quantity = Number(item.quantity || 0);

            issuedQuantityByIndex.set(
              index,
              roundMoney(
                (issuedQuantityByIndex.get(index) || 0) + quantity
              )
            );
          }
        }

        for (const item of creditNote.items as any[]) {
          const index = Number(item.invoiceItemIndex);
          const originalItem = invoice.items[index];

          if (!originalItem) {
            throw new Error("ORIGINAL_INVOICE_ITEM_NOT_FOUND");
          }

          if (
            String(originalItem.productId || "") !==
              String(item.productId || "") ||
            originalItem.productType !== item.productType
          ) {
            throw new Error("INVOICE_PRODUCT_MISMATCH");
          }

          const originalQuantity = Number(originalItem.quantity || 0);
          const alreadyIssued =
            issuedQuantityByIndex.get(index) || 0;
          const currentQuantity = Number(item.quantity || 0);

          if (
            !Number.isFinite(currentQuantity) ||
            currentQuantity <= 0 ||
            alreadyIssued + currentQuantity >
              originalQuantity + 0.000001
          ) {
            throw new Error("RETURN_QUANTITY_EXCEEDED");
          }

          issuedQuantityByIndex.set(
            index,
            roundMoney(alreadyIssued + currentQuantity)
          );

          if (
            item.restock === true &&
            item.productType !== "GOODS"
          ) {
            throw new Error("SERVICE_CANNOT_BE_RESTOCKED");
          }
        }

        // Group restock quantities by product.
        const restockByProduct = new Map<
          string,
          { quantity: number; unit: string }
        >();

        for (const item of creditNote.items as any[]) {
          if (
            item.restock !== true ||
            item.productType !== "GOODS"
          ) {
            continue;
          }

          if (!item.productId) {
            throw new Error("RESTOCK_PRODUCT_ID_MISSING");
          }

          const productId = item.productId.toString();
          const existing = restockByProduct.get(productId);

          if (existing) {
            existing.quantity = roundMoney(
              existing.quantity + Number(item.quantity)
            );
          } else {
            restockByProduct.set(productId, {
              quantity: Number(item.quantity),
              unit: item.unit || "PCS",
            });
          }
        }

        // Verify original sale ledger and prevent excess stock returns.
        const saleLedgers = await BillingStockLedger.find({
          ownerId: admin.id,
          businessProfileId: creditNote.businessProfileId,
          referenceModel: "BillingInvoice",
          referenceId: invoice._id,
          movementType: "SALE",
        })
          .session(session)
          .lean();

        const soldQuantityByProduct = new Map<string, number>();

        for (const entry of saleLedgers) {
          const productId = entry.productId.toString();

          soldQuantityByProduct.set(
            productId,
            roundMoney(
              (soldQuantityByProduct.get(productId) || 0) +
                Number(entry.quantityOut || 0)
            )
          );
        }

        // Calculate previously restocked quantities from issued credit notes.
        const allIssuedNotes = await BillingCreditNote.find({
          ownerId: admin.id,
          businessProfileId: creditNote.businessProfileId,
          invoiceId: invoice._id,
          status: "ISSUED",
        })
          .select("items.productId items.productType items.restock items.quantity")
          .session(session)
          .lean();

        const alreadyRestockedByProduct = new Map<string, number>();

        for (const note of allIssuedNotes) {
          for (const item of note.items || []) {
            if (
              item.restock !== true ||
              item.productType !== "GOODS" ||
              !item.productId
            ) {
              continue;
            }

            const productId = item.productId.toString();

            alreadyRestockedByProduct.set(
              productId,
              roundMoney(
                (alreadyRestockedByProduct.get(productId) || 0) +
                  Number(item.quantity || 0)
              )
            );
          }
        }

        for (const [productId, returnData] of restockByProduct) {
          const soldQuantity =
            soldQuantityByProduct.get(productId) || 0;

          const alreadyRestocked =
            alreadyRestockedByProduct.get(productId) || 0;

          if (
            soldQuantity <= 0 ||
            alreadyRestocked + returnData.quantity >
              soldQuantity + 0.000001
          ) {
            throw new Error("ORIGINAL_SALE_STOCK_LEDGER_INVALID");
          }

          const product = await BillingProduct.findOne({
            _id: productId,
            ownerId: admin.id,
            businessProfileId: creditNote.businessProfileId,
            productType: "GOODS",
          }).session(session);

          if (!product) {
            throw new Error("RESTOCK_PRODUCT_NOT_FOUND");
          }

          const currentStock = Number(product.currentStock);

          if (!Number.isFinite(currentStock) || currentStock < 0) {
            throw new Error("INVALID_CURRENT_STOCK");
          }

          const newStock = roundMoney(
            currentStock + returnData.quantity
          );

          product.currentStock = newStock;
          await product.save({ session });

          await BillingStockLedger.create(
            [
              {
                ownerId: admin.id,
                businessProfileId: creditNote.businessProfileId,
                productId: product._id,
                movementType: "SALE_RETURN",
                referenceModel: "BillingCreditNote",
                referenceId: creditNote._id,
                quantityIn: returnData.quantity,
                quantityOut: 0,
                balanceAfter: newStock,
                unit: returnData.unit,
                movementDate: creditNote.creditNoteDate,
              },
            ],
            { session }
          );
        }

        // Check for an existing customer ledger posting.
        const existingLedger = await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: creditNote.businessProfileId,
          customerId: creditNote.customerId,
          referenceModel: "BillingCreditNote",
          referenceId: creditNote._id,
          transactionType: "CREDIT_NOTE",
        }).session(session);

        if (existingLedger) {
          throw new Error("CREDIT_NOTE_LEDGER_ALREADY_EXISTS");
        }

        // Calculate customer balance.
        const openingLedger = await BillingCustomerLedger.findOne({
          ownerId: admin.id,
          businessProfileId: creditNote.businessProfileId,
          customerId: creditNote.customerId,
          transactionType: "OPENING_BALANCE",
        }).session(session);

        const ledgerTotals = await BillingCustomerLedger.aggregate([
          {
            $match: {
              ownerId: new mongoose.Types.ObjectId(admin.id),
              businessProfileId: creditNote.businessProfileId,
              customerId: creditNote.customerId,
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
          previousBalance - creditAmount
        );

        await BillingCustomerLedger.create(
          [
            {
              ownerId: admin.id,
              businessProfileId: creditNote.businessProfileId,
              customerId: creditNote.customerId,
              transactionType: "CREDIT_NOTE",
              entrySide: "CREDIT",
              referenceModel: "BillingCreditNote",
              referenceId: creditNote._id,
              referenceNumber: creditNote.creditNoteNumber,
              debitAmount: 0,
              creditAmount: creditAmount,
              balanceAfter: newCustomerBalance,
              transactionDate: creditNote.creditNoteDate,
              notes: `Credit note issued against invoice ${invoice.invoiceNumber}`,
            },
          ],
          { session }
        );

        // Update invoice credited amount and outstanding balance.
        const currentCreditedAmount = Number(
          invoice.creditedAmount || 0
        );
        
        const currentDebitedAmount = Number(
          invoice.debitedAmount || 0
        );
        
        const amountPaid = Number(invoice.amountPaid || 0);
        const grandTotal = Number(invoice.grandTotal);
        
        if (
          ![
            currentCreditedAmount,
            currentDebitedAmount,
            amountPaid,
            grandTotal,
          ].every(Number.isFinite) ||
          currentCreditedAmount < 0 ||
          currentDebitedAmount < 0 ||
          amountPaid < 0 ||
          grandTotal <= 0
        ) {
          throw new Error("INVALID_INVOICE_BALANCE");
        }
        
        const newCreditedAmount = roundMoney(
          currentCreditedAmount + creditAmount
        );

        // const amountPaid = Number(invoice.amountPaid || 0);


        if (
          newCreditedAmount >
          Number(invoice.grandTotal) + 0.01
        ) {
          throw new Error("CREDIT_EXCEEDS_INVOICE_TOTAL");
        }

        const newBalanceDue = roundMoney(
          Math.max(
            0,
            grandTotal +
              currentDebitedAmount -
              amountPaid -
              newCreditedAmount
          )
        );

        invoice.creditedAmount = newCreditedAmount;
        invoice.balanceDue = newBalanceDue;

        invoice.paymentStatus =
          newBalanceDue <= 0
            ? "PAID"
            : amountPaid > 0 || newCreditedAmount > 0
              ? "PARTIAL"
              : "UNPAID";

        await invoice.save({ session });

        // Mark credit note issued only after all postings succeed.
        creditNote.status = "ISSUED";
        await creditNote.save({ session });

        issuedCreditNote = creditNote.toObject();
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      }
    );

    return respond(
      true,
      "Credit note issued successfully. Stock, customer ledger and invoice balance updated.",
      issuedCreditNote
    );
  } catch (error: any) {
    console.error("[CREDIT NOTE ISSUE ERROR]", error);

    const errors: Record<string, { message: string; status: number }> = {
      // Credit Note validation
      CREDIT_NOTE_NOT_FOUND: {
        message: "Credit note not found.",
        status: 404,
      },
      CREDIT_NOTE_NOT_DRAFT: {
        message: "Only DRAFT credit notes can be issued.",
        status: 400,
      },
      CREDIT_NOTE_EMPTY: {
        message: "Credit note has no items.",
        status: 400,
      },
    
      // Credit Note item validation
      INVALID_CREDIT_NOTE_ITEM: {
        message: "Credit note contains invalid item amounts.",
        status: 400,
      },
      INVALID_INVOICE_ITEM_INDEX: {
        message: "Invalid original invoice item reference.",
        status: 400,
      },
      INVALID_CREDIT_ITEM_DISCOUNT: {
        message: "Credit note item discount is invalid.",
        status: 400,
      },
      CREDIT_ITEM_TOTAL_MISMATCH: {
        message: "Credit note item total does not match its tax breakup.",
        status: 400,
      },
      INVALID_CREDIT_NOTE_TOTALS: {
        message: "Credit note document totals are invalid.",
        status: 400,
      },
      CREDIT_NOTE_TOTALS_MISMATCH: {
        message: "Credit note totals do not match its item calculations.",
        status: 400,
      },
    
      // Original Invoice validation
      ORIGINAL_INVOICE_NOT_FOUND: {
        message: "Original invoice not found.",
        status: 404,
      },
      ORIGINAL_INVOICE_NOT_ISSUED: {
        message: "Original invoice must be ISSUED.",
        status: 400,
      },
      ORIGINAL_INVOICE_ITEM_NOT_FOUND: {
        message: "An original invoice item could not be found.",
        status: 400,
      },
      INVOICE_PRODUCT_MISMATCH: {
        message: "Credit note product or product type does not match the original invoice item.",
        status: 400,
      },
      INVALID_INVOICE_BALANCE: {
        message: "Original invoice payment, credit, debit or total amount is invalid.",
        status: 400,
      },
    
      // Customer validation
      CUSTOMER_MISMATCH: {
        message: "Credit note customer does not match original invoice.",
        status: 400,
      },
      CUSTOMER_NOT_FOUND: {
        message: "Customer not found.",
        status: 404,
      },
    
      // Credit amount validation
      INVALID_CREDIT_AMOUNT: {
        message: "Credit note amount is invalid.",
        status: 400,
      },
      CREDIT_EXCEEDS_INVOICE_TOTAL: {
        message: "Total credit notes cannot exceed the original invoice total.",
        status: 400,
      },
    
      // GST validation
      INVALID_INTRA_STATE_TAX: {
        message: "Intra-state credit note cannot contain IGST.",
        status: 400,
      },
      INVALID_INTER_STATE_TAX: {
        message: "Inter-state credit note cannot contain CGST or SGST.",
        status: 400,
      },
    
      // Return quantity validation
      RETURN_QUANTITY_EXCEEDED: {
        message: "Total issued return quantity exceeds original invoice quantity.",
        status: 400,
      },
    
      // Stock validation
      SERVICE_CANNOT_BE_RESTOCKED: {
        message: "Service items cannot be restocked.",
        status: 400,
      },
      RESTOCK_PRODUCT_ID_MISSING: {
        message: "A restock item is missing its product ID.",
        status: 400,
      },
      ORIGINAL_SALE_STOCK_LEDGER_INVALID: {
        message: "Original SALE stock ledger is missing or return quantity exceeds sold quantity. Please review stock records.",
        status: 409,
      },
      RESTOCK_PRODUCT_NOT_FOUND: {
        message: "A restock product was not found.",
        status: 404,
      },
      INVALID_CURRENT_STOCK: {
        message: "Product current stock is invalid.",
        status: 400,
      },
    
      // Customer Ledger validation
      CREDIT_NOTE_LEDGER_ALREADY_EXISTS: {
        message: "Customer ledger entry already exists for this credit note.",
        status: 409,
      },
    
      // Duplicate transaction
      // MongoDB duplicate key errors are handled separately using error.code === 11000.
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
        "Duplicate ledger or stock transaction detected. No changes were committed.",
        null,
        409
      );
    }

    return respond(
      false,
      "Unable to issue credit note. Transaction was rolled back.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
