
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

import connectDB from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import Customer from "@/models/Customer";
import BusinessProfile from "@/models/BusinessProfile";

export const dynamic = "force-dynamic";

class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "ApiError";
  }
}

function validId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    Types.ObjectId.isValid(value) &&
    new Types.ObjectId(value).toString() === value
  );
}

function errorResponse(error: unknown) {
  console.error("CUSTOMER DETAIL API ERROR:", error);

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
        message: "Customer code already exists.",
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
        ? Object.values(
            error.errors as Record<string, { message?: string }>
          ).map((item) => item.message || "Invalid field")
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

/**
 * Admin authentication
 * All customer detail operations require admin-token.
 */
async function getAdmin() {
  const admin = await requireAdmin();

  if (!admin?.id || !validId(admin.id)) {
    throw new ApiError("Unauthorized", 401);
  }

  return admin;
}

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Find customer belonging to the authenticated admin.
 * Ownership restriction is intentionally preserved.
 */
async function findOwnedCustomer(id: string, adminId: string) {
  if (!validId(id)) {
    throw new ApiError("Invalid customer ID");
  }

  const customer = await Customer.findOne({
    _id: id,
    ownerId: adminId,
  });

  if (!customer) {
    throw new ApiError("Customer not found", 404);
  }

  return customer;
}

// ======================================================
// GET: Individual customer
// ======================================================

export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await getAdmin();
    await connectDB();

    const { id } = await context.params;

    const customer = await findOwnedCustomer(id, admin.id);

    return NextResponse.json({
      success: true,
      customer,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

// ======================================================
// PATCH: Update customer
// ======================================================

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await getAdmin();
    await connectDB();

    const { id } = await context.params;

    const customer = await findOwnedCustomer(id, admin.id);

    if (!customer.isActive) {
      throw new ApiError("Inactive customer cannot be edited", 400);
    }

    const data = await request.json();

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new ApiError("Invalid request body");
    }

    // Business profile ownership validation
    if (data.businessProfileId !== undefined) {
      if (!validId(data.businessProfileId)) {
        throw new ApiError("Invalid business profile ID");
      }

      const business = await BusinessProfile.findOne({
        _id: data.businessProfileId,
        ownerId: admin.id,
        isActive: true,
      }).select("_id");

      if (!business) {
        throw new ApiError("Business profile not found", 404);
      }

      // Do not move an existing customer between business profiles.
      if (
        data.businessProfileId !==
        customer.businessProfileId.toString()
      ) {
        throw new ApiError(
          "Customer cannot be moved to another business profile"
        );
      }
    }

    const allowedFields = [
      "name",
      "customerCode",
      "customerType",
      "gstRegistrationType",
      "gstin",
      "pan",
      "phone",
      "email",
      "billingAddress",
      "shippingAddress",
      "sameAsBillingAddress",
      "creditLimit",
      "openingBalance",
      "notes",
    ];

    const unknownFields = Object.keys(data).filter(
      (key) =>
        !allowedFields.includes(key) &&
        key !== "businessProfileId"
    );

    if (unknownFields.length) {
      throw new ApiError(
        `Unsupported fields: ${unknownFields.join(", ")}`
      );
    }

    const current = customer.toObject();

    const merged = {
      ...current,
      ...data,
      billingAddress: {
        ...current.billingAddress?.toObject?.(),
        ...data.billingAddress,
      },
      shippingAddress: {
        ...current.shippingAddress?.toObject?.(),
        ...data.shippingAddress,
      },
    };

    const CUSTOMER_TYPES = [
      "RETAIL",
      "WHOLESALE",
      "DISTRIBUTOR",
      "OTHER",
    ];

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

    const name =
      typeof merged.name === "string" ? merged.name.trim() : "";

    if (name.length < 2 || name.length > 150) {
      throw new ApiError("Customer name must be 2–150 characters");
    }

    if (!CUSTOMER_TYPES.includes(merged.customerType)) {
      throw new ApiError("Invalid customer type");
    }

    if (!REGISTRATION_TYPES.includes(merged.gstRegistrationType)) {
      throw new ApiError("Invalid GST registration type");
    }

    const gstin = String(merged.gstin || "").trim().toUpperCase();
    const pan = String(merged.pan || "").trim().toUpperCase();
    const phone = String(merged.phone || "").trim();
    const email = String(merged.email || "").trim().toLowerCase();

    const customerCode = String(merged.customerCode || "")
      .trim()
      .toUpperCase();

    if (gstin && !GSTIN_REGEX.test(gstin)) {
      throw new ApiError("Invalid GSTIN format");
    }

    if (merged.gstRegistrationType === "REGISTERED" && !gstin) {
      throw new ApiError("GSTIN is required for registered customers");
    }

    if (pan && !PAN_REGEX.test(pan)) {
      throw new ApiError("Invalid PAN format");
    }

    if (phone && !PHONE_REGEX.test(phone)) {
      throw new ApiError("Invalid phone number");
    }

    if (email && !EMAIL_REGEX.test(email)) {
      throw new ApiError("Invalid email address");
    }

    if (customerCode.length > 30) {
      throw new ApiError("Customer code cannot exceed 30 characters");
    }

    const creditLimit = Number(merged.creditLimit);
    const openingBalance = Number(merged.openingBalance);

    if (!Number.isFinite(creditLimit) || creditLimit < 0) {
      throw new ApiError("Invalid credit limit");
    }

    if (!Number.isFinite(openingBalance)) {
      throw new ApiError("Invalid opening balance");
    }

    for (const [label, address] of [
      ["Billing", merged.billingAddress],
      ["Shipping", merged.shippingAddress],
    ] as const) {
      if (address?.stateCode && !/^[0-9]{2}$/.test(address.stateCode)) {
        throw new ApiError(
          `${label} address state code must be 2 digits`
        );
      }

      if (address?.pincode && !/^[0-9]{6}$/.test(address.pincode)) {
        throw new ApiError(
          `${label} address pincode must be 6 digits`
        );
      }
    }

    customer.set({
      name,
      customerCode,
      customerType: merged.customerType,
      gstRegistrationType: merged.gstRegistrationType,
      gstin,
      pan,
      phone,
      email,
      creditLimit,
      openingBalance,
      billingAddress: merged.billingAddress,
      shippingAddress: merged.sameAsBillingAddress
        ? merged.billingAddress
        : merged.shippingAddress,
      sameAsBillingAddress: Boolean(merged.sameAsBillingAddress),
      notes: String(merged.notes || "").trim(),
    });

    await customer.save();

    return NextResponse.json({
      success: true,
      message: "Customer updated successfully",
      customer,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

// ======================================================
// DELETE: Safe soft delete
// ======================================================

export async function DELETE(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await getAdmin();
    await connectDB();

    const { id } = await context.params;

    const customer = await findOwnedCustomer(id, admin.id);

    if (!customer.isActive) {
      throw new ApiError("Customer is already inactive");
    }

    customer.isActive = false;

    await customer.save();

    return NextResponse.json({
      success: true,
      message: "Customer deactivated successfully",
      customerId: customer._id,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
