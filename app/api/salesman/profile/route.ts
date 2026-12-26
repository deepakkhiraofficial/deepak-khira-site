
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import { requireSalesman } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

async function getSalesmanContext() {
  const auth = await requireSalesman();

  if (!auth) {
    return {
      error: "Unauthorized. Salesman login required.",
      status: 401 as const,
    };
  }

  await connectDB();

  const salesman = await User.findOne({
    _id: auth.id,
    role: "salesman",
  }).select(
    "_id name email role isActive isArchived ownerId businessProfileId assignedBrands profile"
  );

  if (
    !salesman ||
    salesman.isActive === false ||
    salesman.isArchived === true
  ) {
    return {
      error: "Salesman account is inactive, archived or unavailable.",
      status: 403 as const,
    };
  }

  if (
    !salesman.ownerId ||
    !salesman.businessProfileId ||
    !mongoose.isValidObjectId(salesman.ownerId) ||
    !mongoose.isValidObjectId(salesman.businessProfileId)
  ) {
    return {
      error: "Invalid Business Profile assignment.",
      status: 403 as const,
    };
  }

  const admin = await User.findOne({
    _id: salesman.ownerId,
    role: "admin",
    isActive: { $ne: false },
    isArchived: { $ne: true },
  }).select("_id");

  if (!admin) {
    return {
      error: "Assigned Admin is inactive or unavailable.",
      status: 403 as const,
    };
  }

  const businessProfile = await BusinessProfile.findOne({
    _id: salesman.businessProfileId,
    ownerId: admin._id,
    isActive: true,
  })
    .select(
      "_id legalName tradeName phone email address city district state pincode"
    )
    .lean();

  if (!businessProfile) {
    return {
      error: "Assigned Business Profile is invalid or inactive.",
      status: 403 as const,
    };
  }

  return { salesman, businessProfile };
}

function safeProfile(profile: unknown) {
  const data =
    profile && typeof profile === "object"
      ? (profile as Record<string, unknown>)
      : {};

  const rawDate = data.joiningDate;
  let joiningDate = "";

  if (rawDate) {
    const parsed = new Date(rawDate as string | number | Date);

    if (!Number.isNaN(parsed.getTime())) {
      joiningDate = parsed.toISOString().slice(0, 10);
    }
  }

  return {
    mobile: String(data.mobile || ""),
    photo: String(data.photo || ""),
    address: String(data.address || ""),
    city: String(data.city || ""),
    state: String(data.state || ""),
    pinCode: String(data.pinCode || ""),
    joiningDate,
    employeeId: String(data.employeeId || ""),
    emergencyContact: String(data.emergencyContact || ""),
    remarks: String(data.remarks || ""),
  };
}

