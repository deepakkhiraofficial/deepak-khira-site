
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import BillingCustomer from "@/models/BillingCustomer";
import { requireSalesman } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonResponse(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

export async function GET(req: Request) {
  try {
    const authenticatedSalesman = await requireSalesman();

    if (!authenticatedSalesman) {
      return jsonResponse({
        success: false,
        message: "Unauthorized. Salesman login required.",
      }, 401);
    }

    await connectDB();

    const salesman = await User.findOne({
      _id: authenticatedSalesman.id,
      role: "salesman",
      isActive: true,
    }).select("_id ownerId businessProfileId");

    if (!salesman) {
      return jsonResponse({
        success: false,
        message: "Salesman account is inactive or unavailable.",
      }, 403);
    }

    if (
      !salesman.ownerId ||
      !salesman.businessProfileId ||
      !mongoose.isValidObjectId(salesman.ownerId) ||
      !mongoose.isValidObjectId(salesman.businessProfileId)
    ) {
      return jsonResponse({
        success: false,
        message: "Invalid Business Profile assignment.",
      }, 403);
    }

    const admin = await User.findOne({
      _id: salesman.ownerId,
      role: "admin",
      isActive: { $ne: false },
    }).select("_id");

    if (!admin) {
      return jsonResponse({
        success: false,
        message: "Assigned Admin is inactive or unavailable.",
      }, 403);
    }

    const businessProfile = await BusinessProfile.findOne({
      _id: salesman.businessProfileId,
      ownerId: admin._id,
      isActive: true,
    }).select("_id");

    if (!businessProfile) {
      return jsonResponse({
        success: false,
        message: "Assigned Business Profile is invalid or inactive.",
      }, 403);
    }

    const url = new URL(req.url);
    const search = (url.searchParams.get("q") || "").trim();

    const filter: Record<string, unknown> = {
      ownerId: admin._id,
      businessProfileId: businessProfile._id,
      isActive: true,
    };

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");

      filter.$or = [
        { customerName: regex },
        { businessName: regex },
        { phone: regex },
        { email: regex },
      ];
    }

    const customers = await BillingCustomer.find(filter)
      .select(
        "_id customerName businessName phone alternatePhone billingAddress"
      )
      .sort({ customerName: 1 })
      .limit(100)
      .lean();

    return jsonResponse({
      success: true,
      message: "Customers fetched successfully.",
      customers: customers.map((customer) => ({
        id: customer._id.toString(),
        customerName: customer.customerName,
        businessName: customer.businessName || "",
        phone: customer.phone,
        alternatePhone: customer.alternatePhone || "",
        address: [
          customer.billingAddress?.addressLine1,
          customer.billingAddress?.addressLine2,
          customer.billingAddress?.city,
          customer.billingAddress?.district,
          customer.billingAddress?.state,
          customer.billingAddress?.pincode,
        ].filter(Boolean).join(", "),
      })),
    }, 200);
  } catch (error) {
    console.error(
      "SALESMAN CUSTOMERS API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse({
      success: false,
      message: "Unable to fetch customers.",
    }, 500);
  }
}
