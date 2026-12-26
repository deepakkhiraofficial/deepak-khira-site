
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission, requireSalesman } from "@/lib/auth";

import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import BillingCustomer from "@/models/BillingCustomer";
import SalesmanVisit from "@/models/SalesmanVisit";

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
    {
      status,
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === "string" && mongoose.Types.ObjectId.isValid(value);
}

function getLocation(value: unknown) {
  if (!isPlainObject(value)) return null;

  const latitude = Number(value.latitude);
  const longitude = Number(value.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
    address: String(value.address || "").trim().slice(0, 500),
  };
}

// ============================================================
// GET — ADMIN VISIT LIST
// ============================================================

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.salesmen.view"
    );

    if (!admin?.id || admin.role !== "admin" || !validId(admin.id)) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;
    const filter: Record<string, unknown> = {
      ownerId: new mongoose.Types.ObjectId(admin.id),
    };

    const businessProfileId = params.get("businessProfileId");
    const salesmanId = params.get("salesmanId");
    const status = params.get("status");
    const from = params.get("from");
    const to = params.get("to");

    if (businessProfileId) {
      if (!validId(businessProfileId)) {
        return respond(false, "Invalid Business Profile ID.", null, 400);
      }
      filter.businessProfileId = new mongoose.Types.ObjectId(businessProfileId);
    }

    if (salesmanId) {
      if (!validId(salesmanId)) {
        return respond(false, "Invalid salesman ID.", null, 400);
      }
      filter.salesmanId = new mongoose.Types.ObjectId(salesmanId);
    }

    if (status) {
      if (!["IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(status)) {
        return respond(false, "Invalid visit status.", null, 400);
      }
      filter.status = status;
    }

    if (from || to) {
      const dateFilter: Record<string, Date> = {};

      if (from) {
        const start = new Date(from);
        if (Number.isNaN(start.getTime())) {
          return respond(false, "Invalid start date.", null, 400);
        }
        start.setHours(0, 0, 0, 0);
        dateFilter.$gte = start;
      }

      if (to) {
        const end = new Date(to);
        if (Number.isNaN(end.getTime())) {
          return respond(false, "Invalid end date.", null, 400);
        }
        end.setHours(23, 59, 59, 999);
        dateFilter.$lte = end;
      }

      filter.visitDate = dateFilter;
    }

    const visits = await SalesmanVisit.find(filter)
      .populate("salesmanId", "name email profile.mobile profile.employeeId")
      .populate(
        "customerId",
        "customerName businessName phone billingAddress"
      )
      .sort({ visitDate: -1, createdAt: -1 })
      .limit(200)
      .lean();

    const [total, inProgress, completed] = await Promise.all([
      SalesmanVisit.countDocuments(filter),
      SalesmanVisit.countDocuments({ ...filter, status: "IN_PROGRESS" }),
      SalesmanVisit.countDocuments({ ...filter, status: "COMPLETED" }),
    ]);

    return respond(true, "Salesman visits fetched successfully.", {
      visits,
      summary: { total, inProgress, completed },
    });
  } catch (error) {
    console.error("[SALESMAN VISITS GET]", error);
    return respond(false, "Unable to fetch salesman visits.", null, 500);
  }
}

// ============================================================
// POST — SALESMAN CHECK-IN
// ============================================================

