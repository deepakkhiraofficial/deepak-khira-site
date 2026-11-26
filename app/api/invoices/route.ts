
import { NextRequest, NextResponse } from "next/server";
import mongoose, { Types } from "mongoose";

import connectDB from "@/lib/db";
import { requireUser } from "@/lib/auth";

// import Customer from "@/models/Customer";
import fs from "node:fs";
import path from "node:path";

import Product from "@/models/Product";
import Customer from "@/models/Customer";
import BusinessProfile from "@/models/BusinessProfile";
import Invoice from "@/models/Invoice";

import {
  calculateGSTInvoice,
  type GSTItemInput,
} from "@/utils/gstCalculator";

import {
  generateInvoiceNumber,
  withInvoiceNumberTransaction,
  INVOICE_SERIES,
} from "@/utils/invoiceNumber";

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function isValidObjectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Types.ObjectId.isValid(value)
  );
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function addressText(address: any): string {
  return [
    address?.addressLine1,
    address?.addressLine2,
  ]
    .filter(Boolean)
    .join(", ");
}

function getInvoiceSeries(channel: string): string {
  switch (channel) {
    case "RETAIL":
      return INVOICE_SERIES.RETAIL;

    case "WHOLESALE":
      return INVOICE_SERIES.WHOLESALE;

    default:
      return INVOICE_SERIES.GENERAL;
  }
}

// --------------------------------------------------
// POST: CREATE DRAFT GST INVOICE
// --------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    // Authentication
    const user = await requireUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 }
      );
    }

    await connectDB();

    const body = await request.json();

    const {
      businessProfileId,
      customerId,
      customerName,
      saleChannel = "MANUAL",
      invoiceDate,
      items,
      placeOfSupplyState,
      placeOfSupplyStateCode,
      roundOffMode = "NONE",
      notes = "",
      termsAndConditions = "",
      dueDate,
    } = body;

    // Basic validation
    if (!isValidObjectId(businessProfileId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid businessProfileId is required",
        },
        { status: 400 }
      );
    }

    const allowedChannels = [
      "ONLINE",
      "MANUAL",
      "RETAIL",
      "WHOLESALE",
    ];

    if (!allowedChannels.includes(saleChannel)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid sale channel",
        },
        { status: 400 }
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "At least one invoice item is required",
        },
        { status: 400 }
      );
    }

    if (items.length > 100) {
      return NextResponse.json(
        {
          success: false,
          message: "Maximum 100 items are allowed",
        },
        { status: 400 }
      );
    }

    // Verify business belongs to logged-in user
    const business = await BusinessProfile.findOne({
      _id: businessProfileId,
      ownerId: user.id,
      isActive: true,
    }).lean();

    if (!business) {
      return NextResponse.json(
        {
          success: false,
          message: "Business profile not found",
        },
        { status: 404 }
      );
    }

    // Verify customer, if selected
    let customer: any = null;

    if (customerId) {
      if (!isValidObjectId(customerId)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid customerId",
          },
          { status: 400 }
        );
      }

      customer = await Customer.findOne({
        _id: customerId,
        ownerId: user.id,
        businessProfileId: businessProfileId,
        isActive: true,
      }).lean();

      if (!customer) {
        return NextResponse.json(
          {
            success: false,
            message: "Customer not found",
          },
          { status: 404 }
        );
      }
    }

    // Validate unique product IDs
    const productIds = items.map((item: any) => item.productId);

    if (!productIds.every(isValidObjectId)) {
      return NextResponse.json(
        {
          success: false,
          message: "Every item must have a valid productId",
        },
        { status: 400 }
      );
    }

    const uniqueProductIds = [
      ...new Set(productIds),
    ];

    // Shared catalog: no ownerId filter
    const products = await Product.find({
      _id: { $in: uniqueProductIds },
      status: "active",
    }).lean();

    if (products.length !== uniqueProductIds.length) {
      return NextResponse.json(
        {
          success: false,
          message: "One or more products are unavailable",
        },
        { status: 400 }
      );
    }

    const productMap = new Map(
      products.map((product: any) => [
        String(product._id),
        product,
      ])
    );

    // Build invoice items using trusted database values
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
          throw new Error(
            `HSN code or GST rate missing for ${product?.name ?? "product"}`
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
          throw new Error("Invalid quantity or discount");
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

    // Determine place of supply
    const billingAddress = customer?.billingAddress ?? {};

    const finalPlaceOfSupplyStateCode =
      billingAddress.stateCode ||
      placeOfSupplyStateCode ||
      business.stateCode;

    const finalPlaceOfSupplyState =
      billingAddress.state ||
      placeOfSupplyState ||
      business.state;

    if (
      !/^[0-9]{2}$/.test(finalPlaceOfSupplyStateCode) ||
      !finalPlaceOfSupplyState
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid place of supply is required",
        },
        { status: 400 }
      );
    }

    // Calculate GST on server
    const gstResult = calculateGSTInvoice({
      supplierStateCode: business.stateCode,
      placeOfSupplyCode: finalPlaceOfSupplyStateCode,
      items: gstItems,
      roundOffMode,
    });

    const parsedInvoiceDate = invoiceDate
      ? new Date(invoiceDate)
      : new Date();

    if (Number.isNaN(parsedInvoiceDate.getTime())) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid invoice date",
        },
        { status: 400 }
      );
    }

    const parsedDueDate = dueDate
      ? new Date(dueDate)
      : null;

    if (
      parsedDueDate &&
      Number.isNaN(parsedDueDate.getTime())
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid due date",
        },
        { status: 400 }
      );
    }

    const supplierSnapshot = {
      legalName: business.legalName,
      tradeName: business.tradeName ?? "",
      gstin: business.gstin,
      address: business.address,
      city: business.city,
      state: business.state,
      stateCode: business.stateCode,
      pincode: business.pincode,
    };

    const customerSnapshot = {
      name: customer?.name || customerName || "Walk-in Customer",
      gstin: customer?.gstin ?? "",
      phone: customer?.phone ?? "",
      email: customer?.email ?? "",
      address: addressText(billingAddress),
      city: billingAddress.city ?? "",
      state: billingAddress.state ?? finalPlaceOfSupplyState,
      stateCode:
        billingAddress.stateCode ??
        finalPlaceOfSupplyStateCode,
      pincode: billingAddress.pincode ?? "",
      registrationType:
        customer?.gstRegistrationType ?? "UNREGISTERED",
    };

    if (
      typeof customerSnapshot.name !== "string" ||
      !customerSnapshot.name.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Customer name is required",
        },
        { status: 400 }
      );
    }

    const series = getInvoiceSeries(saleChannel);

    // Generate number and save invoice atomically
    const createdInvoices =
      await withInvoiceNumberTransaction(
        async (session) => {
          const generated = await generateInvoiceNumber(
            {
              ownerId: user.id,
              businessProfileId,
              invoiceDate: parsedInvoiceDate,
              series,
            },
            session
          );

          return Invoice.create(
            [
              {
                ownerId: user.id,
                businessProfileId,
                customerId: customer?._id ?? null,

                invoiceNumber: generated.invoiceNumber,
                financialYear: generated.financialYear,

                invoiceType: "TAX_INVOICE",
                invoiceStatus: "DRAFT",
                saleChannel,

                invoiceDate: parsedInvoiceDate,
                dueDate: parsedDueDate,

                supplier: supplierSnapshot,
                customer: customerSnapshot,

                placeOfSupply: {
                  state: finalPlaceOfSupplyState,
                  stateCode: finalPlaceOfSupplyStateCode,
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

                shippingCharges: 0,
                roundOff: gstResult.roundOff,
                grandTotal: gstResult.grandTotal,

                paymentStatus: "UNPAID",
                paidAmount: 0,
                balanceAmount: gstResult.grandTotal,

                notes,
                termsAndConditions,
              },
            ],
            { session }
          );
        }
      );

    return NextResponse.json(
      {
        success: true,
        message: "Draft GST invoice created successfully",
        invoice: createdInvoices[0],
      },
      { status: 201 }
    );

  } catch (error: any) {
    console.error("CREATE INVOICE ERROR:", error);

    if (error?.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          message: "Duplicate invoice number. Please retry.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message:
          error?.message || "Unable to create invoice",
      },
      { status: 400 }
    );
  }
}

