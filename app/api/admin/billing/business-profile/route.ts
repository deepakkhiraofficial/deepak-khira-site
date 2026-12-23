import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";
import BusinessProfile from "@/models/BusinessProfile";
import clsx from "clsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function response(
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

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function validatePayload(body: any) {
  const registrationType = cleanString(
    body.registrationType || "REGULAR"
  ).toUpperCase();

  const businessType = cleanString(
    body.businessType || "PROPRIETORSHIP"
  ).toUpperCase();

  if (!["REGULAR", "COMPOSITION", "UNREGISTERED"].includes(registrationType)) {
    return "Invalid GST registration type.";
  }

  if (!["PROPRIETORSHIP", "PARTNERSHIP", "COMPANY", "OTHER"].includes(businessType)) {
    return "Invalid business type.";
  }

  const legalName = cleanString(body.legalName);
  const address = cleanString(body.address);
  const city = cleanString(body.city);
  const state = cleanString(body.state);
  const stateCode = cleanString(body.stateCode);
  const pincode = cleanString(body.pincode);

  if (!legalName || !address || !city || !state || !stateCode || !pincode) {
    return "Please fill all required business and address fields.";
  }

  const gstin = cleanString(body.gstin).toUpperCase();
  const pan = cleanString(body.pan).toUpperCase();

  if (
    registrationType !== "UNREGISTERED" &&
    !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)
  ) {
    return "Please enter a valid GSTIN.";
  }

  if (registrationType === "UNREGISTERED" && gstin) {
    return "GSTIN must be empty for an unregistered business.";
  }

  if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
    return "Please enter a valid PAN.";
  }

  if (!/^[0-9]{2}$/.test(stateCode)) {
    return "State code must contain exactly 2 digits.";
  }

  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return "Please enter a valid 6-digit PIN code.";
  }

  const phone = cleanString(body.phone);
  const email = cleanString(body.email).toLowerCase();

  if (phone && !/^[0-9+\-\s]{7,15}$/.test(phone)) {
    return "Please enter a valid phone number.";
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Please enter a valid email address.";
  }

  // Bank Details
  const bank = body.bankDetails || {};
  const invoice = body.invoiceSettings || {};

  const ifsc = cleanString(bank.ifsc).toUpperCase();
  const upiId = cleanString(bank.upiId).toLowerCase();

  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    return "Please enter a valid IFSC code.";
  }

  // UPI ID validation
  if (
    upiId &&
    !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/.test(upiId)
  ) {
    return "Please enter a valid UPI ID.";
  }

  return {
    legalName,
    tradeName: cleanString(body.tradeName),
    registrationType,
    gstin,
    pan,
    businessType,
    phone,
    email,
    website: cleanString(body.website),
    address,
    city,
    district: cleanString(body.district),
    state,
    stateCode,
    pincode,
    country: "India",

    bankDetails: {
      bankName: cleanString(bank.bankName),
      accountHolder: cleanString(bank.accountHolder),
      accountNumber: cleanString(bank.accountNumber),
      ifsc,
      branch: cleanString(bank.branch),
      upiId,
    },

    invoiceSettings: {
      prefix: cleanString(invoice.prefix || "INV").toUpperCase(),
      terms: cleanString(invoice.terms),
      footer: cleanString(
        invoice.footer || "Thank you for your business!"
      ),
      showBankDetails: invoice.showBankDetails !== false,
    },

    isDefault: body.isDefault === true,
    isActive: body.isActive !== false,
  };
}

// GET: List Business Profiles
export async function GET() {
  try {
    const admin = await requireAdminPermission(
      "admin.gst.business-profiles.view"
    );

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return response(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const profiles = await BusinessProfile.find({
      ownerId: admin.id,
    })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();

    return response(
      true,
      "Business profiles fetched successfully.",
      profiles
    );
  } catch (error) {
    console.error("[BUSINESS PROFILE GET]", error);

    return response(
      false,
      "Unable to fetch business profiles.",
      null,
      500
    );
  }
}

// POST: Create Business Profile
export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdminPermission(
      "admin.gst.business-profiles.manage"
    );

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return response(false, "Unauthorized admin access.", null, 401);
    }

    const body = await request.json();
    const payload = validatePayload(body);

    if (typeof payload === "string") {
      return response(false, payload, null, 400);
    }

    await connectDB();

    // Duplicate GSTIN check
    if (payload.gstin) {
      const existing = await BusinessProfile.findOne({
        ownerId: admin.id,
        gstin: payload.gstin,
      })
        .select("_id")
        .lean();

      if (existing) {
        return response(
          false,
          "This GSTIN is already registered in your profiles.",
          null,
          409
        );
      }
    }

    // First profile automatically becomes default
    const profileCount = await BusinessProfile.countDocuments({
      ownerId: admin.id,
    });

    const makeDefault = payload.isDefault || profileCount === 0;

    if (makeDefault) {
      await BusinessProfile.updateMany(
        { ownerId: admin.id },
        { $set: { isDefault: false } }
      );
    }

    const profile = await BusinessProfile.create({
      ...payload,
      ownerId: admin.id,
      isDefault: makeDefault,
    });

    return response(
      true,
      "Business profile created successfully.",
      profile,
      201
    );
  } catch (error: any) {
    if (error?.code === 11000) {
      return response(
        false,
        "A profile with this GSTIN already exists.",
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return response(false, error.message, null, 400);
    }

    console.error("[BUSINESS PROFILE POST]", error);

    return response(
      false,
      "Unable to create business profile.",
      null,
      500
    );
  }
}