export async function GET() {
  try {
    const context = await getSalesmanContext();

    if ("error" in context) {
      return jsonResponse(
        { success: false, message: context.error },
        context.status
      );
    }

    const { salesman, businessProfile } = context;

    return jsonResponse({
      success: true,
      user: {
        id: salesman._id.toString(),
        name: salesman.name,
        email: salesman.email,
        role: "salesman",
        profile: safeProfile(salesman.get("profile")),
        assignedBrandCount: Array.isArray(salesman.assignedBrands)
          ? salesman.assignedBrands.length
          : 0,
      },
      businessProfile: {
        id: businessProfile._id.toString(),
        legalName: businessProfile.legalName,
        tradeName: businessProfile.tradeName || "",
        phone: businessProfile.phone || "",
        email: businessProfile.email || "",
        address: businessProfile.address,
        city: businessProfile.city,
        district: businessProfile.district || "",
        state: businessProfile.state,
        pincode: businessProfile.pincode,
      },
    });
  } catch (error) {
    console.error(
      "SALESMAN PROFILE GET ERROR:",
      error instanceof Error ? error.message : error
    );

    return jsonResponse(
      { success: false, message: "Unable to load salesman profile." },
      500
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";

    if (!contentType.toLowerCase().includes("application/json")) {
      return jsonResponse(
        { success: false, message: "Content-Type must be application/json." },
        415
      );
    }

    const contentLength = Number(req.headers.get("content-length") || 0);

    if (contentLength > 20 * 1024) {
      return jsonResponse(
        { success: false, message: "Request body is too large." },
        413
      );
    }

    const context = await getSalesmanContext();

    if ("error" in context) {
      return jsonResponse(
        { success: false, message: context.error },
        context.status
      );
    }

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return jsonResponse(
        { success: false, message: "Invalid JSON request body." },
        400
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse(
        { success: false, message: "Invalid profile data." },
        400
      );
    }

    const data = body as Record<string, unknown>;

    const allowedKeys = new Set([
      "name",
      "mobile",
      "address",
      "city",
      "state",
      "pinCode",
      "joiningDate",
      "employeeId",
      "emergencyContact",
      "remarks",
    ]);

    const unknownKeys = Object.keys(data).filter(
      (key) => !allowedKeys.has(key)
    );

    if (unknownKeys.length > 0) {
      return jsonResponse(
        {
          success: false,
          message: `Fields cannot be updated: ${unknownKeys.join(", ")}`,
        },
        400
      );
    }

    const { salesman } = context;

    const limits: Record<string, number> = {
      name: 80,
      mobile: 20,
      address: 250,
      city: 80,
      state: 80,
      pinCode: 6,
      employeeId: 40,
      emergencyContact: 20,
      remarks: 500,
    };

    const updates: Record<string, string | Date | null> = {};

    for (const [key, maxLength] of Object.entries(limits)) {
      if (!(key in data)) continue;

      if (typeof data[key] !== "string") {
        return jsonResponse(
          { success: false, message: `${key} must be a string.` },
          400
        );
      }

      const value = (data[key] as string).trim();

      if (value.length > maxLength) {
        return jsonResponse(
          {
            success: false,
            message: `${key} cannot exceed ${maxLength} characters.`,
          },
          400
        );
      }

      updates[key] = value;
    }

    if ("name" in updates) {
      if (String(updates.name).length < 2) {
        return jsonResponse(
          { success: false, message: "Name must contain at least 2 characters." },
          400
        );
      }

      salesman.name = String(updates.name);
    }

    if ("mobile" in updates && updates.mobile) {
      if (!/^\+?[0-9\s-]{7,15}$/.test(String(updates.mobile))) {
        return jsonResponse(
          { success: false, message: "Enter a valid mobile number." },
          400
        );
      }
    }

    if ("emergencyContact" in updates && updates.emergencyContact) {
      if (
        !/^\+?[0-9\s-]{7,15}$/.test(
          String(updates.emergencyContact)
        )
      ) {
        return jsonResponse(
          { success: false, message: "Enter a valid emergency contact number." },
          400
        );
      }
    }

    if ("pinCode" in updates && updates.pinCode) {
      if (!/^[1-9][0-9]{5}$/.test(String(updates.pinCode))) {
        return jsonResponse(
          { success: false, message: "Enter a valid 6-digit PIN code." },
          400
        );
      }
    }

    if ("joiningDate" in data) {
      if (typeof data.joiningDate !== "string") {
        return jsonResponse(
          { success: false, message: "Joining date must be a string." },
          400
        );
      }

      const value = data.joiningDate.trim();

      if (value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return jsonResponse(
            { success: false, message: "Invalid joining date format." },
            400
          );
        }

        const date = new Date(`${value}T00:00:00.000Z`);

        if (
          Number.isNaN(date.getTime()) ||
          date.toISOString().slice(0, 10) !== value
        ) {
          return jsonResponse(
            { success: false, message: "Invalid joining date." },
            400
          );
        }

        updates.joiningDate = date;
      } else {
        updates.joiningDate = null;
      }
    }

    for (const [key, value] of Object.entries(updates)) {
      if (key !== "name") {
        salesman.set(`profile.${key}`, value);
      }
    }

    await salesman.save();

    return jsonResponse({
      success: true,
      message: "Profile updated successfully.",
      user: {
        id: salesman._id.toString(),
        name: salesman.name,
        email: salesman.email,
        profile: safeProfile(salesman.get("profile")),
      },
    });
  } catch (error) {
    console.error(
      "SALESMAN PROFILE PATCH ERROR:",
      error instanceof Error ? error.message : error
    );

    return jsonResponse(
      { success: false, message: "Unable to update salesman profile." },
      500
    );
  }
}
