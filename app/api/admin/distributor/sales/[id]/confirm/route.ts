import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";
import BillingSalesOrder from "@/models/BillingSalesOrder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

export async function POST(
  _request: NextRequest,
  { params }: RouteContext
) {
  try {
    // 1. Authenticate admin and check sales-management permission.
    const admin = await requireAdminPermission(
      "admin.distributor.sales.manage"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    // 2. Validate order ID
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid sales order ID.", null, 400);
    }

    // 3. Connect database
    await connectDB();

    // 4. Atomic confirmation:
    // Only DRAFT orders can transition to CONFIRMED.
    const confirmedOrder = await BillingSalesOrder.findOneAndUpdate(
      {
        _id: id,
        ownerId: admin.id,
        status: "DRAFT",
        invoiceId: null,
      },
      {
        $set: {
          status: "CONFIRMED",
          confirmedAt: new Date(),
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!confirmedOrder) {
      // Check whether order exists for this admin.
      const existingOrder = await BillingSalesOrder.findOne({
        _id: id,
        ownerId: admin.id,
      }).select("status invoiceId");

      if (!existingOrder) {
        return respond(
          false,
          "Sales order not found.",
          null,
          404
        );
      }

      if (existingOrder.status === "CONFIRMED") {
        return respond(
          false,
          "This sales order is already confirmed.",
          { status: existingOrder.status },
          409
        );
      }

      if (existingOrder.status === "INVOICED") {
        return respond(
          false,
          "This sales order has already been invoiced.",
          { status: existingOrder.status },
          409
        );
      }

      if (existingOrder.status === "CANCELLED") {
        return respond(
          false,
          "A cancelled sales order cannot be confirmed.",
          { status: existingOrder.status },
          409
        );
      }

      return respond(
        false,
        "Sales order could not be confirmed. Please refresh and try again.",
        { status: existingOrder.status },
        409
      );
    }

    // IMPORTANT:
    // Confirmation does not deduct stock.
    // Stock is deducted only by the existing invoice ISSUE workflow.

    return respond(
      true,
      "Sales order confirmed successfully.",
      confirmedOrder,
      200
    );
  } catch (error) {
    console.error("[SALES ORDER CONFIRM]", error);

    if (
      error instanceof mongoose.Error.ValidationError
    ) {
      return respond(false, error.message, null, 400);
    }

    return respond(
      false,
      "Unable to confirm sales order. Please try again.",
      null,
      500
    );
  }
}
