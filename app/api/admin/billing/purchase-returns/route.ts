
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingPurchaseReturn from "@/models/BillingPurchaseReturn";
import BillingPurchase from "@/models/BillingPurchase";

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function GET(req: NextRequest) {
  try {
    await connectDB();

    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(searchParams.get("limit")) || 10)
    );

    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status")?.trim() || "";
    const from = searchParams.get("from")?.trim() || "";
    const to = searchParams.get("to")?.trim() || "";

    const filter: Record<string, any> = {
      ownerId: new mongoose.Types.ObjectId(admin.id),
    };

    if (status) {
      if (!["COMPLETED", "CANCELLED"].includes(status)) {
        return NextResponse.json(
          { success: false, message: "Invalid return status." },
          { status: 400 }
        );
      }

      filter.returnStatus = status;
    }

    if (from || to) {
      filter.returnDate = {};

      if (from) {
        const fromDate = new Date(`${from}T00:00:00.000Z`);

        if (Number.isNaN(fromDate.getTime())) {
          return NextResponse.json(
            { success: false, message: "Invalid from date." },
            { status: 400 }
          );
        }

        filter.returnDate.$gte = fromDate;
      }

      if (to) {
        const toDate = new Date(`${to}T23:59:59.999Z`);

        if (Number.isNaN(toDate.getTime())) {
          return NextResponse.json(
            { success: false, message: "Invalid to date." },
            { status: 400 }
          );
        }

        filter.returnDate.$lte = toDate;
      }
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      const searchConditions: Record<string, any>[] = [
        { returnNumber: regex },
        { supplierCreditNoteNumber: regex },
        { "supplier.supplierName": regex },
        { "supplier.companyName": regex },
        { "supplier.gstin": regex },
      ];

      // Also allow searching by original Purchase Number.
      const matchingPurchases = await BillingPurchase.find({
        ownerId: admin.id,
        purchaseNumber: regex,
      })
        .select("_id")
        .lean();

      if (matchingPurchases.length > 0) {
        searchConditions.push({
          purchaseId: {
            $in: matchingPurchases.map((purchase) => purchase._id),
          },
        });
      }

      filter.$or = searchConditions;
    }

    const [returns, total] = await Promise.all([
      BillingPurchaseReturn.find(filter)
        .populate({
          path: "purchaseId",
          select: "purchaseNumber supplierInvoiceNumber purchaseDate",
        })
        .sort({ returnDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingPurchaseReturn.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      message: "Purchase returns fetched successfully.",
      data: {
        returns,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("GET PURCHASE RETURNS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch purchase returns.",
      },
      { status: 500 }
    );
  }
}
