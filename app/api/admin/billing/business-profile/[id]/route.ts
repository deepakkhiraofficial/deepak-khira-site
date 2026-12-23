import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";
import BusinessProfile from "@/models/BusinessProfile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function result(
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

// Validate complete merged profile data
function validateProfile(body: any): string | null {
  const registrationType = cleanString(
    body.registrationType || "REGULAR"
  ).toUpperCase();

  const businessType = cleanString(
    body.businessType || "PROPRIETORSHIP"
  ).toUpperCase();

  const gstin = cleanString(body.gstin).toUpperCase();
  const pan = cleanString(body.pan).toUpperCase();

  if (
    !["REGULAR", "COMPOSITION", "UNREGISTERED"].includes(
      registrationType
    )
  ) {
    return "Invalid GST registration type.";
  }

  if (
    !["PROPRIETORSHIP", "PARTNERSHIP", "COMPANY", "OTHER"].includes(
      businessType
    )
  ) {
    return "Invalid business type.";
  }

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

  if (
    registrationType !== "UNREGISTERED" &&
    pan &&
    gstin.slice(2, 12) !== pan
  ) {
    return "PAN does not match the PAN embedded in GSTIN.";
  }

  if (!cleanString(body.legalName)) {
    return "Legal business name is required.";
  }

  if (
    !cleanString(body.address) ||
    !cleanString(body.city) ||
    !cleanString(body.state)
  ) {
    return "Business address, city and state are required.";
  }

  if (!/^[0-9]{2}$/.test(cleanString(body.stateCode))) {
    return "Invalid state code.";
  }

  if (!/^[1-9][0-9]{5}$/.test(cleanString(body.pincode))) {
    return "Invalid PIN code.";
  }

  const phone = cleanString(body.phone);
  const email = cleanString(body.email).toLowerCase();

  if (phone && !/^[0-9+\-\s]{7,15}$/.test(phone)) {
    return "Please enter a valid phone number.";
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Please enter a valid email address.";
  }

  const bank = body.bankDetails || {};

  const ifsc = cleanString(bank.ifsc).toUpperCase();
  const upiId = cleanString(bank.upiId).toLowerCase();

  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    return "Please enter a valid IFSC code.";
  }

  if (
    upiId &&
    !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/.test(upiId)
  ) {
    return "Please enter a valid UPI ID.";
  }

  return null;
}

// GET: Fetch one Business Profile
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await requireAdminPermission(
      "admin.gst.business-profiles.view"
    );

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return result(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return result(false, "Invalid profile ID.", null, 400);
    }

    await connectDB();

    const profile = await BusinessProfile.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!profile) {
      return result(false, "Business profile not found.", null, 404);
    }

    return result(
      true,
      "Business profile fetched successfully.",
      profile
    );
  } catch (error) {
    console.error("[BUSINESS PROFILE GET BY ID]", error);

    return result(
      false,
      "Unable to fetch business profile.",
      null,
      500
    );
  }
}

