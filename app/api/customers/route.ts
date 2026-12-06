
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

import connectDB from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import Customer from "@/models/Customer";
import BusinessProfile from "@/models/BusinessProfile";

export const dynamic = "force-dynamic";

const CUSTOMER_TYPES = ["RETAIL", "WHOLESALE", "DISTRIBUTOR", "OTHER"];
const REGISTRATION_TYPES = [
  "REGISTERED",
  "UNREGISTERED",
  "COMPOSITION",
  "SEZ",
  "CONSUMER",
  "OTHER",
];

const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9\s()-]{7,20}$/;

type Data = Record<string, any>;

class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function objectId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Types.ObjectId.isValid(value) &&
    new Types.ObjectId(value).toString() === value
  );
}

function stringValue(
  value: unknown,
  field: string,
  max = 150,
  required = false
): string {
  if (value === undefined || value === null) {
    if (required) throw new ApiError(`${field} is required`);
    return "";
  }

  if (typeof value !== "string") {
    throw new ApiError(`${field} must be text`);
  }

  const result = value.trim();

  if (required && !result) {
    throw new ApiError(`${field} is required`);
  }

  if (result.length > max) {
    throw new ApiError(`${field} cannot exceed ${max} characters`);
  }

  return result;
}

function numberValue(
  value: unknown,
  field: string,
  fallback = 0
): number {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const result = Number(value);

  if (!Number.isFinite(result)) {
    throw new ApiError(`${field} must be a valid number`);
  }

  return result;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;

  throw new ApiError("Invalid boolean value");
}

function cleanAddress(value: unknown, field: string, previous: Data = {}) {
  if (value === undefined) return previous;

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError(`${field} must be an object`);
  }

  const input = value as Data;

  const address = {
    addressLine1: stringValue(input.addressLine1 ?? "", `${field} line 1`, 200),
    addressLine2: stringValue(input.addressLine2 ?? "", `${field} line 2`, 200),
    city: stringValue(input.city ?? "", `${field} city`, 100),
    district: stringValue(input.district ?? "", `${field} district`, 100),
    state: stringValue(input.state ?? "", `${field} state`, 100),
    stateCode: stringValue(input.stateCode ?? "", `${field} state code`, 2),
    pincode: stringValue(input.pincode ?? "", `${field} pincode`, 6),
    country: stringValue(input.country ?? "India", `${field} country`, 100),
  };

  if (address.stateCode && !/^[0-9]{2}$/.test(address.stateCode)) {
    throw new ApiError(`${field}: state code must be 2 digits`);
  }

  if (address.pincode && !/^[0-9]{6}$/.test(address.pincode)) {
    throw new ApiError(`${field}: pincode must be 6 digits`);
  }

  return address;
}

function errorResponse(error: unknown) {
  console.error("CUSTOMER API ERROR:", error);

  if (error instanceof ApiError) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: error.status }
    );
  }

  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === 11000
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Customer code already exists in this business.",
        code: "DUPLICATE_CUSTOMER_CODE",
      },
      { status: 409 }
    );
  }

  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    error.name === "ValidationError"
  ) {
    const errors =
      "errors" in error && error.errors
        ? Object.values(error.errors as Data).map(
            (item: any) => item.message
          )
        : [];

    return NextResponse.json(
      { success: false, message: "Validation failed", errors },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      success: false,
      message: error instanceof Error ? error.message : "Server error",
    },
    { status: 500 }
  );
}

async function getAuthenticatedUser() {
  const user = await requireAdmin();

  if (!user?.id || !objectId(user.id) || user.role !== "admin") {
    throw new ApiError("Unauthorized", 401);
  }

  return user;
}

async function verifyBusiness(businessProfileId: string, userId: string) {
  const business = await BusinessProfile.findOne({
    _id: businessProfileId,
    ownerId: userId,
    isActive: true,
  }).select("_id");

  if (!business) {
    throw new ApiError("Business profile not found or inactive", 404);
  }
}