// --------------------------------------------------
// GET: LIST / SEARCH INVOICES
// --------------------------------------------------

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized",
        },
        { status: 401 }
      );
    }

    await connectDB();

    const { searchParams } = new URL(request.url);

    const page = Math.max(
      1,
      Number(searchParams.get("page") || 1)
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number(searchParams.get("limit") || 20)
      )
    );

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid pagination values",
        },
        { status: 400 }
      );
    }

    const filter: Record<string, any> = {
      ownerId: user.id,
    };

    const businessProfileId =
      searchParams.get("businessProfileId");

    if (businessProfileId) {
      if (!isValidObjectId(businessProfileId)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid businessProfileId",
          },
          { status: 400 }
        );
      }

      filter.businessProfileId = businessProfileId;
    }

    const status = searchParams.get("status");
    const allowedStatuses = [
      "DRAFT",
      "ISSUED",
      "CANCELLED",
    ];

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid invoice status",
          },
          { status: 400 }
        );
      }

      filter.invoiceStatus = status;
    }

    const channel = searchParams.get("channel");
    const allowedChannels = [
      "ONLINE",
      "MANUAL",
      "RETAIL",
      "WHOLESALE",
    ];

    if (channel) {
      if (!allowedChannels.includes(channel)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid sale channel",
          },
          { status: 400 }
        );
      }

      filter.saleChannel = channel;
    }

    const financialYear =
      searchParams.get("financialYear");

    if (financialYear) {
      filter.financialYear = financialYear;
    }

    const search = searchParams.get("search")?.trim();

    if (search) {
      const safeSearch = escapeRegex(search);

      filter.$or = [
        {
          invoiceNumber: {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          "customer.name": {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          "customer.phone": {
            $regex: safeSearch,
            $options: "i",
          },
        },
      ];
    }

    const skip = (page - 1) * limit;

    const [invoices, total] = await Promise.all([
      Invoice.find(filter)
        .sort({ invoiceDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Invoice.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      invoices,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });

  } catch (error: any) {
    console.error("GET INVOICES ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch invoices",
      },
      { status: 500 }
    );
  }
}
