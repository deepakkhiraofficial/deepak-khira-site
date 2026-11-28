
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingPurchaseReturn from "@/models/BillingPurchaseReturn";

// Register referenced Mongoose models before populate()
import "@/models/BillingPurchase";
import "@/models/BillingSupplier";
import "@/models/BillingProduct";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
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
        { success: false, message: "Invalid Purchase Return ID." },
        { status: 400 }
      );
    }

    await connectDB();

    const purchaseReturn = await BillingPurchaseReturn.findOne({
      _id: id,
      ownerId: admin.id,
    })
      .populate({
        path: "purchaseId",
        select: "purchaseNumber supplierInvoiceNumber purchaseDate purchaseStatus grandTotal",
      })
      .populate({
        path: "supplierId",
        select: "supplierName companyName gstin phone email billingAddress city state stateCode pincode",
      })
      .populate({
        path: "items.productId",
        select: "name sku hsnSacCode unit",
      })
      .lean();

    if (!purchaseReturn) {
      return NextResponse.json(
        { success: false, message: "Purchase Return not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Purchase Return details fetched successfully.",
      data: purchaseReturn,
    });
  } catch (error) {
    console.error("PURCHASE RETURN DETAIL API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch Purchase Return details.",
      },
      { status: 500 }
    );
  }
}
