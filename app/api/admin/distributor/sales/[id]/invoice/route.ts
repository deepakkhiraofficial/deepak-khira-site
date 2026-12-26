import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BillingSalesOrder from "@/models/BillingSalesOrder";
import BillingInvoice from "@/models/BillingInvoice";
import BillingInvoiceCounter from "@/models/BillingInvoiceCounter";
import BusinessProfile from "@/models/BusinessProfile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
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

export async function POST(
  _request: NextRequest,
  { params }: RouteContext
) {
  let session: mongoose.ClientSession | null = null;

  try {
    // 1. Admin authentication and invoice-management permission
    const admin = await requireAdminPermission(
      "admin.distributor.invoices.manage"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    // 2. Validate Sales Order ID
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid sales order ID.", null, 400);
    }

    await connectDB();

    // 3. Start MongoDB transaction
    session = await mongoose.startSession();

    let createdInvoice: any = null;

    await session.withTransaction(async () => {
      // 4. Find confirmed Sales Order
      const order = await BillingSalesOrder.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!order) {
        throw new Error("SALES_ORDER_NOT_FOUND");
      }

      if (order.status === "INVOICED" || order.invoiceId) {
        throw new Error("SALES_ORDER_ALREADY_INVOICED");
      }

      if (order.status !== "CONFIRMED") {
        throw new Error("SALES_ORDER_NOT_CONFIRMED");
      }

      if (!order.items || order.items.length === 0) {
        throw new Error("SALES_ORDER_HAS_NO_ITEMS");
      }

      // 5. Get active business profile
      const business = await BusinessProfile.findOne({
        _id: order.businessProfileId,
        ownerId: admin.id,
        isActive: true,
      })
        .session(session)
        .lean();

      if (!business) {
        throw new Error("BUSINESS_PROFILE_NOT_FOUND");
      }

      // 6. Generate invoice number using atomic counter
      const invoiceDate = new Date();
      const year = invoiceDate.getFullYear();

      const counter = await BillingInvoiceCounter.findOneAndUpdate(
        {
          ownerId: admin.id,
          businessProfileId: order.businessProfileId,
          year,
        },
        {
          $inc: { sequence: 1 },
          $setOnInsert: {
            ownerId: admin.id,
            businessProfileId: order.businessProfileId,
            year,
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!counter) {
        throw new Error("INVOICE_NUMBER_GENERATION_FAILED");
      }

      const invoiceNumber =
        `INV-${year}-${String(counter.sequence).padStart(4, "0")}`;

      // 7. Create seller snapshot
      const sellerSnapshot = {
        legalName: business.legalName,
        tradeName: business.tradeName,
        gstin: business.gstin,
        pan: business.pan,
        phone: business.phone,
        email: business.email,
        address: business.address,
        city: business.city,
        district: business.district,
        state: business.state,
        stateCode: business.stateCode,
        pincode: business.pincode,
        country: business.country,
        bankDetails: business.bankDetails,
      };

      // 8. Copy saved Sales Order item snapshots.
      // Do NOT read live product prices or recalculate GST.
      const invoiceItems = order.items.map((item: any) => ({
        productId: item.productId ?? null,
        productOwnerId: item.productOwnerId ?? null,
        productBusinessProfileId: item.productBusinessProfileId ?? null,
        name: item.name,
        description: item.description || "",
        sku: item.sku || "",
        brand: item.brand || "",
        hsnSacCode: item.hsnSacCode || "",
        productType: item.productType || "GOODS",
        quantity: item.quantity,
        unit: item.unit || "PCS",
        rate: item.rate,
        discount: item.discount || 0,
        gstRate: item.gstRate || 0,
        taxableValue: item.taxableValue,
        cgstAmount: item.cgstAmount || 0,
        sgstAmount: item.sgstAmount || 0,
        igstAmount: item.igstAmount || 0,
        totalAmount: item.totalAmount,
        taxType: item.taxType || "EXCLUSIVE",
      }));

      // 9. Create DRAFT invoice
      const invoices = await BillingInvoice.create(
        [
          {
            ownerId: admin.id,
            businessProfileId: order.businessProfileId,
            customerId: order.customerId,

            invoiceNumber,
            salesOrderId: order._id,
            invoiceDate,
            dueDate: null,

            invoiceType: "TAX_INVOICE",
            status: "DRAFT",

            sellerSnapshot,
            customerSnapshot: order.customerSnapshot,

            placeOfSupply: order.placeOfSupply || "",
            placeOfSupplyStateCode:
              order.placeOfSupplyStateCode || "",
            supplyType: order.supplyType,

            items: invoiceItems,

            subtotal: order.subtotal,
            totalDiscount: order.totalDiscount,
            taxableAmount: order.taxableAmount,
            totalCgst: order.totalCgst,
            totalSgst: order.totalSgst,
            totalIgst: order.totalIgst,
            roundOff: order.roundOff,
            grandTotal: order.grandTotal,

            amountPaid: 0,
            creditedAmount: 0,
            debitedAmount: 0,
            balanceDue: order.grandTotal,
            paymentStatus: "UNPAID",

            notes: order.notes || "",
            terms: order.terms || business.invoiceSettings?.terms || "",
          },
        ],
        { session }
      );

      createdInvoice = invoices[0];

      console.log("[INVOICE CREATE DEBUG]", {
        database: mongoose.connection.name,
        collection: BillingInvoice.collection.name,
        invoiceId: createdInvoice?._id?.toString(),
        invoiceNumber: createdInvoice?.invoiceNumber,
        isNew: createdInvoice?.isNew,
      });

      // 10. Mark Sales Order as INVOICED
      const updatedOrder = await BillingSalesOrder.findOneAndUpdate(
        {
          _id: order._id,
          ownerId: admin.id,
          status: "CONFIRMED",
          invoiceId: null,
        },
        {
          $set: {
            status: "INVOICED",
            invoiceId: createdInvoice._id,
            invoiceNumber: createdInvoice.invoiceNumber,
            invoicedAt: new Date(),
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedOrder) {
        throw new Error("SALES_ORDER_UPDATE_FAILED");
      }
    });

    const savedInvoiceCheck = createdInvoice
  ? await BillingInvoice.findById(createdInvoice._id).lean()
  : null;

console.log("[INVOICE COMMIT CHECK]", {
  database: mongoose.connection.name,
  invoiceId: createdInvoice?._id?.toString(),
  foundAfterTransaction: !!savedInvoiceCheck,
});

    return respond(
      true,
      "Invoice generated successfully as DRAFT. Stock has not been deducted.",
      createdInvoice,
      201
    );
  } catch (error: any) {
    const errorMessage = error?.message || "";

    if (errorMessage === "SALES_ORDER_NOT_FOUND") {
      return respond(false, "Sales order not found.", null, 404);
    }

    if (errorMessage === "SALES_ORDER_ALREADY_INVOICED") {
      return respond(
        false,
        "This sales order already has an invoice.",
        null,
        409
      );
    }

    if (errorMessage === "SALES_ORDER_NOT_CONFIRMED") {
      return respond(
        false,
        "Only confirmed sales orders can be invoiced.",
        null,
        409
      );
    }

    if (errorMessage === "SALES_ORDER_HAS_NO_ITEMS") {
      return respond(false, "Sales order has no items.", null, 400);
    }

    if (errorMessage === "BUSINESS_PROFILE_NOT_FOUND") {
      return respond(false, "Active business profile not found.", null, 404);
    }

    if (errorMessage === "INVOICE_NUMBER_GENERATION_FAILED") {
      return respond(false, "Unable to generate invoice number.", null, 500);
    }

    if (errorMessage === "SALES_ORDER_UPDATE_FAILED") {
      return respond(
        false,
        "Unable to link invoice with sales order.",
        null,
        409
      );
    }

    if (error?.code === 11000) {
      return respond(
        false,
        "Duplicate invoice detected. Please refresh and check the sales order.",
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400);
    }

    console.error("[SALES ORDER INVOICE GENERATION]", error);

    return respond(
      false,
      "Unable to generate invoice. Please try again.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
