
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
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

function validateProfile(body: any) {
  const registrationType = String(
    body.registrationType || "REGULAR"
  ).toUpperCase();

  const gstin = String(body.gstin || "").trim().toUpperCase();
  const pan = String(body.pan || "").trim().toUpperCase();

  if (!["REGULAR", "COMPOSITION", "UNREGISTERED"].includes(registrationType)) {
    return "Invalid GST registration type.";
  }

  if (
    registrationType !== "UNREGISTERED" &&
    !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)
  ) {
    return "Invalid GSTIN.";
  }

  if (registrationType === "UNREGISTERED" && gstin) {
    return "GSTIN must be empty for an unregistered business.";
  }

  if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
    return "Invalid PAN.";
  }

  if (
    registrationType !== "UNREGISTERED" &&
    pan &&
    gstin.slice(2, 12) !== pan
  ) {
    return "PAN does not match the PAN embedded in GSTIN.";
  }

  if (!String(body.legalName || "").trim()) {
    return "Legal business name is required.";
  }

  if (
    !String(body.address || "").trim() ||
    !String(body.city || "").trim() ||
    !String(body.state || "").trim()
  ) {
    return "Business address, city and state are required.";
  }

  if (!/^[0-9]{2}$/.test(String(body.stateCode || ""))) {
    return "Invalid state code.";
  }

  if (!/^[1-9][0-9]{5}$/.test(String(body.pincode || ""))) {
    return "Invalid PIN code.";
  }

  const ifsc = String(body.bankDetails?.ifsc || "").trim().toUpperCase();

  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    return "Invalid IFSC code.";
  }

  return null;
}

// GET: Fetch one profile
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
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

    return result(true, "Business profile fetched successfully.", profile);
  } catch (error) {
    console.error("[BUSINESS PROFILE GET BY ID]", error);
    return result(false, "Unable to fetch business profile.", null, 500);
  }
}

// PATCH: Update profile or set default
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return result(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await context.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return result(false, "Invalid profile ID.", null, 400);
    }

    const body = await request.json();

    await connectDB();

    const profile = await BusinessProfile.findOne({
      _id: id,
      ownerId: admin.id,
    });

    if (!profile) {
      return result(false, "Business profile not found.", null, 404);
    }

    // Default selection only
    if (body.isDefault === true && Object.keys(body).length === 1) {
      await BusinessProfile.updateMany(
        { ownerId: admin.id },
        { $set: { isDefault: false } }
      );

      profile.isDefault = true;
      await profile.save();

      return result(true, "Default business profile updated.", profile);
    }

    const error = validateProfile({
      ...profile.toObject(),
      ...body,
      bankDetails: {
        ...profile.bankDetails?.toObject?.(),
        ...body.bankDetails,
      },
      invoiceSettings: {
        ...profile.invoiceSettings?.toObject?.(),
        ...body.invoiceSettings,
      },
    });

    if (error) {
      return result(false, error, null, 400);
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
      "bankDetails",
      "invoiceSettings",
      "isActive",
    ];

    for (const key of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        (profile as any)[key] = body[key];
      }
    }

    const makeDefault = body.isDefault === true;

    if (makeDefault) {
      await BusinessProfile.updateMany(
        { ownerId: admin.id },
        { $set: { isDefault: false } }
      );
      profile.isDefault = true;
    }

    await profile.save();

    return result(true, "Business profile updated successfully.", profile);
  } catch (error: any) {
    if (error?.code === 11000) {
      return result(false, "This GSTIN already exists.", null, 409);
    }

    if (error?.name === "ValidationError") {
      return result(false, error.message, null, 400);
    }

    console.error("[BUSINESS PROFILE PATCH]", error);
    return result(false, "Unable to update business profile.", null, 500);
  }
}

// DELETE: Soft-delete profile
export async function DELETE(
  _request: NextRequest,
  context: RouteContext
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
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
      return result(false, "Active business profile not found.", null, 404);
    }

    profile.isActive = false;
    profile.isDefault = false;
    await profile.save();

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
      { id: profile._id, nextDefaultProfile: anotherProfile?._id || null }
    );
  } catch (error) {
    console.error("[BUSINESS PROFILE DELETE]", error);
    return result(false, "Unable to deactivate business profile.", null, 500);
  }
}
