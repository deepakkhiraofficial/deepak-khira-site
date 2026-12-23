import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingCustomer from "@/models/BillingCustomer";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const respond = (
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) => {
  return NextResponse.json(
    { success, message, data },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",        
      },
    }
  );
};

const isValidObjectId = (value: string) =>
  mongoose.Types.ObjectId.isValid(value);

const isPlainObject = (
  value: unknown
): value is Record<string, unknown> =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value);

const CUSTOMER_TYPES = ["REGISTERED", "UNREGISTERED"] as const;

const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;  

const ADDRESS_FIELDS = [
  "addressLine1",
  "addressLine2",
  "city",
  "district",
  "state",
  "stateCode",
  "pincode",
  "country",
] as const;

const sanitizeAddress = (value: unknown) => {
  if (!isPlainObject(value)) return null;

  const address: Record<string, string> = {};

  for (const field of ADDRESS_FIELDS) {
    const item = value[field];

    if (item !== undefined && item !== null) {
      address[field] = String(item).trim();
    }
  }

  return address;
};

const getCurrentBalance = (
  customer: {
    openingBalance?: number;
    balanceType?: string;
  },
  ledgerSummary?: {
    debit?: number;
    credit?: number;
    openingEntries?: number;
  }
) => {
  const debit = Number(ledgerSummary?.debit || 0);     
  const credit = Number(ledgerSummary?.credit || 0);   

  const openingBalance = Number(customer.openingBalance || 0);

  const openingFallback =
    Number(ledgerSummary?.openingEntries || 0) === 0   
      ? customer.balanceType === "PAYABLE"
        ? -openingBalance
        : openingBalance
      : 0;

  return Number((debit - credit + openingFallback).toFixed(2));
};

const getBalanceStatus = (balance: number) => {        
  if (balance > 0) return "RECEIVABLE";
  if (balance < 0) return "ADVANCE";
  return "SETTLED";
};

// GET: Customer details + ledger history
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.customers.view"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    const { id } = await context.params;

    if (!isValidObjectId(id)) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    const businessProfileId =
      request.nextUrl.searchParams.get("businessProfileId");

    if (!businessProfileId || !isValidObjectId(businessProfileId)) {
      return respond(
        false,
        "A valid businessProfileId is required.",      
        null,
        400
      );
    }

    const ownerObjectId = new mongoose.Types.ObjectId(admin.id);
    const profileObjectId = new mongoose.Types.ObjectId(businessProfileId);
    const customerObjectId = new mongoose.Types.ObjectId(id);

    const profile = await BusinessProfile.findOne({    
      _id: profileObjectId,
      ownerId: ownerObjectId,
      isActive: true,
    })
      .select("_id legalName tradeName registrationType")
      .lean();

    if (!profile) {
      return respond(
        false,
        "Business profile not found or inactive.",     
        null,
        404
      );
    }

    const customer = await BillingCustomer.findOne({   
      _id: customerObjectId,
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
    }).lean();

    if (!customer) {
      return respond(false, "Customer not found.", null, 404);
    }

    const searchParams = request.nextUrl.searchParams; 

    const page = Math.max(
      1,
      Math.min(100000, Number(searchParams.get("page")) || 1)
    );

    const limit = Math.max(
      1,
      Math.min(100, Number(searchParams.get("limit")) || 20)
    );

    const skip = (page - 1) * limit;

    const ledgerFilter = {
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
      customerId: customerObjectId,
    };

    const [ledgerEntries, totalLedgerEntries, ledgerSummaryResult] =
      await Promise.all([
        BillingCustomerLedger.find(ledgerFilter)       
          .sort({ transactionDate: -1, createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),

        BillingCustomerLedger.countDocuments(ledgerFilter),

        BillingCustomerLedger.aggregate([
          { $match: ledgerFilter },
          {
            $group: {
              _id: null,
              debit: { $sum: "$debitAmount" },
              credit: { $sum: "$creditAmount" },       
              openingEntries: {
                $sum: {
                  $cond: [
                    { $eq: ["$transactionType", "OPENING_BALANCE"] },
                    1,
                    0,
                  ],
                },
              },
              totalTransactions: { $sum: 1 },
            },
          },
        ]),
      ]);

    const ledgerSummary = ledgerSummaryResult[0] || {  
      debit: 0,
      credit: 0,
      openingEntries: 0,
      totalTransactions: 0,
    };

    const currentBalance = getCurrentBalance(customer, ledgerSummary);

    const totalPages = Math.ceil(totalLedgerEntries / limit);

    return respond(
      true,
      "Customer details fetched successfully.",        
      {
        businessProfile: {
          id: String(profile._id),
          legalName: profile.legalName,
          tradeName: profile.tradeName,
          registrationType: profile.registrationType,  
        },

        customer: {
          ...customer,
          currentBalance,
          balanceStatus: getBalanceStatus(currentBalance),
        },

        balanceSummary: {
          openingBalance: Number(customer.openingBalance || 0),
          balanceType: customer.balanceType,
          totalDebit: Number(ledgerSummary.debit || 0),
          totalCredit: Number(ledgerSummary.credit || 0),
          currentBalance,
          balanceStatus: getBalanceStatus(currentBalance),
          totalTransactions: Number(
            ledgerSummary.totalTransactions || 0       
          ),
        },

        ledger: {
          entries: ledgerEntries,
          pagination: {
            page,
            limit,
            totalRecords: totalLedgerEntries,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1,
          },
        },
      }
    );
  } catch (error) {
    console.error("Distributor customer GET error:", error);

    return respond(
      false,
      "Failed to fetch customer details.",
      null,
      500
    );
  }
}

