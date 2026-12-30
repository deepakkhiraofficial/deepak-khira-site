import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";
import BusinessProfile from "@/models/BusinessProfile";
import BillingCustomer from "@/models/BillingCustomer";
import User from "@/models/User";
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
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    }
  );
}

function validId(value: string): boolean {
  return mongoose.Types.ObjectId.isValid(value);
}

function parseLocalDate(value: string, endOfDay = false): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

const EMPTY_SUMMARY = {
  totalVisits: 0,
  completed: 0,
  inProgress: 0,
  cancelled: 0,
  gpsCaptured: 0,
  orderReceived: 0,
  paymentCollected: 0,
  followUp: 0,
};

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
    const businessProfileId = (params.get("businessProfileId") || "").trim();
    const salesmanId = (params.get("salesmanId") || "").trim();
    const status = (params.get("status") || "").trim().toUpperCase();
    const from = (params.get("from") || "").trim();
    const to = (params.get("to") || "").trim();
    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(100, Math.max(10, Number(params.get("limit")) || 50));

    if (!businessProfileId || !validId(businessProfileId)) {
      return respond(false, "A valid Business Profile is required.", null, 400);
    }

    const profile = await BusinessProfile.findOne({
      _id: businessProfileId,
      ownerId: admin.id,
      isActive: true,
    })
      .select("_id legalName tradeName")
      .lean();

    if (!profile) {
      return respond(false, "Active Business Profile not found.", null, 404);
    }

    const filter: {
      ownerId: mongoose.Types.ObjectId;
      businessProfileId: mongoose.Types.ObjectId;
      salesmanId?: mongoose.Types.ObjectId;
      status?: string;
      visitDate?: { $gte?: Date; $lte?: Date };
    } = {
      ownerId: new mongoose.Types.ObjectId(admin.id),
      businessProfileId: new mongoose.Types.ObjectId(businessProfileId),
    };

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
      const dateFilter: { $gte?: Date; $lte?: Date } = {};
      if (from) {
        const start = parseLocalDate(from);
        if (!start) return respond(false, "Invalid start date.", null, 400);
        dateFilter.$gte = start;
      }
      if (to) {
        const end = parseLocalDate(to, true);
        if (!end) return respond(false, "Invalid end date.", null, 400);
        dateFilter.$lte = end;
      }
      if (dateFilter.$gte && dateFilter.$lte && dateFilter.$gte > dateFilter.$lte) {
        return respond(false, "Start date cannot be after end date.", null, 400);
      }
      filter.visitDate = dateFilter;
    }

    const match = { ...filter };
    const [summaryRows, salesmanRows, total, visits] = await Promise.all([
      SalesmanVisit.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            totalVisits: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
            inProgress: { $sum: { $cond: [{ $eq: ["$status", "IN_PROGRESS"] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
            gpsCaptured: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: [{ $ifNull: ["$location.latitude", null] }, null] },
                      { $ne: [{ $ifNull: ["$location.longitude", null] }, null] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            orderReceived: { $sum: { $cond: [{ $eq: ["$outcome", "ORDER_RECEIVED"] }, 1, 0] } },
            paymentCollected: { $sum: { $cond: [{ $eq: ["$outcome", "PAYMENT_COLLECTED"] }, 1, 0] } },
            followUp: { $sum: { $cond: [{ $eq: ["$outcome", "FOLLOW_UP"] }, 1, 0] } },
          },
        },
        { $project: { _id: 0 } },
      ]),
      SalesmanVisit.aggregate([
        { $match: match },
        {
          $group: {
            _id: "$salesmanId",
            totalVisits: { $sum: 1 },
            completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
            inProgress: { $sum: { $cond: [{ $eq: ["$status", "IN_PROGRESS"] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
            gpsCaptured: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: [{ $ifNull: ["$location.latitude", null] }, null] },
                      { $ne: [{ $ifNull: ["$location.longitude", null] }, null] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            orderReceived: { $sum: { $cond: [{ $eq: ["$outcome", "ORDER_RECEIVED"] }, 1, 0] } },
            paymentCollected: { $sum: { $cond: [{ $eq: ["$outcome", "PAYMENT_COLLECTED"] }, 1, 0] } },
            followUp: { $sum: { $cond: [{ $eq: ["$outcome", "FOLLOW_UP"] }, 1, 0] } },
          },
        },
        { $sort: { totalVisits: -1, completed: -1 } },
        {
          $project: {
            _id: 0,
            salesmanId: { $toString: "$_id" },
            totalVisits: 1,
            completed: 1,
            inProgress: 1,
            cancelled: 1,
            gpsCaptured: 1,
            orderReceived: 1,
            paymentCollected: 1,
            followUp: 1,
          },
        },
      ]),
      SalesmanVisit.countDocuments(filter),
      SalesmanVisit.find(filter)
        .populate({
          path: "salesmanId",
          model: User,
          select: "name email profile.mobile profile.employeeId",
        })
        .populate({
          path: "customerId",
          model: BillingCustomer,
          select: "customerName businessName phone billingAddress",
        })
        .sort({ visitDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const summary = summaryRows[0] || EMPTY_SUMMARY;

    return respond(
      true,
      "Salesman activity report fetched successfully.",
      {
        businessProfile: {
          id: String(profile._id),
          legalName: profile.legalName || "",
          tradeName: profile.tradeName || "",
        },
        summary,
        salesmanSummaries: salesmanRows,
        visits,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
        },
      }
    );
  } catch (error: unknown) {
    console.error(
      "[ADMIN SALESMAN REPORTS GET]",
      error instanceof Error ? error.message : "Unknown error"
    );
    return respond(false, "Unable to fetch salesman reports.", null, 500);
  }
}
