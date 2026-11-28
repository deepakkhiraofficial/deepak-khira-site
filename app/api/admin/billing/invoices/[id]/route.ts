
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingInvoice from "@/models/BillingInvoice";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET SINGLE INVOICE
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await getAuthUser("admin-token");

    if (!admin?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid invoice ID." },
        { status: 400 }
      );
    }

    await connectDB();

    const invoice = await BillingInvoice.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!invoice) {
      return NextResponse.json(
        { success: false, message: "Invoice not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Invoice fetched successfully.",
      data: invoice,
    });
  } catch (error) {
    console.error("GET SINGLE INVOICE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Something went wrong while fetching invoice.",
      },
      { status: 500 }
    );
  }
}

// ISSUE / CANCEL INVOICE
export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await getAuthUser("admin-token");

    if (!admin?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid invoice ID." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const action = String(body.action || "").toUpperCase();

    if (!["ISSUE", "CANCEL"].includes(action)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid action. Use ISSUE or CANCEL.",
        },
        { status: 400 }
      );
    }

    const cancellationReason = String(
      body.cancellationReason || ""
    ).trim();

    if (action === "CANCEL" && cancellationReason.length < 5) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide a cancellation reason (minimum 5 characters).",
        },
        { status: 400 }
      );
    }

    await connectDB();

    const currentInvoice = await BillingInvoice.findOne({
      _id: id,
      ownerId: admin.id,
    }).select("_id status");

    if (!currentInvoice) {
      return NextResponse.json(
        { success: false, message: "Invoice not found." },
        { status: 404 }
      );
    }

    let updatedInvoice = null;

    if (action === "ISSUE") {
      if (currentInvoice.status !== "DRAFT") {
        return NextResponse.json(
          {
            success: false,
            message: "Only draft invoices can be issued.",
          },
          { status: 409 }
        );
      }

      // Atomic status change: only one request can issue this draft.
      updatedInvoice = await BillingInvoice.findOneAndUpdate(
        {
          _id: id,
          ownerId: admin.id,
          status: "DRAFT",
        },
        {
          $set: { status: "ISSUED" },
        },
        {
          new: true,
          runValidators: true,
        }
      );
    }

    if (action === "CANCEL") {
      if (currentInvoice.status !== "ISSUED") {
        return NextResponse.json(
          {
            success: false,
            message: "Only issued invoices can be cancelled.",
          },
          { status: 409 }
        );
      }

      // Atomic status change and save cancellation reason.
      updatedInvoice = await BillingInvoice.findOneAndUpdate(
        {
          _id: id,
          ownerId: admin.id,
          status: "ISSUED",
        },
        {
          $set: {
            status: "CANCELLED",
            cancellationReason,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      );
    }

    if (!updatedInvoice) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice status changed. Please refresh and try again.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        action === "ISSUE"
          ? "Invoice issued successfully."
          : "Invoice cancelled successfully.",
      data: updatedInvoice,
    });
  } catch (error) {
    console.error("UPDATE INVOICE STATUS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Something went wrong while updating invoice status.",
      },
      { status: 500 }
    );
  }
}
