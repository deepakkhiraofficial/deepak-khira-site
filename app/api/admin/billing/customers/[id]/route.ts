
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

function validateAddress(address: any) {
  if (!address || typeof address !== "object") return {};

  return {
    addressLine1: String(address.addressLine1 || "").trim(),
    addressLine2: String(address.addressLine2 || "").trim(),
    city: String(address.city || "").trim(),
    district: String(address.district || "").trim(),
    state: String(address.state || "").trim(),
    stateCode: String(address.stateCode || "").trim(),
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
  };
}

// GET: Single customer details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    await connectDB();

    const customer = await BillingCustomer.findOne({
      _id: id,
      ownerId: admin.id,
      isActive: true,
    }).lean();

    if (!customer) {
      return respond(false, "Customer not found.", null, 404);
    }

    return respond(true, "Customer fetched successfully.", customer);
  } catch (error) {
    console.error("[BILLING CUSTOMER GET]", error);
    return respond(false, "Unable to fetch customer.", null, 500);
  }
}

// PATCH: Update customer
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid customer ID.", null, 400);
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

    const customer = await BillingCustomer.findOneAndUpdate(
      {
        _id: id,
        ownerId: admin.id,
        isActive: true,
      },
      {
        $set: payload,
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!customer) {
      return respond(false, "Customer not found.", null, 404);
    }

    return respond(true, "Customer updated successfully.", customer);
  } catch (error: any) {
    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400);
    }

    console.error("[BILLING CUSTOMER PATCH]", error);
    return respond(false, "Unable to update customer.", null, 500);
  }
}

// DELETE: Soft delete customer
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid customer ID.", null, 400);
    }

    await connectDB();

    const customer = await BillingCustomer.findOneAndUpdate(
      {
        _id: id,
        ownerId: admin.id,
        isActive: true,
      },
      {
        $set: { isActive: false },
      },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

    if (!customer) {
      return respond(false, "Customer not found.", null, 404);
    }

    return respond(
      true,
      "Customer moved to inactive successfully.",
      { id: customer._id, isActive: customer.isActive }
    );
  } catch (error) {
    console.error("[BILLING CUSTOMER DELETE]", error);
    return respond(false, "Unable to delete customer.", null, 500);
  }
}