function validateCustomer(data: Data, existing?: Data) {
  const name = stringValue(
    data.name ?? existing?.name,
    "Customer name",
    150,
    true
  );

  if (name.length < 2) {
    throw new ApiError("Customer name must contain at least 2 characters");
  }

  const customerType = data.customerType ?? existing?.customerType ?? "RETAIL";

  if (!CUSTOMER_TYPES.includes(customerType)) {
    throw new ApiError("Invalid customer type");
  }

  const gstRegistrationType =
    data.gstRegistrationType ??
    existing?.gstRegistrationType ??
    "UNREGISTERED";

  if (!REGISTRATION_TYPES.includes(gstRegistrationType)) {
    throw new ApiError("Invalid GST registration type");
  }

  const gstin = stringValue(
    data.gstin ?? existing?.gstin,
    "GSTIN",
    15
  ).toUpperCase();

  if (gstin && !GSTIN_REGEX.test(gstin)) {
    throw new ApiError("Invalid GSTIN format");
  }

  if (gstRegistrationType === "REGISTERED" && !gstin) {
    throw new ApiError("GSTIN is required for registered customers");
  }

  const pan = stringValue(data.pan ?? existing?.pan, "PAN", 10).toUpperCase();

  if (pan && !PAN_REGEX.test(pan)) {
    throw new ApiError("Invalid PAN format");
  }

  const phone = stringValue(
    data.phone ?? existing?.phone,
    "Phone",
    20
  );

  if (phone && !PHONE_REGEX.test(phone)) {
    throw new ApiError("Invalid phone number");
  }

  const email = stringValue(
    data.email ?? existing?.email,
    "Email",
    150
  ).toLowerCase();

  if (email && !EMAIL_REGEX.test(email)) {
    throw new ApiError("Invalid email address");
  }

  const customerCode = stringValue(
    data.customerCode ?? existing?.customerCode,
    "Customer code",
    30
  ).toUpperCase();

  const creditLimit = numberValue(
    data.creditLimit,
    "Credit limit",
    existing?.creditLimit ?? 0
  );

  const openingBalance = numberValue(
    data.openingBalance,
    "Opening balance",
    existing?.openingBalance ?? 0
  );

  if (creditLimit < 0) {
    throw new ApiError("Credit limit cannot be negative");
  }

  const sameAsBillingAddress = booleanValue(
    data.sameAsBillingAddress,
    existing?.sameAsBillingAddress ?? true
  );

  const billingAddress = cleanAddress(
    data.billingAddress,
    "Billing address",
    existing?.billingAddress?.toObject?.() ??
      existing?.billingAddress ??
      {}
  );

  const shippingAddress = sameAsBillingAddress
    ? billingAddress
    : cleanAddress(
        data.shippingAddress,
        "Shipping address",
        existing?.shippingAddress?.toObject?.() ??
          existing?.shippingAddress ??
          {}
      );

  const notes = stringValue(
    data.notes ?? existing?.notes,
    "Notes",
    2000
  );

  return {
    name,
    customerCode,
    customerType,
    gstRegistrationType,
    gstin,
    pan,
    phone,
    email,
    creditLimit,
    openingBalance,
    billingAddress,
    shippingAddress,
    sameAsBillingAddress,
    notes,
  };
}

// GET: List, search, filter and pagination
export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    await connectDB();

    const params = request.nextUrl.searchParams;

    const businessProfileId = params.get("businessProfileId");
    const search = (params.get("search") || "").trim();
    const customerType = params.get("customerType");
    const gstRegistrationType = params.get("gstRegistrationType");
    const status = params.get("status") || "active";

    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(params.get("limit")) || 20)
    );

    if (businessProfileId) {
      if (!objectId(businessProfileId)) {
        throw new ApiError("Invalid business profile ID");
      }

      await verifyBusiness(businessProfileId, user.id);
    }

    if (customerType && !CUSTOMER_TYPES.includes(customerType)) {
      throw new ApiError("Invalid customer type filter");
    }

    if (
      gstRegistrationType &&
      !REGISTRATION_TYPES.includes(gstRegistrationType)
    ) {
      throw new ApiError("Invalid GST registration filter");
    }

    const filter: Data = {
      ownerId: new Types.ObjectId(user.id),
    };

    if (businessProfileId) {
      filter.businessProfileId = new Types.ObjectId(businessProfileId);
    }

    if (status === "active") filter.isActive = true;
    else if (status === "inactive") filter.isActive = false;
    else if (status !== "all") throw new ApiError("Invalid status filter");

    if (customerType) filter.customerType = customerType;
    if (gstRegistrationType) {
      filter.gstRegistrationType = gstRegistrationType;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");

      filter.$or = [
        { name: regex },
        { customerCode: regex },
        { phone: regex },
        { email: regex },
        { gstin: regex },
      ];
    }

    const [customers, total] = await Promise.all([
      Customer.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Customer.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      customers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

// POST: Create customer
export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    await connectDB();

    const data = await request.json();

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new ApiError("Invalid request body");
    }

    if (!objectId(data.businessProfileId)) {
      throw new ApiError("Valid businessProfileId is required");
    }

    await verifyBusiness(data.businessProfileId, user.id);

    const customerData = validateCustomer(data);

    const customer = await Customer.create({
      ...customerData,
      ownerId: new Types.ObjectId(user.id),
      businessProfileId: new Types.ObjectId(data.businessProfileId),
      isActive: true,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Customer created successfully",
        customer,
      },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
