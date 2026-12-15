
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingSalesOrder from "@/models/BillingSalesOrder";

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
    const admin = await getAuthUser("admin-token");

    if (
      !admin ||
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

    return respond(
      true,
      "Sales order fetched successfully.",
      order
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
