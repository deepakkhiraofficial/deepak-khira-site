
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingCustomer from "@/models/BillingCustomer";
import BusinessProfile from "@/models/BusinessProfile";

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


const INDIAN_GST_STATE_CODES: Record<string, string> = {
  "JAMMU AND KASHMIR": "01",
  "HIMACHAL PRADESH": "02",
  "PUNJAB": "03",
  "CHANDIGARH": "04",
  "UTTARAKHAND": "05",
  "HARYANA": "06",
  "DELHI": "07",
  "RAJASTHAN": "08",
  "UTTAR PRADESH": "09",
  "BIHAR": "10",
  "SIKKIM": "11",
  "ARUNACHAL PRADESH": "12",
  "NAGALAND": "13",
  "MANIPUR": "14",
  "MIZORAM": "15",
  "TRIPURA": "16",
  "MEGHALAYA": "17",
  "ASSAM": "18",
  "WEST BENGAL": "19",
  "JHARKHAND": "20",
  "ODISHA": "21",
  "CHHATTISGARH": "22",
  "MADHYA PRADESH": "23",
  "GUJARAT": "24",
  "DADRA AND NAGAR HAVELI AND DAMAN AND DIU": "26",
  "MAHARASHTRA": "27",
  "KARNATAKA": "29",
  "GOA": "30",
  "LAKSHADWEEP": "31",
  "KERALA": "32",
  "TAMIL NADU": "33",
  "PUDUCHERRY": "34",
  "ANDAMAN AND NICOBAR ISLANDS": "35",
  "TELANGANA": "36",
  "ANDHRA PRADESH": "37",
  "LADAKH": "38",
};

function resolveIndianStateCode(
  state: string,
  providedCode?: string
): string {
  const code = String(providedCode || "").trim();

  if (/^[0-9]{2}$/.test(code)) {
    return code;
  }

  const normalizedState = String(state || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");

  return INDIAN_GST_STATE_CODES[normalizedState] || "";
}



function validateAddress(address: any) {
  if (!address || typeof address !== "object") return {};

  const state = String(address.state || "").trim();

  return {
    addressLine1: String(address.addressLine1 || "").trim(),
    addressLine2: String(address.addressLine2 || "").trim(),
    city: String(address.city || "").trim(),
    district: String(address.district || "").trim(),
    state,
    stateCode: resolveIndianStateCode(
      state,
      address.stateCode
    ),
    pincode: String(address.pincode || "").trim(),
    country: String(address.country || "India").trim(),
  };
}


function validateCustomer(body: any) {
  const customerName = String(body.customerName || "").trim();
  const businessProfileId = String(body.businessProfileId || "");
  const customerType = String(
    body.customerType || "UNREGISTERED"
  ).toUpperCase();

  const gstin = String(body.gstin || "").trim().toUpperCase();
  const phone = String(body.phone || "").trim();
  const openingBalance = Number(body.openingBalance || 0);
  const creditLimit = Number(body.creditLimit || 0);
  const balanceType = String(
    body.balanceType || "RECEIVABLE"
  ).toUpperCase();

  if (!customerName) return "Customer name is required.";

  if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
    return "Select a valid business profile.";
  }

  if (!["REGISTERED", "UNREGISTERED"].includes(customerType)) {
    return "Invalid customer type.";
  }

  if (customerType === "REGISTERED" && !gstin) {
    return "GSTIN is required for registered customers.";
  }

  if (
    gstin &&
    !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)
  ) {
    return "Invalid GSTIN format.";
  }

  if (!/^[0-9]{10}$/.test(phone)) {
    return "Enter a valid 10-digit mobile number.";
  }

  if (
    !Number.isFinite(openingBalance) ||
    !Number.isFinite(creditLimit) ||
    openingBalance < 0 ||
    creditLimit < 0
  ) {
    return "Opening balance and credit limit must be non-negative.";
  }

  if (!["RECEIVABLE", "PAYABLE"].includes(balanceType)) {
    return "Invalid balance type.";
  }

  return {
    businessProfileId,
    customerType,
    customerName,
    businessName: String(body.businessName || "").trim(),
    gstin,
    phone,
    alternatePhone: String(body.alternatePhone || "").trim(),
    email: String(body.email || "").trim().toLowerCase(),
    billingAddress: validateAddress(body.billingAddress),
    shippingAddress: body.sameAsBilling
      ? validateAddress(body.billingAddress)
      : validateAddress(body.shippingAddress),
    sameAsBilling: body.sameAsBilling !== false,
    openingBalance,
    balanceType,
    creditLimit,
    notes: String(body.notes || "").trim(),
    isActive: true,
  };
}

// GET: List and search customers
export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;
    const search = (params.get("search") || "").trim();
    const businessProfileId = params.get("businessProfileId") || "";
    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.get("limit")) || 20));

    const filter: any = {
      ownerId: admin.id,
      isActive: true,
    };

    if (businessProfileId) {
      if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
        return respond(false, "Invalid business profile ID.", null, 400);
      }

      filter.businessProfileId = businessProfileId;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { customerName: { $regex: escaped, $options: "i" } },
        { businessName: { $regex: escaped, $options: "i" } },
        { phone: { $regex: escaped, $options: "i" } },
        { gstin: { $regex: escaped, $options: "i" } },
      ];
    }

    const [customers, total] = await Promise.all([
      BillingCustomer.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      BillingCustomer.countDocuments(filter),
    ]);

    return respond(true, "Customers fetched successfully.", {
      customers,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("[BILLING CUSTOMERS GET]", error);

    return respond(false, "Unable to fetch customers.", null, 500);
  }
}

// POST: Create customer
export async function POST(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    const body = await request.json();
    const payload = validateCustomer(body);

    if (typeof payload === "string") {
      return respond(false, payload, null, 400);
    }

    await connectDB();

    const business = await BusinessProfile.findOne({
      _id: payload.businessProfileId,
      ownerId: admin.id,
      isActive: true,
    }).lean();

    if (!business) {
      return respond(false, "Active business profile not found.", null, 404);
    }

    const customer = await BillingCustomer.create({
      ...payload,
      ownerId: admin.id,
    });

    return respond(
      true,
      "Customer created successfully.",
      customer,
      201
    );
  } catch (error: any) {
    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400);
    }

    console.error("[BILLING CUSTOMERS POST]", error);

    return respond(false, "Unable to create customer.", null, 500);
  }
}
