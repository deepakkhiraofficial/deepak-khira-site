
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";
import BillingSalesOrder from "@/models/BillingSalesOrder";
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

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.sales.view"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid sales order ID.", null, 400);
    }

    await connectDB();

    const order = await BillingSalesOrder.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!order) {
      return respond(false, "Sales order not found.", null, 404);
    }

    const businessProfile = await BusinessProfile.findOne({
      _id: order.businessProfileId,
      ownerId: admin.id,
    }).lean();

    return respond(
      true,
      "Sales order fetched successfully.",
      {
        ...order,
        businessProfile: businessProfile || null,
      }
    );
  } catch (error) {
    console.error("[SALES ORDER DETAIL GET]", error);

    return respond(
      false,
      "Unable to fetch sales order.",
      null,
      500
    );
  }
}