export async function POST(request: NextRequest) {
  try {
    const authenticated = await requireSalesman();

    if (!authenticated?.id || !validId(authenticated.id)) {
      return respond(false, "Salesman login required.", null, 401);
    }

    await connectDB();

    const body: unknown = await request.json();

    if (!isPlainObject(body) || !validId(body.customerId)) {
      return respond(false, "A valid customer ID is required.", null, 400);
    }

    const salesman = await User.findOne({
      _id: authenticated.id,
      role: "salesman",
      isActive: true,
      isArchived: { $ne: true },
    }).select("_id ownerId businessProfileId");

    if (!salesman?.ownerId || !salesman.businessProfileId) {
      return respond(false, "Salesman business assignment is invalid.", null, 403);
    }

    const [admin, profile, customer] = await Promise.all([
      User.findOne({
        _id: salesman.ownerId,
        role: "admin",
        isActive: { $ne: false },
      }).select("_id"),

      BusinessProfile.findOne({
        _id: salesman.businessProfileId,
        ownerId: salesman.ownerId,
        isActive: true,
      }).select("_id"),

      BillingCustomer.findOne({
        _id: body.customerId,
        ownerId: salesman.ownerId,
        businessProfileId: salesman.businessProfileId,
        isActive: true,
      }).select("_id"),
    ]);

    if (!admin || !profile) {
      return respond(false, "Assigned business is unavailable.", null, 403);
    }

    if (!customer) {
      return respond(
        false,
        "Customer does not belong to the assigned Business Profile.",
        null,
        404
      );
    }

    const existingVisit = await SalesmanVisit.findOne({
      salesmanId: salesman._id,
      ownerId: salesman.ownerId,
      businessProfileId: salesman.businessProfileId,
      status: "IN_PROGRESS",
    }).select("_id");

    if (existingVisit) {
      return respond(
        false,
        "Please check out from your current visit before starting another.",
        { visitId: existingVisit._id },
        409
      );
    }

    const purpose = String(body.purpose || "").trim();
    const notes = String(body.notes || "").trim();

    if (purpose.length > 200 || notes.length > 2000) {
      return respond(false, "Purpose or notes exceed the allowed length.", null, 400);
    }

    const location = getLocation(body.location);

    const visit = await SalesmanVisit.create({
      ownerId: salesman.ownerId,
      businessProfileId: salesman.businessProfileId,
      salesmanId: salesman._id,
      customerId: customer._id,
      visitDate: new Date(),
      checkInAt: new Date(),
      purpose,
      notes,
      location: location || undefined,
      status: "IN_PROGRESS",
    });

    return respond(true, "Visit check-in successful.", { visit }, 201);
  } catch (error) {
    console.error("[SALESMAN VISITS POST]", error);
    return respond(false, "Unable to start visit.", null, 500);
  }
}

// ============================================================
// PATCH — SALESMAN CHECK-OUT
// ============================================================

export async function PATCH(request: NextRequest) {
  try {
    const authenticated = await requireSalesman();

    if (!authenticated?.id || !validId(authenticated.id)) {
      return respond(false, "Salesman login required.", null, 401);
    }

    await connectDB();

    const body: unknown = await request.json();

    if (!isPlainObject(body) || !validId(body.visitId)) {
      return respond(false, "A valid visit ID is required.", null, 400);
    }

    const salesman = await User.findOne({
      _id: authenticated.id,
      role: "salesman",
      isActive: true,
      isArchived: { $ne: true },
    }).select("_id ownerId businessProfileId");

    if (!salesman?.ownerId || !salesman.businessProfileId) {
      return respond(false, "Invalid salesman assignment.", null, 403);
    }

    const outcome = String(body.outcome || "OTHER").trim().toUpperCase();

    const allowedOutcomes = [
      "ORDER_RECEIVED",
      "PAYMENT_COLLECTED",
      "FOLLOW_UP",
      "NO_ORDER",
      "CUSTOMER_UNAVAILABLE",
      "OTHER",
    ];

    if (!allowedOutcomes.includes(outcome)) {
      return respond(false, "Invalid visit outcome.", null, 400);
    }

    const notes = String(body.notes || "").trim();

    if (notes.length > 2000) {
      return respond(false, "Notes cannot exceed 2000 characters.", null, 400);
    }

    const update: Record<string, unknown> = {
      checkOutAt: new Date(),
      status: "COMPLETED",
      outcome,
      notes,
    };

    const location = getLocation(body.location);
    if (location) update.location = location;

    const visit = await SalesmanVisit.findOneAndUpdate(
      {
        _id: body.visitId,
        salesmanId: salesman._id,
        ownerId: salesman.ownerId,
        businessProfileId: salesman.businessProfileId,
        status: "IN_PROGRESS",
      },
      { $set: update },
      { new: true, runValidators: true }
    );

    if (!visit) {
      return respond(
        false,
        "Active visit not found or already checked out.",
        null,
        404
      );
    }

    return respond(true, "Visit check-out successful.", { visit });
  } catch (error) {
    console.error("[SALESMAN VISITS PATCH]", error);
    return respond(false, "Unable to complete visit.", null, 500);
  }
}
