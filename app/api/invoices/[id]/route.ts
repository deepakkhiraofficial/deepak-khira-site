
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

import connectDB from "@/lib/db";
import { requireUser } from "@/lib/auth";

import Product from "@/models/Product";
import Customer from "@/models/Customer";
import BusinessProfile from "@/models/BusinessProfile";
import Invoice from "@/models/Invoice";

import {
  calculateGSTInvoice,
  type GSTItemInput,
  type RoundOffMode,
} from "@/utils/gstCalculator";

// --------------------------------------------------
// TYPES & HELPERS
// --------------------------------------------------

class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

function isValidObjectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Types.ObjectId.isValid(value)
  );
}

function addressText(address: any): string {
  return [
    address?.addressLine1,
    address?.addressLine2,
  ]
    .filter(Boolean)
    .join(", ");
}

// --------------------------------------------------
// PATCH: UPDATE DRAFT INVOICE
// --------------------------------------------------

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Authentication
    const user = await requireUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const { id } = await context.params;

    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid invoice ID" },
        { status: 400 }
      );
    }

    const body = await request.json();

    // Find invoice belonging to current user
    const invoice = await Invoice.findOne({
      _id: id,
      ownerId: user.id,
    });

    if (!invoice) {
      return NextResponse.json(
        { success: false, message: "Invoice not found" },
        { status: 404 }
      );
    }

    // Only draft invoices can be edited
    if (invoice.invoiceStatus !== "DRAFT") {
      return NextResponse.json(
        {
          success: false,
          message: "Only DRAFT invoices can be updated",
        },
        { status: 409 }
      );
    }

    // Verify business profile
    const business = await BusinessProfile.findOne({
      _id: invoice.businessProfileId,
      ownerId: user.id,
      isActive: true,
    }).lean();

    if (!business) {
      return NextResponse.json(
        { success: false, message: "Business profile not found" },
        { status: 404 }
      );
    }

    // Validate items
    const { items } = body;

    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestError(
        "At least one invoice item is required"
      );
    }

    if (items.length > 100) {
      throw new BadRequestError(
        "Maximum 100 items are allowed"
      );
    }

    // Validate round-off mode
    const roundOffMode: RoundOffMode =
      body.roundOffMode ?? "NONE";

    if (
      roundOffMode !== "NONE" &&
      roundOffMode !== "NEAREST_RUPEE"
    ) {
      throw new BadRequestError(
        "Invalid roundOffMode"
      );
    }

    // --------------------------------------------------
    // CUSTOMER VALIDATION
    // --------------------------------------------------

    const customerIdProvided =
      Object.prototype.hasOwnProperty.call(
        body,
        "customerId"
      );

    const nextCustomerId = customerIdProvided
      ? body.customerId
      : invoice.customerId?.toString() ?? null;

    let customer: any = null;

    if (nextCustomerId !== null) {
      if (!isValidObjectId(nextCustomerId)) {
        throw new BadRequestError("Invalid customerId");
      }

      customer = await Customer.findOne({
        _id: nextCustomerId,
        ownerId: user.id,
        businessProfileId: invoice.businessProfileId,
        isActive: true,
      }).lean();

      if (!customer) {
        return NextResponse.json(
          { success: false, message: "Customer not found" },
          { status: 404 }
        );
      }
    }

    // --------------------------------------------------
    // PRODUCT VALIDATION
    // --------------------------------------------------

    const productIds = items.map(
      (item: any) => item?.productId
    );

    if (!productIds.every(isValidObjectId)) {
      throw new BadRequestError(
        "Every item must have a valid productId"
      );
    }

    const uniqueProductIds = [...new Set(productIds)];

    // Shared product catalog: no ownerId filter
    const products = await Product.find({
      _id: { $in: uniqueProductIds },
      status: "active",
    }).lean();

    if (products.length !== uniqueProductIds.length) {
      throw new BadRequestError(
        "One or more products are unavailable"
      );
    }

    const productMap = new Map(
      products.map((product: any) => [
        String(product._id),
        product,
      ])
    );

    // Build GST input from trusted product records
    const gstItems: GSTItemInput[] = items.map(
      (item: any) => {
        const product: any = productMap.get(
          String(item.productId)
        );

        if (
          !product ||
          !product.hsnCode ||
          typeof product.gstRate !== "number"
        ) {
          throw new BadRequestError(
            `HSN code or GST rate missing for ${
              product?.name ?? "product"
            }`
          );
        }

        const quantity = Number(item.quantity);
        const discount = Number(item.discount ?? 0);

        if (
          !Number.isFinite(quantity) ||
          quantity <= 0 ||
          !Number.isFinite(discount) ||
          discount < 0
        ) {
          throw new BadRequestError(
            "Invalid quantity or discount"
          );
        }

        return {
          productId: String(product._id),
          productName: product.name,
          sku: product.sku ?? "",
          hsnCode: product.hsnCode,
          unit: product.unit ?? "PCS",
          quantity,
          rate: product.price,
          discount,
          gstRate: product.gstRate,
          priceIncludesGST:
            item.priceIncludesGST === true,
        };
      }
    );

    // --------------------------------------------------
    // PLACE OF SUPPLY
    // --------------------------------------------------

    const billingAddress =
      customer?.billingAddress ?? {};

    const placeOfSupplyStateCode =
      billingAddress.stateCode ||
      body.placeOfSupplyStateCode ||
      invoice.placeOfSupply.stateCode;

    const placeOfSupplyState =
      billingAddress.state ||
      body.placeOfSupplyState ||
      invoice.placeOfSupply.state;

    if (
      !/^[0-9]{2}$/.test(placeOfSupplyStateCode) ||
      !placeOfSupplyState
    ) {
      throw new BadRequestError(
        "Valid place of supply is required"
      );
    }

    // --------------------------------------------------
    // GST CALCULATION
    // --------------------------------------------------

    const gstResult = calculateGSTInvoice({
      supplierStateCode: business.stateCode,
      placeOfSupplyCode: placeOfSupplyStateCode,
      items: gstItems,
      roundOffMode,
    });

    // Current API does not calculate GST on shipping.
    const shippingCharges = Number(
      invoice.shippingCharges ?? 0
    );

    if (shippingCharges !== 0) {
      throw new BadRequestError(
        "Shipping charge GST calculation is not implemented yet. Remove shipping charges before updating."
      );
    }

    // --------------------------------------------------
    // CUSTOMER SNAPSHOT
    // --------------------------------------------------

    const customerSnapshot = {
      name:
        customer?.name ||
        body.customerName ||
        invoice.customer?.name ||
        "Walk-in Customer",

      gstin: customer?.gstin ?? "",
      phone: customer?.phone ?? "",
      email: customer?.email ?? "",

      address: addressText(billingAddress),
      city: billingAddress.city ?? "",

      state:
        billingAddress.state ||
        placeOfSupplyState,

      stateCode:
        billingAddress.stateCode ||
        placeOfSupplyStateCode,

      pincode: billingAddress.pincode ?? "",

      registrationType:
        customer?.gstRegistrationType ??
        "UNREGISTERED",
    };

    if (!customerSnapshot.name.trim()) {
      throw new BadRequestError(
        "Customer name is required"
      );
    }

    // --------------------------------------------------
    // OPTIONAL FIELDS
    // --------------------------------------------------

    const notes =
      typeof body.notes === "string"
        ? body.notes
        : invoice.notes;

    const termsAndConditions =
      typeof body.termsAndConditions === "string"
        ? body.termsAndConditions
        : invoice.termsAndConditions;

    let dueDate = invoice.dueDate;

    if (
      Object.prototype.hasOwnProperty.call(
        body,
        "dueDate"
      )
    ) {
      dueDate = body.dueDate
        ? new Date(body.dueDate)
        : null;

      if (
        dueDate &&
        Number.isNaN(dueDate.getTime())
      ) {
        throw new BadRequestError("Invalid due date");
      }
    }

    // --------------------------------------------------
    // UPDATE DRAFT INVOICE
    // --------------------------------------------------

    const updatedInvoice =
      await Invoice.findOneAndUpdate(
        {
          _id: id,
          ownerId: user.id,
          invoiceStatus: "DRAFT",
        },
        {
          $set: {
            customerId: customer?._id ?? null,
            customer: customerSnapshot,

            placeOfSupply: {
              state: placeOfSupplyState,
              stateCode: placeOfSupplyStateCode,
            },

            supplyType: gstResult.supplyType,
            items: gstResult.items,

            subtotal: gstResult.subtotal,
            totalDiscount: gstResult.totalDiscount,
            taxableValue: gstResult.taxableValue,

            totalCgst: gstResult.totalCgst,
            totalSgst: gstResult.totalSgst,
            totalIgst: gstResult.totalIgst,
            totalTax: gstResult.totalTax,

            shippingCharges,
            roundOff: gstResult.roundOff,
            grandTotal:
              gstResult.grandTotal + shippingCharges,

            balanceAmount:
              gstResult.grandTotal + shippingCharges -
              Number(invoice.paidAmount ?? 0),

            dueDate,
            notes,
            termsAndConditions,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      );

    if (!updatedInvoice) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Invoice could not be updated. It may no longer be a draft.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Draft GST invoice updated successfully",
        invoice: updatedInvoice,
      },
      { status: 200 }
    );

  } catch (error: any) {
    console.error("UPDATE INVOICE ERROR:", error);

    if (error instanceof BadRequestError) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update invoice",
      },
      { status: 500 }
    );
  }
}



export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
  ) {
    try {
      const user = await requireUser();
  
      if (!user) {
        return NextResponse.json(
          { success: false, message: "Unauthorized" },
          { status: 401 }
        );
      }
  
      await connectDB();
  
      const { id } = await context.params;
  
      if (!Types.ObjectId.isValid(id)) {
        return NextResponse.json(
          { success: false, message: "Invalid invoice ID" },
          { status: 400 }
        );
      }
  
      const invoice = await Invoice.findOne({
        _id: id,
        ownerId: user.id,
      }).lean();
  
      if (!invoice) {
        return NextResponse.json(
          { success: false, message: "Invoice not found" },
          { status: 404 }
        );
      }
  
      return NextResponse.json({
        success: true,
        message: "Invoice fetched successfully",
        invoice,
      });
  
    } catch (error) {
      console.error("GET INVOICE ERROR:", error);
  
      return NextResponse.json(
        {
          success: false,
          message: "Unable to fetch invoice",
        },
        { status: 500 }
      );
    }
  }
  