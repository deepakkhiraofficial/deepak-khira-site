
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import SalesmanVisit from "@/models/SalesmanVisit";
import { requireSalesman } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const authenticatedSalesman = await requireSalesman();

    if (!authenticatedSalesman) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 }
      );
    }

    await connectDB();

    const salesman = await User.findOne({
      _id: authenticatedSalesman.id,
      role: "salesman",
      isActive: true,
      isArchived: { $ne: true },
    }).select("_id ownerId businessProfileId");

    if (
      !salesman ||
      !salesman.ownerId ||
      !salesman.businessProfileId ||
      !mongoose.isValidObjectId(salesman.ownerId) ||
      !mongoose.isValidObjectId(salesman.businessProfileId)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid salesman assignment." },
        { status: 403 }
      );
    }

    const admin = await User.findOne({
      _id: salesman.ownerId,
      role: "admin",
      isActive: { $ne: false },
    }).select("_id");

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Assigned admin is unavailable." },
        { status: 403 }
      );
    }

    const businessProfile = await BusinessProfile.findOne({
      _id: salesman.businessProfileId,
      ownerId: admin._id,
      isActive: true,
    }).select("_id");

    if (!businessProfile) {
      return NextResponse.json(
        { success: false, message: "Business profile is unavailable." },
        { status: 403 }
      );
    }

    const visits = await SalesmanVisit.find({
      ownerId: admin._id,
      businessProfileId: businessProfile._id,
      salesmanId: salesman._id,
    })
      .populate(
        "customerId",
        "customerName businessName phone billingAddress"
      )
      .sort({ visitDate: -1 })
      .limit(50)
      .lean();

    return NextResponse.json(
      {
        success: true,
        message: "Salesman visits fetched successfully.",
        visits,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
        },
      }
    );
  } catch (error) {
    console.error("[SALESMAN VISITS GET]", error);

    return NextResponse.json(
      { success: false, message: "Unable to fetch visit history." },
      { status: 500 }
    );
  }
}
