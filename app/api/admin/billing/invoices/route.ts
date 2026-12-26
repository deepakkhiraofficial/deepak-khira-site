
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingInvoice from "@/models/BillingInvoice";
import BillingInvoiceCounter from "@/models/BillingInvoiceCounter";
import BillingProduct from "@/models/BillingProduct";
import BillingCustomer from "@/models/BillingCustomer";
import BusinessProfile from "@/models/BusinessProfile";
import { coordinateProductIdentity } from "@/lib/billing/productIdentity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function validDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

function calculateItem(
  product: any,
  quantity: number,
  discount: number,
  intraState: boolean
) {
  const rate = Number(product.sellingPrice || 0);
  const gstRate = Number(product.gstRate || 0);

  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error(`Invalid selling price for ${product.name}.`);
  }

  if (
    !Number.isFinite(gstRate) ||
    ![0, 0.1, 0.25, 3, 5, 12, 18, 28].includes(gstRate)
  ) {
    throw new Error(`Invalid GST rate for ${product.name}.`);
  }

  const grossAmount = rate * quantity;

  if (discount > grossAmount) {
    throw new Error(`Discount exceeds item amount for ${product.name}.`);
  }

  let taxableValue: number;
  let taxAmount: number;

  if (product.taxType === "INCLUSIVE") {
    const discountedGross = grossAmount - discount;

    taxableValue =
      gstRate === 0
        ? discountedGross
        : discountedGross / (1 + gstRate / 100);

    taxAmount = discountedGross - taxableValue;
  } else {
    taxableValue = grossAmount - discount;
    taxAmount = taxableValue * gstRate / 100;
  }

  taxableValue = roundMoney(taxableValue);
  taxAmount = roundMoney(taxAmount);

  const cgstAmount = intraState
    ? roundMoney(taxAmount / 2)
    : 0;

  const sgstAmount = intraState
    ? roundMoney(taxAmount - cgstAmount)
    : 0;

  const igstAmount = intraState ? 0 : taxAmount;

  const totalAmount = roundMoney(
    taxableValue + cgstAmount + sgstAmount + igstAmount
  );

  return {
    productId: product._id,
    name: product.name,
    description: product.description || "",
    sku: product.sku || "",
    brand: String(product.brand || "").trim(),
    mrp: Number(product.mrp || 0),
    weight: String(product.size || "").trim(),
    hsnSacCode: product.hsnSacCode || "",
    productType: product.productType || "GOODS",
    quantity,
    unit: product.unit || "PCS",
    rate,
    discount: roundMoney(discount),
    gstRate,
    taxableValue,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalAmount,
    taxType: product.taxType || "EXCLUSIVE",
  };
}