// PATCH: Update Business Profile / Set Default
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await requireAdminPermission(
      "admin.gst.business-profiles.manage"
    );

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return result(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return result(false, "Invalid profile ID.", null, 400);
    }

    const body = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return result(false, "Invalid request body.", null, 400);
    }

    await connectDB();

    const profile = await BusinessProfile.findOne({
      _id: id,
      ownerId: admin.id,
    });

    if (!profile) {
      return result(false, "Business profile not found.", null, 404);
    }

    // Default selection only
    if (
      body.isDefault === true &&
      Object.keys(body).length === 1
    ) {
      await BusinessProfile.updateMany(
        { ownerId: admin.id },
        { $set: { isDefault: false } }
      );

      profile.isDefault = true;
      await profile.save();

      return result(
        true,
        "Default business profile updated.",
        profile
      );
    }

    // Preserve existing nested data during partial updates
    const existingBank =
      profile.bankDetails?.toObject?.() ||
      profile.bankDetails ||
      {};

    const existingInvoice =
      profile.invoiceSettings?.toObject?.() ||
      profile.invoiceSettings ||
      {};

    const mergedBank = {
      ...existingBank,
      ...(body.bankDetails || {}),
    };

    const mergedInvoice = {
      ...existingInvoice,
      ...(body.invoiceSettings || {}),
    };

    const mergedProfile = {
      ...profile.toObject(),
      ...body,
      bankDetails: {
        ...mergedBank,
        ifsc: cleanString(mergedBank.ifsc).toUpperCase(),
        upiId: cleanString(mergedBank.upiId).toLowerCase(),
      },
      invoiceSettings: mergedInvoice,
    };

    const validationError = validateProfile(mergedProfile);

    if (validationError) {
      return result(false, validationError, null, 400);
    }

    // Duplicate GSTIN check excluding current profile
    const normalizedGstin = cleanString(
      mergedProfile.gstin
    ).toUpperCase();

    if (normalizedGstin) {
      const duplicate = await BusinessProfile.findOne({
        ownerId: admin.id,
        gstin: normalizedGstin,
        _id: { $ne: id },
      })
        .select("_id")
        .lean();

      if (duplicate) {
        return result(
          false,
          "This GSTIN is already registered in another business profile.",
          null,
          409
        );
      }
    }

    const allowedFields = [
      "legalName",
      "tradeName",
      "registrationType",
      "gstin",
      "pan",
      "businessType",
      "phone",
      "email",
      "website",
      "address",
      "city",
      "district",
      "state",
      "stateCode",
      "pincode",
      "isActive",
    ];

    // Update normal fields
    for (const key of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        (profile as any)[key] = body[key];
      }
    }

    // Update bank details without removing existing values
    if (
      Object.prototype.hasOwnProperty.call(body, "bankDetails")
    ) {
      profile.set("bankDetails", {
        bankName: cleanString(mergedBank.bankName),
        accountHolder: cleanString(mergedBank.accountHolder),
        accountNumber: cleanString(mergedBank.accountNumber),
        ifsc: cleanString(mergedBank.ifsc).toUpperCase(),
        branch: cleanString(mergedBank.branch),
        upiId: cleanString(mergedBank.upiId).toLowerCase(),
      });
    }

    // Update invoice settings without removing existing values
    if (
      Object.prototype.hasOwnProperty.call(body, "invoiceSettings")
    ) {
      profile.set("invoiceSettings", {
        ...mergedInvoice,
      });
    }

    // Change default profile
    if (body.isDefault === true) {
      await BusinessProfile.updateMany(
        { ownerId: admin.id },
        { $set: { isDefault: false } }
      );

      profile.isDefault = true;
    }

    await profile.save();

    return result(
      true,
      "Business profile updated successfully.",
      profile
    );
  } catch (error: any) {
    if (error?.code === 11000) {
      return result(
        false,
        "This GSTIN already exists.",
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return result(false, error.message, null, 400);
    }

    console.error("[BUSINESS PROFILE PATCH]", error);

    return result(
      false,
      "Unable to update business profile.",
      null,
      500
    );
  }
}

// DELETE: Soft Delete Business Profile
export async function DELETE(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await requireAdminPermission(
      "admin.gst.business-profiles.manage"
    );

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return result(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return result(false, "Invalid profile ID.", null, 400);
    }

    await connectDB();

    const profile = await BusinessProfile.findOne({
      _id: id,
      ownerId: admin.id,
      isActive: true,
    });

    if (!profile) {
      return result(
        false,
        "Active business profile not found.",
        null,
        404
      );
    }

    profile.isActive = false;
    profile.isDefault = false;

    await profile.save();

    // Select another active profile as default
    const anotherProfile = await BusinessProfile.findOne({
      ownerId: admin.id,
      isActive: true,
    }).sort({ createdAt: 1 });

    if (anotherProfile) {
      anotherProfile.isDefault = true;
      await anotherProfile.save();
    }

    return result(
      true,
      "Business profile deactivated successfully.",
      {
        id: profile._id,
        nextDefaultProfile: anotherProfile?._id || null,
      }
    );
  } catch (error: any) {
    console.error("[BUSINESS PROFILE DELETE]", error);

    if (error?.name === "ValidationError") {
      return result(false, error.message, null, 400);
    }

    return result(
      false,
      "Unable to deactivate business profile.",
      null,
      500
    );
  }
}