// PATCH: Update customer details / activate / deactivate
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.customers.manage"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    const { id } = await context.params;

    if (!isValidObjectId(id)) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    const businessProfileId =
      request.nextUrl.searchParams.get("businessProfileId");

    if (!businessProfileId || !isValidObjectId(businessProfileId)) {
      return respond(
        false,
        "A valid businessProfileId is required.",      
        null,
        400
      );
    }

    const ownerObjectId = new mongoose.Types.ObjectId(admin.id);
    const profileObjectId = new mongoose.Types.ObjectId(businessProfileId);
    const customerObjectId = new mongoose.Types.ObjectId(id);

    const profile = await BusinessProfile.findOne({    
      _id: profileObjectId,
      ownerId: ownerObjectId,
      isActive: true,
    })
      .select("_id")
      .lean();

    if (!profile) {
      return respond(
        false,
        "Business profile not found or inactive.",     
        null,
        404
      );
    }

    const existingCustomer = await BillingCustomer.findOne({
      _id: customerObjectId,
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
    });

    if (!existingCustomer) {
      return respond(false, "Customer not found.", null, 404);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    if (!isPlainObject(body)) {
      return respond(false, "Invalid request body.", null, 400);
    }

    const update: Record<string, unknown> = {};        

    // Customer name
    if (body.customerName !== undefined) {
      if (
        typeof body.customerName !== "string" ||       
        !body.customerName.trim()
      ) {
        return respond(false, "Valid customerName is required.", null, 400);
      }

      update.customerName = body.customerName.trim();  
    }

    // Business name
    if (body.businessName !== undefined) {
      if (typeof body.businessName !== "string") {     
        return respond(false, "Invalid businessName.", null, 400);
      }

      update.businessName = body.businessName.trim();  
    }

    // Customer type
    if (body.customerType !== undefined) {
      if (
        typeof body.customerType !== "string" ||       
        !CUSTOMER_TYPES.includes(
          body.customerType as (typeof CUSTOMER_TYPES)[number]
        )
      ) {
        return respond(false, "Invalid customerType.", null, 400);
      }

      update.customerType = body.customerType;
    }

    // Phone
    if (body.phone !== undefined) {
      if (typeof body.phone !== "string") {
        return respond(false, "Invalid phone number.", null, 400);
      }

      const phone = body.phone.trim();
      const normalizedPhone = phone.replace(/[\s()+-]/g, "");

      if (!/^\d{7,15}$/.test(normalizedPhone)) {       
        return respond(
          false,
          "Phone number must contain 7 to 15 digits.", 
          null,
          400
        );
      }

      const duplicatePhone = await BillingCustomer.findOne({
        ownerId: ownerObjectId,
        businessProfileId: profileObjectId,
        phone,
        _id: { $ne: customerObjectId },
      })
        .select("_id")
        .lean();

      if (duplicatePhone) {
        return respond(
          false,
          "Another customer with this phone number already exists.",
          null,
          409
        );
      }

      update.phone = phone;
    }

    // Alternate phone
    if (body.alternatePhone !== undefined) {
      if (typeof body.alternatePhone !== "string") {   
        return respond(false, "Invalid alternate phone.", null, 400);
      }

      update.alternatePhone = body.alternatePhone.trim();
    }

    // Email
    if (body.email !== undefined) {
      if (typeof body.email !== "string") {
        return respond(false, "Invalid email.", null, 400);
      }

      const email = body.email.trim().toLowerCase();   

      if (
        email &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)      
      ) {
        return respond(false, "Invalid email format.", null, 400);
      }

      update.email = email;
    }

    // GSTIN
    if (body.gstin !== undefined) {
      if (typeof body.gstin !== "string") {
        return respond(false, "Invalid GSTIN.", null, 400);
      }

      const gstin = body.gstin.trim().toUpperCase();   

      if (gstin && !GSTIN_REGEX.test(gstin)) {
        return respond(false, "Invalid GSTIN format.", null, 400);
      }

      const duplicateGSTIN = gstin
        ? await BillingCustomer.findOne({
            ownerId: ownerObjectId,
            businessProfileId: profileObjectId,        
            gstin,
            _id: { $ne: customerObjectId },
          })
            .select("_id")
            .lean()
        : null;

      if (duplicateGSTIN) {
        return respond(
          false,
          "Another customer with this GSTIN already exists.",
          null,
          409
        );
      }

      update.gstin = gstin;
    }

    // Addresses
    if (body.billingAddress !== undefined) {
      if (!isPlainObject(body.billingAddress)) {       
        return respond(false, "Invalid billingAddress.", null, 400);
      }

      update.billingAddress = sanitizeAddress(body.billingAddress);
    }

    if (body.shippingAddress !== undefined) {
      if (!isPlainObject(body.shippingAddress)) {      
        return respond(false, "Invalid shippingAddress.", null, 400);
      }

      update.shippingAddress = sanitizeAddress(body.shippingAddress);
    }

    // Same as billing
    if (body.sameAsBilling !== undefined) {
      if (typeof body.sameAsBilling !== "boolean") {   
        return respond(false, "Invalid sameAsBilling value.", null, 400);
      }

      update.sameAsBilling = body.sameAsBilling;       

      if (body.sameAsBilling) {
        const billingAddress =
          update.billingAddress || existingCustomer.billingAddress;

        update.shippingAddress = billingAddress;       
      }
    }

    // Notes
    if (body.notes !== undefined) {
      if (typeof body.notes !== "string") {
        return respond(false, "Invalid notes.", null, 400);
      }

      update.notes = body.notes.trim();
    }

    // Active / inactive
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") {        
        return respond(false, "isActive must be a boolean.", null, 400);
      }

      update.isActive = body.isActive;
    }

    if (Object.keys(update).length === 0) {
      return respond(
        false,
        "No valid fields provided for update.",        
        null,
        400
      );
    }

    const finalCustomerType =
      (update.customerType as string | undefined) ||   
      existingCustomer.customerType;

    const finalGSTIN =
      (update.gstin as string | undefined) ??
      existingCustomer.gstin ??
      "";

    if (finalCustomerType === "REGISTERED" && !finalGSTIN) {
      return respond(
        false,
        "GSTIN is required for a registered customer.",
        null,
        400
      );
    }

    const updatedCustomer = await BillingCustomer.findOneAndUpdate(
      {
        _id: customerObjectId,
        ownerId: ownerObjectId,
        businessProfileId: profileObjectId,
      },
      { $set: update },
      {
        new: true,
        runValidators: true,
      }
    ).lean();

    if (!updatedCustomer) {
      return respond(false, "Customer update failed.", null, 500);
    }

    return respond(
      true,
      "Customer updated successfully.",
      {
        customer: updatedCustomer,
        businessProfileId: String(profileObjectId),    
      }
    );
  } catch (error) {
    console.error("Distributor customer PATCH error:", error);

    if (
      error instanceof mongoose.Error.ValidationError ||
      error instanceof mongoose.Error.CastError        
    ) {
      return respond(false, "Customer validation failed.", null, 400);
    }

    return respond(
      false,
      "Failed to update customer.",
      null,
      500
    );
  }
}