// GET: List invoices
export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;
    const search = (params.get("search") || "").trim();
    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(params.get("limit")) || 20)
    );

    const filter: any = {
      ownerId: admin.id,
    };

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { invoiceNumber: { $regex: escaped, $options: "i" } },
        { "customerSnapshot.customerName": { $regex: escaped, $options: "i" } },
      ];
    }

    const [invoices, total] = await Promise.all([
      BillingInvoice.find(filter)
        .sort({ invoiceDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      BillingInvoice.countDocuments(filter),
    ]);

    return respond(true, "Invoices fetched successfully.", {
      invoices,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("[BILLING INVOICES GET]", error);
    return respond(false, "Unable to fetch invoices.", null, 500);
  }
}

// POST: Create draft invoice with product identity coordination.
export async function POST(request: NextRequest) {
  let session: mongoose.ClientSession | null = null;

  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    let body: any;

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    const businessProfileId = String(body.businessProfileId || "");
    const customerId = String(body.customerId || "");
    const invoiceDateInput = String(body.invoiceDate || "");
    const dueDateInput = String(body.dueDate || "");

    if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return respond(false, "Select a valid business profile.", null, 400);
    }

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return respond(false, "Select a valid customer.", null, 400);
    }

    const invoiceDate = validDate(invoiceDateInput);

    if (!invoiceDate) {
      return respond(false, "Enter a valid invoice date.", null, 400);
    }

    const dueDate = dueDateInput ? validDate(dueDateInput) : null;

    if (dueDateInput && !dueDate) {
      return respond(false, "Enter a valid due date.", null, 400);
    }

    if (dueDate && dueDate.getTime() < invoiceDate.getTime()) {
      return respond(false, "Due date cannot be before invoice date.", null, 400);
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return respond(false, "Add at least one invoice item.", null, 400);
    }

    if (body.items.length > 100) {
      return respond(false, "Maximum 100 invoice items are allowed.", null, 400);
    }

    const [business, customer] = await Promise.all([
      BusinessProfile.findOne({
        _id: businessProfileId,
        ownerId: admin.id,
        isActive: true,
      }).lean(),

      BillingCustomer.findOne({
        _id: customerId,
        ownerId: admin.id,
        businessProfileId,
        isActive: true,
      }).lean(),
    ]);

    if (!business) {
      return respond(false, "Active business profile not found.", null, 404);
    }

    if (!customer) {
      return respond(false, "Active customer not found for this business.", null, 404);
    }

    const sellerStateCode = String(business.stateCode || "").trim();
    const customerStateCode = String(
      customer.billingAddress?.stateCode || ""
    ).trim();

    if (!sellerStateCode || !customerStateCode) {
      return respond(
        false,
        "Seller and customer state codes are required for GST calculation.",
        null,
        400
      );
    }

    const intraState = sellerStateCode === customerStateCode;
    const supplyType = intraState ? "INTRA_STATE" : "INTER_STATE";

    // Validate and normalize all product IDs before opening the transaction.
    const normalizedItems: Array<{
      productId: string;
      quantity: number;
      discount: number;
    }> = [];

    for (const input of body.items) {
      const productId = String(input?.productId || "");
      const quantity = Number(input?.quantity);
      const discount = Number(input?.discount || 0);

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return respond(false, "Invalid product selected.", null, 400);
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        return respond(false, "Product quantity must be greater than zero.", null, 400);
      }

      if (!Number.isFinite(discount) || discount < 0) {
        return respond(false, "Invalid item discount.", null, 400);
      }

      normalizedItems.push({
        productId,
        quantity,
        discount,
      });
    }

    const uniqueProductIds = [
      ...new Set(normalizedItems.map((item) => item.productId)),
    ];

    // Calendar year from the selected invoice date.
    const year = Number(invoiceDateInput.slice(0, 4));

    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return respond(false, "Invalid invoice year.", null, 400);
    }

    // Take point-in-time snapshots of business/customer data.
    const profileBankDetails = business.bankDetails || {};

    const sellerSnapshot = {
      legalName: business.legalName || "",
      tradeName: business.tradeName || "",
      gstin: business.gstin || "",
      pan: business.pan || "",
      phone: business.phone || "",
      email: business.email || "",
      address: business.address || "",
      city: business.city || "",
      district: business.district || "",
      state: business.state || "",
      stateCode: business.stateCode || "",
      pincode: business.pincode || "",
      country: business.country || "",
      bankDetails: {
        bankName: String(profileBankDetails.bankName || "").trim(),
        accountHolder: String(profileBankDetails.accountHolder || "").trim(),
        accountNumber: String(profileBankDetails.accountNumber || "").trim(),
        ifsc: String(profileBankDetails.ifsc || "").trim().toUpperCase(),
        branch: String(profileBankDetails.branch || "").trim(),
        upiId: String(profileBankDetails.upiId || "").trim().toLowerCase(),
      },
    };

    const customerSnapshot = {
      customerName: customer.customerName,
      businessName: customer.businessName,
      customerType: customer.customerType,
      gstin: customer.gstin,
      phone: customer.phone,
      email: customer.email,
      billingAddress: customer.billingAddress,
      shippingAddress: customer.shippingAddress,
    };

    session = await mongoose.startSession();

    let createdInvoice: any = null;

    await session.withTransaction(async () => {
      if (!session) {
        throw new Error("INVOICE_SESSION_NOT_INITIALIZED");
      }

      // Write-touch every referenced Product. Product PATCH and all coordinated
      // draft creators must touch these same documents within their transactions.
      await coordinateProductIdentity({
        productIds: uniqueProductIds,
        ownerId: admin.id,
        businessProfileId,
        session,
      });

      // Fetch products only after coordination, inside the same transaction.
      const products = await BillingProduct.find({
        _id: { $in: uniqueProductIds },
        ownerId: admin.id,
        businessProfileId,
        isActive: true,
      })
        .session(session)
        .lean();

      if (products.length !== uniqueProductIds.length) {
        throw new Error("INVOICE_PRODUCTS_UNAVAILABLE");
      }

      const productMap = new Map(
        products.map((product: any) => [String(product._id), product])
      );

      const calculatedItems = normalizedItems.map((item) => {
        const product: any = productMap.get(item.productId);

        if (!product) {
          throw new Error("INVOICE_PRODUCTS_UNAVAILABLE");
        }

        return calculateItem(
          product,
          item.quantity,
          item.discount,
          intraState
        );
      });

      const subtotal = roundMoney(
        calculatedItems.reduce(
          (sum, item) => sum + item.rate * item.quantity,
          0
        )
      );

      const totalDiscount = roundMoney(
        calculatedItems.reduce((sum, item) => sum + item.discount, 0)
      );

      const taxableAmount = roundMoney(
        calculatedItems.reduce((sum, item) => sum + item.taxableValue, 0)
      );

      const totalCgst = roundMoney(
        calculatedItems.reduce((sum, item) => sum + item.cgstAmount, 0)
      );

      const totalSgst = roundMoney(
        calculatedItems.reduce((sum, item) => sum + item.sgstAmount, 0)
      );

      const totalIgst = roundMoney(
        calculatedItems.reduce((sum, item) => sum + item.igstAmount, 0)
      );

      const exactTotal = roundMoney(
        taxableAmount + totalCgst + totalSgst + totalIgst
      );

      const grandTotal = Math.round(exactTotal);
      const roundOff = roundMoney(grandTotal - exactTotal);

      // Keep invoice counter increment and invoice creation atomic.
      const counter = await BillingInvoiceCounter.findOneAndUpdate(
        {
          ownerId: admin.id,
          businessProfileId,
          year,
        },
        {
          $inc: { sequence: 1 },
          $setOnInsert: {
            ownerId: admin.id,
            businessProfileId,
            year,
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          runValidators: true,
          session,
          setDefaultsOnInsert: true,
        }
      );

      if (!counter) {
        throw new Error("INVOICE_COUNTER_FAILED");
      }

      const invoiceNumber =
        `INV-${year}-${String(counter.sequence).padStart(4, "0")}`;

      const [invoice] = await BillingInvoice.create(
        [
          {
            ownerId: admin.id,
            businessProfileId,
            customerId,
            invoiceNumber,
            invoiceDate,
            dueDate,
            invoiceType: "TAX_INVOICE",
            status: "DRAFT",
            sellerSnapshot,
            customerSnapshot,
            placeOfSupply: customer.billingAddress?.state || "",
            placeOfSupplyStateCode: customerStateCode,
            supplyType,
            items: calculatedItems,
            subtotal,
            totalDiscount,
            taxableAmount,
            totalCgst,
            totalSgst,
            totalIgst,
            roundOff,
            grandTotal,
            amountPaid: 0,
            balanceDue: grandTotal,
            paymentStatus: "UNPAID",
            notes: String(body.notes || "").trim(),
            terms: String(body.terms || business.invoiceSettings?.terms || "").trim(),
          },
        ],
        { session }
      );

      createdInvoice = invoice;
    });

    return respond(
      true,
      "Draft invoice created successfully.",
      createdInvoice,
      201
    );
  } catch (error: any) {
    if (error?.message === "INVOICE_PRODUCTS_UNAVAILABLE") {
      return respond(
        false,
        "One or more selected products are unavailable. Refresh and try again.",
        null,
        409
      );
    }

    if (error?.name === "ProductIdentityCoordinationError") {
      return respond(
        false,
        "Unable to coordinate product updates. Refresh the products and try again.",
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400);
    }

    console.error("[BILLING INVOICES POST]", error);

    return respond(
      false,
      "Unable to create invoice. Please try again.",
      null,
      error?.code === 11000 ? 409 : 500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
