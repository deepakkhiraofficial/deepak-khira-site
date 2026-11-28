
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingPurchase from "@/models/BillingPurchase";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();

    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized access.",
        },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid purchase ID.",
        },
        { status: 400 }
      );
    }

    const purchase = await BillingPurchase.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!purchase) {
      return NextResponse.json(
        {
          success: false,
          message: "Purchase not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Purchase details fetched successfully.",
      data: {
        purchase,
      },
    });
  } catch (error) {
    console.error("GET PURCHASE DETAILS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch purchase details.",
      },
      { status: 500 }
    );
  }
}
