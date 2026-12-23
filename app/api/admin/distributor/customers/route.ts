import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingCustomer from "@/models/BillingCustomer";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CUSTOMER_TYPES = ["REGISTERED", "UNREGISTERED"] as const;
const BALANCE_TYPES = ["RECEIVABLE", "PAYABLE"] as const;

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json(
    { success, message, data },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",        
      },
    }
  );
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); 
}

function isValidObjectId(value: string | null): value is string {
  return Boolean(value && mongoose.Types.ObjectId.isValid(value));
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function verifyBusinessProfile(
  businessProfileId: string,
  ownerId: mongoose.Types.ObjectId
) {
  if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
    return null;
  }

  return BusinessProfile.findOne({
    _id: businessProfileId,
    ownerId,
    isActive: true,
  })
    .select("_id legalName tradeName registrationType")
    .lean();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

// -----------------------------------------------------
// GET: CUSTOMER LIST
// -----------------------------------------------------

export async function GET(request: NextRequest) {      
  try {
    const admin = await requireAdminPermission("admin.distributor.customers.view");

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;       

    const businessProfileId = params.get("businessProfileId");

    if (!isValidObjectId(businessProfileId)) {
      return respond(
        false,
        "A valid business profile is required.",       
        null,
        400
      );
    }

    const ownerObjectId = new mongoose.Types.ObjectId(admin.id);
    const profileObjectId = new mongoose.Types.ObjectId(
      businessProfileId
    );

    const businessProfile = await verifyBusinessProfile(
      businessProfileId,
      ownerObjectId
    );

    if (!businessProfile) {
      return respond(
        false,
        "Business profile not found or inactive.",     
        null,
        404
      );
    }

    // Pagination
    const pageValue = Number(params.get("page") || 1); 
    const limitValue = Number(params.get("limit") || 20);

    if (
      !Number.isInteger(pageValue) ||
      pageValue < 1 ||
      !Number.isInteger(limitValue) ||
      limitValue < 1
    ) {
      return respond(false, "Invalid pagination values.", null, 400);
    }

    const page = pageValue;
    const limit = Math.min(limitValue, 100);
    const skip = (page - 1) * limit;

    // Search and filters
    const search = (params.get("search") || "").trim();
    const customerType = (params.get("customerType") || "")
      .trim()
      .toUpperCase();
    const status = (params.get("status") || "").trim().toLowerCase();

    if (search.length > 100) {
      return respond(
        false,
        "Search text cannot exceed 100 characters.",   
        null,
        400
      );
    }

    if (
      customerType &&
      !CUSTOMER_TYPES.includes(customerType as (typeof CUSTOMER_TYPES)[number])
    ) {
      return respond(false, "Invalid customer type.", null, 400);
    }

    if (status && !["active", "inactive", "all"].includes(status)) {
      return respond(false, "Invalid customer status.", null, 400);
    }

    const filter: Record<string, unknown> = {
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
    };

    if (customerType) {
      filter.customerType = customerType;
    }

    if (status !== "all") {
      filter.isActive = status === "inactive" ? false : true;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { customerName: regex },
        { businessName: regex },
        { phone: regex },
        { alternatePhone: regex },
        { email: regex },
        { gstin: regex },
      ];
    }

    // Fetch customers and total count
    const [customers, totalRecords] = await Promise.all([
      BillingCustomer.find(filter)
        .select(
          [
            "_id",
            "customerName",
            "businessName",
            "customerType",
            "gstin",
            "phone",
            "alternatePhone",
            "email",
            "billingAddress",
            "openingBalance",
            "balanceType",
            "creditLimit",
            "isActive",
            "createdAt",
            "updatedAt",
          ].join(" ")
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      BillingCustomer.countDocuments(filter),
    ]);

    const customerIds = customers.map((customer) => customer._id);

    // Calculate ledger balance for customers on this page.
    // Debit - Credit:
    // Positive = Receivable
    // Negative = Payable / Advance
    const ledgerBalances = customerIds.length
      ? await BillingCustomerLedger.aggregate([        
          {
            $match: {
              ownerId: ownerObjectId,
              businessProfileId: profileObjectId,      
              customerId: { $in: customerIds },        
            },
          },
          {
            $group: {
              _id: "$customerId",
              debit: { $sum: { $ifNull: ["$debitAmount", 0] } },
              credit: { $sum: { $ifNull: ["$creditAmount", 0] } },
            },
          },
        ])
      : [];

    const balanceMap = new Map<string, number>();      

    for (const entry of ledgerBalances) {
      balanceMap.set(
        entry._id.toString(),
        roundMoney(Number(entry.debit || 0) - Number(entry.credit || 0))
      );
    }

    const records = customers.map((customer: any) => { 
      const customerId = customer._id.toString();      

      const ledgerBalance = balanceMap.get(customerId);

      // Legacy fallback: opening balance is included only when
      // no opening-balance ledger entry has been posted.
      const openingBalance = roundMoney(
        Number(customer.openingBalance || 0)
      );

      const balance =
        ledgerBalance !== undefined
          ? ledgerBalance
          : openingBalance *
            (customer.balanceType === "PAYABLE" ? -1 : 1);

      return {
        _id: customerId,
        customerName: customer.customerName,
        businessName: customer.businessName || "",     
        customerType: customer.customerType,
        gstin: customer.gstin || "",
        phone: customer.phone,
        alternatePhone: customer.alternatePhone || "", 
        email: customer.email || "",
        billingAddress: customer.billingAddress || null,
        openingBalance,
        balanceType: customer.balanceType,
        creditLimit: Number(customer.creditLimit || 0),
        currentBalance: balance,
        balanceStatus:
          balance > 0 ? "RECEIVABLE" : balance < 0 ? "ADVANCE" : "SETTLED",
        isActive: Boolean(customer.isActive),
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt,
      };
    });

    const totalPages = Math.ceil(totalRecords / limit);

    return respond(
      true,
      "Distributor customers fetched successfully.",   
      {
        businessProfile: {
          id: businessProfile._id.toString(),
          legalName: businessProfile.legalName,        
          tradeName: businessProfile.tradeName,        
          registrationType: businessProfile.registrationType,
        },
        filters: {
          search: search || null,
          customerType: customerType || null,
          status: status || "active",
        },
        pagination: {
          page,
          limit,
          totalRecords,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
        summary: {
          recordsOnPage: records.length,
        },
        customers: records,
      }
    );
  } catch (error) {
    console.error("[DISTRIBUTOR CUSTOMERS GET ERROR]", error);

    return respond(
      false,
      "Unable to fetch distributor customers.",        
      null,
      500
    );
  }
}

// -----------------------------------------------------
// POST: CREATE CUSTOMER
// -----------------------------------------------------

export async function POST(request: NextRequest) {     
  let session: mongoose.ClientSession | null = null;   

  try {
    const admin = await requireAdminPermission("admin.distributor.customers.manage");

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const body = await request.json();

    if (!isPlainObject(body)) {
      return respond(false, "Invalid request body.", null, 400);
    }

    const businessProfileId = String(
      body.businessProfileId || ""
    ).trim();

    if (!isValidObjectId(businessProfileId)) {
      return respond(
        false,
        "A valid business profile is required.",       
        null,
        400
      );
    }

    const ownerObjectId = new mongoose.Types.ObjectId(admin.id);
    const profileObjectId = new mongoose.Types.ObjectId(
      businessProfileId
    );

    const businessProfile = await verifyBusinessProfile(
      businessProfileId,
      ownerObjectId
    );

    if (!businessProfile) {
      return respond(
        false,
        "Business profile not found or inactive.",     
        null,
        404
      );
    }

    // Normalize input
    const customerName = String(body.customerName || "").trim();
    const businessName = String(body.businessName || "").trim();
    const customerType = String(body.customerType || "")
      .trim()
      .toUpperCase();

    const phone = String(body.phone || "").trim();     
    const alternatePhone = String(body.alternatePhone || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const gstin = String(body.gstin || "").trim().toUpperCase();

    const notes = String(body.notes || "").trim();     

    if (!customerName || customerName.length > 150) {  
      return respond(
        false,
        "Customer name is required and must not exceed 150 characters.",
        null,
        400
      );
    }

    if (
      !CUSTOMER_TYPES.includes(
        customerType as (typeof CUSTOMER_TYPES)[number]
      )
    ) {
      return respond(
        false,
        "Customer type must be REGISTERED or UNREGISTERED.",
        null,
        400
      );
    }

    if (!phone || phone.length > 20) {
      return respond(
        false,
        "A valid customer phone number is required.",  
        null,
        400
      );
    }

    const normalizedPhone = phone.replace(/[\s()+-]/g, "");

    if (!/^\d{7,15}$/.test(normalizedPhone)) {
      return respond(
        false,
        "Phone number must contain 7 to 15 digits.",   
        null,
        400
      );
    }

    if (alternatePhone && alternatePhone.length > 20) {
      return respond(false, "Invalid alternate phone number.", null, 400);
    }

    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return respond(false, "Please enter a valid email address.", null, 400);
    }

    if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) {      
      return respond(false, "Invalid GSTIN format.", null, 400);
    }

    if (customerType === "REGISTERED" && !gstin) {     
      return respond(
        false,
        "GSTIN is required for a registered customer.",
        null,
        400
      );
    }

    if (businessName.length > 150 || notes.length > 1000) {
      return respond(
        false,
        "Business name or notes exceed the allowed length.",
        null,
        400
      );
    }

    // Opening balance and credit limit
    const openingBalance = Number(body.openingBalance ?? 0);
    const creditLimit = Number(body.creditLimit ?? 0); 

    const balanceType = String(body.balanceType || "RECEIVABLE")
      .trim()
      .toUpperCase();

    if (
      !Number.isFinite(openingBalance) ||
      openingBalance < 0 ||
      openingBalance > 999999999999
    ) {
      return respond(false, "Invalid opening balance.", null, 400);
    }

    if (
      !Number.isFinite(creditLimit) ||
      creditLimit < 0 ||
      creditLimit > 999999999999
    ) {
      return respond(false, "Invalid credit limit.", null, 400);
    }

    if (
      !BALANCE_TYPES.includes(
        balanceType as (typeof BALANCE_TYPES)[number]  
      )
    ) {
      return respond(
        false,
        "Balance type must be RECEIVABLE or PAYABLE.", 
        null,
        400
      );
    }

    // Address validation
    const billingAddress = body.billingAddress ?? {};  
    const shippingAddress = body.shippingAddress ?? {};
    const sameAsBilling = body.sameAsBilling !== false;

    if (
      !isPlainObject(billingAddress) ||
      !isPlainObject(shippingAddress)
    ) {
      return respond(false, "Invalid customer address.", null, 400);
    }

    // Duplicate phone check within the selected profile
    const existingPhone = await BillingCustomer.findOne({
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
      phone,
    })
      .select("_id customerName")
      .lean();

    if (existingPhone) {
      return respond(
        false,
        "A customer with this phone number already exists in this business profile.",
        {
          existingCustomerId: existingPhone._id.toString(),
          existingCustomerName: existingPhone.customerName,
        },
        409
      );
    }

    // Duplicate GSTIN check
    if (gstin) {
      const existingGstin = await BillingCustomer.findOne({
        ownerId: ownerObjectId,
        businessProfileId: profileObjectId,
        gstin,
      })
        .select("_id customerName")
        .lean();

      if (existingGstin) {
        return respond(
          false,
          "A customer with this GSTIN already exists in this business profile.",
          {
            existingCustomerId: existingGstin._id.toString(),
            existingCustomerName: existingGstin.customerName,
          },
          409
        );
      }
    }

    session = await mongoose.startSession();

    let createdCustomer: any = null;

    await session.withTransaction(async () => {        
      const customerData = {
        ownerId: ownerObjectId,
        businessProfileId: profileObjectId,

        customerName,
        businessName,
        customerType,
        gstin: gstin || undefined,

        phone,
        alternatePhone: alternatePhone || undefined,   
        email: email || undefined,

        billingAddress,
        shippingAddress: sameAsBilling
          ? billingAddress
          : shippingAddress,
        sameAsBilling,

        openingBalance: roundMoney(openingBalance),    
        balanceType,
        creditLimit: roundMoney(creditLimit),

        notes,
        isActive: true,
      };

      const created = await BillingCustomer.create(    
        [customerData],
        { session }
      );

      createdCustomer = created[0];

      // Post opening balance exactly once.
      // RECEIVABLE = DEBIT (positive balance)
      // PAYABLE = CREDIT (negative balance)
      if (openingBalance > 0) {
        const openingAmount = roundMoney(openingBalance);

        const isReceivable = balanceType === "RECEIVABLE";

        await BillingCustomerLedger.create(
          [
            {
              ownerId: ownerObjectId,
              businessProfileId: profileObjectId,      
              customerId: createdCustomer._id,

              transactionType: "OPENING_BALANCE",      
              entrySide: isReceivable ? "DEBIT" : "CREDIT",

              referenceModel: "MANUAL",
              referenceNumber: "OPENING BALANCE",      

              debitAmount: isReceivable ? openingAmount : 0,
              creditAmount: isReceivable ? 0 : openingAmount,

              balanceAfter: isReceivable
                ? openingAmount
                : -openingAmount,

              transactionDate: new Date(),
              notes: "Customer opening balance",       
            },
          ],
          { session }
        );
      }
    });

    if (!createdCustomer) {
      throw new Error("CUSTOMER_CREATION_FAILED");     
    }

    return respond(
      true,
      "Customer created successfully.",
      {
        customer: {
          _id: createdCustomer._id.toString(),
          customerName: createdCustomer.customerName,  
          businessName: createdCustomer.businessName || "",
          customerType: createdCustomer.customerType,  
          gstin: createdCustomer.gstin || "",
          phone: createdCustomer.phone,
          alternatePhone: createdCustomer.alternatePhone || "",
          email: createdCustomer.email || "",
          openingBalance: Number(createdCustomer.openingBalance || 0),
          balanceType: createdCustomer.balanceType,    
          creditLimit: Number(createdCustomer.creditLimit || 0),
          currentBalance:
            Number(createdCustomer.openingBalance || 0) *
            (createdCustomer.balanceType === "PAYABLE" ? -1 : 1),
          isActive: createdCustomer.isActive,
        },
        businessProfile: {
          id: businessProfile._id.toString(),
          legalName: businessProfile.legalName,        
          tradeName: businessProfile.tradeName,        
        },
      },
      201
    );
  } catch (error: any) {
    console.error("[DISTRIBUTOR CUSTOMERS POST ERROR]", error);

    if (error?.code === 11000) {
      return respond(
        false,
        "A duplicate customer record already exists.", 
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return respond(
        false,
        "Customer validation failed.",
        { details: error.message },
        400
      );
    }

    return respond(
      false,
      "Unable to create customer.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
