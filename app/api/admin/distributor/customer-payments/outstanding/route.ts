import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingCustomer from "@/models/BillingCustomer";
import BillingInvoice from "@/models/BillingInvoice";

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

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.customer-payments.view"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;

    const businessProfileId = String(
      params.get("businessProfileId") || ""
    ).trim();

    const customerId = String(
      params.get("customerId") || ""
    ).trim();

    if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return respond(
        false,
        "Valid business profile is required.",
        null,
        400
      );
    }

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return respond(
        false,
        "Valid customer is required.",
        null,
        400
      );
    }

    const ownerObjectId = new mongoose.Types.ObjectId(admin.id);
    const profileObjectId = new mongoose.Types.ObjectId(
      businessProfileId
    );
    const customerObjectId = new mongoose.Types.ObjectId(customerId);

    const [profile, customer] = await Promise.all([
      BusinessProfile.findOne({
        _id: profileObjectId,
        ownerId: ownerObjectId,
        isActive: true,
      }).select("_id"),

      BillingCustomer.findOne({
        _id: customerObjectId,
        ownerId: ownerObjectId,
        businessProfileId: profileObjectId,
        isActive: true,
      }).select("_id customerName businessName phone"),
    ]);

    if (!profile) {
      return respond(
        false,
        "Active business profile not found.",
        null,
        404
      );
    }

    if (!customer) {
      return respond(
        false,
        "Active customer not found.",
        null,
        404
      );
    }

    const invoices = await BillingInvoice.find({
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
      customerId: customerObjectId,
      status: "ISSUED",
      balanceDue: { $gt: 0 },
    })
      .select(
        "_id invoiceNumber invoiceDate dueDate grandTotal amountPaid balanceDue paymentStatus createdAt"
      )
      .sort({
        invoiceDate: 1,
        createdAt: 1,
        _id: 1,
      })
      .lean();

    const totalOutstanding = invoices.reduce(
      (sum: number, invoice: any) =>
        sum + Number(invoice.balanceDue || 0),
      0
    );

    return respond(
      true,
      "Outstanding invoices fetched successfully.",
      {
        customer,
        invoices,
        summary: {
          invoiceCount: invoices.length,
          totalOutstanding: Math.round(totalOutstanding * 100) / 100,
        },
      }
    );
  } catch (error) {
    console.error(
      "DISTRIBUTOR CUSTOMER PAYMENT OUTSTANDING ERROR:",
      error
    );

    return respond(
      false,
      "Unable to fetch outstanding invoices.",
      null,
      500
    );
  }
}