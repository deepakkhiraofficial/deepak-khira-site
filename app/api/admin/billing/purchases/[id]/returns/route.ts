
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingPurchase from "@/models/BillingPurchase";
import BillingPurchaseReturn from "@/models/BillingPurchaseReturn";
import BillingPurchaseReturnCounter from "@/models/BillingPurchaseReturnCounter";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";
import BillingSupplier from "@/models/BillingSupplier";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";

const round2 = (value: number) =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const getFinancialYear = (date: Date) => {
  const year = date.getFullYear();
  const month = date.getMonth();

  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;

  return `${startYear}-${endYear}`;
};

type ReturnRequestItem = {
  purchaseItemId: string;
  quantity: number;
};

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await connectDB();

  const admin = await getAuthUser("admin-token");

  if (!admin || admin.role !== "admin") {
    return NextResponse.json(
      { success: false, message: "Unauthorized access." },
      { status: 401 }
    );
  }

  const { id } = await params;

  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json(
      { success: false, message: "Invalid purchase ID." },
      { status: 400 }
    );
  }

  let body: {
    items?: ReturnRequestItem[];
    returnDate?: string;
    supplierCreditNoteNumber?: string;
    notes?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      {
        success: false,
        message: "At least one return item is required.",
      },
      { status: 400 }
    );
  }
  
  const requestedItems = body.items;

  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    return NextResponse.json(
      { success: false, message: "At least one return item is required." },
      { status: 400 }
    );
  }

  // Validate requested items and prevent duplicate purchase item IDs.
  const seenItemIds = new Set<string>();

  for (const item of requestedItems) {
    if (
      !item.purchaseItemId ||
      !mongoose.isValidObjectId(item.purchaseItemId) ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Every item needs a valid purchaseItemId and positive quantity.",
        },
        { status: 400 }
      );
    }

    const itemId = item.purchaseItemId.toString();

    if (seenItemIds.has(itemId)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Duplicate purchase item IDs are not allowed. Combine their quantities.",
        },
        { status: 400 }
      );
    }

    seenItemIds.add(itemId);
  }

  const returnDate = body.returnDate
    ? new Date(body.returnDate)
    : new Date();

  if (Number.isNaN(returnDate.getTime())) {
    return NextResponse.json(
      { success: false, message: "Invalid return date." },
      { status: 400 }
    );
  }

  if (
    body.supplierCreditNoteNumber !== undefined &&
    typeof body.supplierCreditNoteNumber !== "string"
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid supplier credit note number.",
      },
      { status: 400 }
    );
  }

  if (body.notes !== undefined && typeof body.notes !== "string") {
    return NextResponse.json(
      { success: false, message: "Invalid notes." },
      { status: 400 }
    );
  }

  const session = await mongoose.startSession();

  let createdReturn: any = null;

  try {
    await session.withTransaction(async () => {
      // 1. Find purchase.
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

      // 2. Find supplier.
      const supplier = await BillingSupplier.findOne({
        _id: purchase.supplierId,
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
      }).session(session);

      if (!supplier) {
        throw new Error("SUPPLIER_NOT_FOUND");
      }

      // 3. Write to purchase document to serialize concurrent returns.
      const lockResult = await BillingPurchase.updateOne(
        {
          _id: purchase._id,
          ownerId: admin.id,
          purchaseStatus: "RECEIVED",
        },
        {
          $inc: { returnVersion: 1 },
        },
        { session }
      );

      if (lockResult.matchedCount !== 1) {
        throw new Error("PURCHASE_NOT_FOUND");
      }

      // Generate one ID for this return document and all its ledger entries.
      const returnId = new mongoose.Types.ObjectId();

      // 4. Find previous completed returns.
      const previousReturns = await BillingPurchaseReturn.find({
        purchaseId: purchase._id,
        ownerId: admin.id,
        returnStatus: "COMPLETED",
      })
        .select("items.purchaseItemId items.quantity")
        .session(session)
        .lean();

      const returnedQuantities = new Map<string, number>();

      for (const previousReturn of previousReturns) {
        for (const returnedItem of previousReturn.items || []) {
          const key = returnedItem.purchaseItemId.toString();

          returnedQuantities.set(
            key,
            (returnedQuantities.get(key) || 0) +
              Number(returnedItem.quantity || 0)
          );
        }
      }

      const purchaseItems = purchase.items as any[];
      const returnItems: any[] = [];

      let subtotal = 0;
      let totalDiscount = 0;
      let taxableValue = 0;
      let totalCgst = 0;
      let totalSgst = 0;
      let totalIgst = 0;
      let totalTax = 0;
      let grandTotal = 0;

      // 5. Validate items and calculate return GST from original purchase.
      for (const requestedItem of requestedItems) {
        const originalItem = purchaseItems.find(
          (item) =>
            item._id.toString() ===
            requestedItem.purchaseItemId.toString()
        );

        if (!originalItem) {
          throw new Error("PURCHASE_ITEM_NOT_FOUND");
        }

        const originalQuantity = Number(originalItem.quantity);
        const requestedQuantity = Number(requestedItem.quantity);

        if (
          !Number.isFinite(originalQuantity) ||
          originalQuantity <= 0
        ) {
          throw new Error("INVALID_ORIGINAL_QUANTITY");
        }

        const alreadyReturned =
          returnedQuantities.get(originalItem._id.toString()) || 0;

        const remainingQuantity = Math.max(
          0,
          round2(originalQuantity - alreadyReturned)
        );

        if (requestedQuantity > remainingQuantity + 0.000001) {
          throw new Error(
            `RETURN_QUANTITY_EXCEEDED:${originalItem.productName}: Remaining quantity is ${remainingQuantity}.`
          );
        }

        const ratio = requestedQuantity / originalQuantity;

        // Calculate amounts proportionally from original purchase item.
        const lineSubtotal = round2(
          Number(originalItem.rate) * requestedQuantity
        );

        const lineDiscount = round2(
          Number(originalItem.discount || 0) * ratio
        );

        const lineTaxableValue = round2(
          Number(originalItem.taxableValue) * ratio
        );

        const lineCgst = round2(
          Number(originalItem.cgstAmount || 0) * ratio
        );

        const lineSgst = round2(
          Number(originalItem.sgstAmount || 0) * ratio
        );

        const lineIgst = round2(
          Number(originalItem.igstAmount || 0) * ratio
        );

        const lineTax = round2(
          Number(originalItem.totalTax || 0) * ratio
        );

        const lineTotal = round2(
          Number(originalItem.lineTotal) * ratio
        );

        returnItems.push({
          purchaseItemId: originalItem._id,
          productId: originalItem.productId,
          productName: originalItem.productName,
          sku: originalItem.sku || "",
          hsnSacCode: originalItem.hsnSacCode,
          unit: originalItem.unit,
          quantity: requestedQuantity,
          rate: Number(originalItem.rate),
          discount: lineDiscount,
          taxableValue: lineTaxableValue,
          gstRate: Number(originalItem.gstRate),
          cgstAmount: lineCgst,
          sgstAmount: lineSgst,
          igstAmount: lineIgst,
          totalTax: lineTax,
          lineTotal,
          taxType: originalItem.taxType,
        });

        subtotal += lineSubtotal;
        totalDiscount += lineDiscount;
        taxableValue += lineTaxableValue;
        totalCgst += lineCgst;
        totalSgst += lineSgst;
        totalIgst += lineIgst;
        totalTax += lineTax;
        grandTotal += lineTotal;
      }

      // 6. Round final amounts.
      subtotal = round2(subtotal);
      totalDiscount = round2(totalDiscount);
      taxableValue = round2(taxableValue);
      totalCgst = round2(totalCgst);
      totalSgst = round2(totalSgst);
      totalIgst = round2(totalIgst);
      totalTax = round2(totalTax);
      grandTotal = round2(grandTotal);

      if (grandTotal <= 0) {
        throw new Error("INVALID_RETURN_AMOUNT");
      }

      // 7. Group quantities by product.
      // This prevents duplicate Stock Ledger entries when the same
      // product exists in multiple purchase lines.
      const stockByProduct = new Map<
        string,
        {
          productId: mongoose.Types.ObjectId;
          quantity: number;
          unit: string;
          productName: string;
        }
      >();

      for (const item of returnItems) {
        const key = item.productId.toString();
        const existing = stockByProduct.get(key);

        if (existing) {
          existing.quantity = round2(
            existing.quantity + Number(item.quantity)
          );
        } else {
          stockByProduct.set(key, {
            productId: item.productId,
            quantity: Number(item.quantity),
            unit: item.unit,
            productName: item.productName,
          });
        }
      }

      // 8. Generate return number.
      const financialYear = getFinancialYear(returnDate);

      const counter = await BillingPurchaseReturnCounter.findOneAndUpdate(
        {
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          financialYear,
        },
        { $inc: { sequence: 1 } },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
          session,
        }
      );

      const returnNumber =
        `PR-${financialYear}-${String(counter.sequence).padStart(4, "0")}`;

      // 9. Create purchase return document.
      const purchaseReturn = new BillingPurchaseReturn({
        _id: returnId,
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
        purchaseId: purchase._id,
        supplierId: purchase.supplierId,
        returnNumber,
        supplierCreditNoteNumber:
          body.supplierCreditNoteNumber?.trim() || "",
        returnDate,
        supplier: purchase.supplier,
        placeOfSupply: purchase.placeOfSupply,
        supplyType: purchase.supplyType,
        items: returnItems,
        subtotal,
        totalDiscount,
        taxableValue,
        totalCgst,
        totalSgst,
        totalIgst,
        totalTax,
        otherCharges: 0,
        roundOff: 0,
        grandTotal,
        returnStatus: "COMPLETED",
        notes: body.notes?.trim() || "",
      });

      await purchaseReturn.save({ session });

      // 10. Reduce stock and create ONE ledger entry per product.
      for (const stockItem of stockByProduct.values()) {
        const product = await BillingProduct.findOne({
          _id: stockItem.productId,
          ownerId: admin.id,
          businessProfileId: purchase.businessProfileId,
          productType: "GOODS",
        }).session(session);

        if (!product) {
          throw new Error(
            `PRODUCT_NOT_FOUND:${stockItem.productName}`
          );
        }

        const currentStock =
          typeof product.currentStock === "number"
            ? product.currentStock
            : Number(product.openingStock || 0);

        if (currentStock + 0.000001 < stockItem.quantity) {
          throw new Error(
            `INSUFFICIENT_STOCK:${stockItem.productName}: Available stock is ${currentStock}.`
          );
        }

        product.currentStock = round2(
          currentStock - stockItem.quantity
        );

        await product.save({ session });

        await BillingStockLedger.create(
          [
            {
              ownerId: admin.id,
              businessProfileId: purchase.businessProfileId,
              productId: stockItem.productId,
              movementType: "PURCHASE_RETURN",
              referenceModel: "BillingPurchaseReturn",
              referenceId: returnId,
              referenceNumber: returnNumber,
              quantityIn: 0,
              quantityOut: stockItem.quantity,
              balanceAfter: product.currentStock,
              unit: stockItem.unit,
              movementDate: returnDate,
              notes: `Purchase return ${returnNumber}`,
            },
          ],
          { session }
        );
      }

      // 11. Calculate supplier ledger balance.
      // PAYABLE opening balance is positive; ADVANCE is negative.
      const openingLedger = await BillingSupplierLedger.findOne({
        ownerId: admin.id,
        businessProfileId: purchase.businessProfileId,
        supplierId: supplier._id,
        transactionType: "OPENING_BALANCE",
      })
        .session(session)
        .lean();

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

      const totalDebit = Number(
        ledgerTotals[0]?.totalDebit || 0
      );

      const totalCredit = Number(
        ledgerTotals[0]?.totalCredit || 0
      );

      let openingContribution = 0;

      if (!openingLedger) {
        const openingBalance = Number(
          supplier.openingBalance || 0
        );

        openingContribution =
          supplier.balanceType === "ADVANCE"
            ? -openingBalance
            : openingBalance;
      }

      const balanceBeforeReturn = round2(
        openingContribution + totalCredit - totalDebit
      );

      const balanceAfterReturn = round2(
        balanceBeforeReturn - grandTotal
      );

      // 12. Create supplier ledger DEBIT entry.
      await BillingSupplierLedger.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: purchase.businessProfileId,
            supplierId: supplier._id,
            transactionType: "PURCHASE_RETURN",
            entrySide: "DEBIT",
            referenceModel: "BillingPurchaseReturn",
            referenceId: returnId,
            referenceNumber: returnNumber,
            debitAmount: grandTotal,
            creditAmount: 0,
            balanceAfter: balanceAfterReturn,
            transactionDate: returnDate,
            notes: `Purchase return against ${purchase.purchaseNumber}`,
          },
        ],
        { session }
      );

      // 13. Update purchase return total and balance due.
      const newReturnedTotal = round2(
        Number(purchase.returnedTotal || 0) + grandTotal
      );

      purchase.returnedTotal = newReturnedTotal;

      purchase.balanceDue = Math.max(
        0,
        round2(
          Number(purchase.grandTotal) -
            Number(purchase.amountPaid || 0) -
            newReturnedTotal
        )
      );

      await purchase.save({ session });

      // 14. Prepare API response.
      createdReturn = {
        _id: purchaseReturn._id,
        returnNumber,
        purchaseNumber: purchase.purchaseNumber,
        supplierName: supplier.supplierName,
        subtotal,
        totalDiscount,
        taxableValue,
        totalCgst,
        totalSgst,
        totalIgst,
        totalTax,
        grandTotal,
        returnedTotal: newReturnedTotal,
        purchaseBalanceDue: purchase.balanceDue,
        supplierBalanceAfter: balanceAfterReturn,
        items: returnItems,
      };
    });

    return NextResponse.json(
      {
        success: true,
        message: "Purchase return created successfully.",
        data: createdReturn,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("PURCHASE_RETURN_CREATE_ERROR:", error);

    const message = String(error?.message || "");

    if (message === "PURCHASE_NOT_FOUND") {
      return NextResponse.json(
        { success: false, message: "Purchase not found." },
        { status: 404 }
      );
    }

    if (message === "PURCHASE_NOT_RECEIVED") {
      return NextResponse.json(
        {
          success: false,
          message: "Only received purchase bills can be returned.",
        },
        { status: 400 }
      );
    }

    if (message === "SUPPLIER_NOT_FOUND") {
      return NextResponse.json(
        { success: false, message: "Supplier not found." },
        { status: 404 }
      );
    }

    if (message === "PURCHASE_ITEM_NOT_FOUND") {
      return NextResponse.json(
        {
          success: false,
          message: "A selected item does not belong to this purchase.",
        },
        { status: 400 }
      );
    }

    if (message === "INVALID_ORIGINAL_QUANTITY") {
      return NextResponse.json(
        {
          success: false,
          message: "Original purchase item quantity is invalid.",
        },
        { status: 400 }
      );
    }

    if (message === "INVALID_RETURN_AMOUNT") {
      return NextResponse.json(
        {
          success: false,
          message: "Return amount must be greater than zero.",
        },
        { status: 400 }
      );
    }

    if (message.startsWith("RETURN_QUANTITY_EXCEEDED:")) {
      return NextResponse.json(
        {
          success: false,
          message: message.replace("RETURN_QUANTITY_EXCEEDED:", ""),
        },
        { status: 400 }
      );
    }

    if (message.startsWith("INSUFFICIENT_STOCK:")) {
      return NextResponse.json(
        {
          success: false,
          message: message.replace("INSUFFICIENT_STOCK:", ""),
        },
        { status: 400 }
      );
    }

    if (message.startsWith("PRODUCT_NOT_FOUND:")) {
      return NextResponse.json(
        {
          success: false,
          message: message.replace("PRODUCT_NOT_FOUND:", ""),
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create purchase return.",
        error:
          process.env.NODE_ENV === "development"
            ? message
            : undefined,
      },
      { status: 500 }
    );
  } finally {
    await session.endSession();
  }
}
