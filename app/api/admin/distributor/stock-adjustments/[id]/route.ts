import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingStockLedger from "@/models/BillingStockLedger";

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

export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.stock-ledger.view"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const { id } = await params;
    const businessProfileId =
      request.nextUrl.searchParams.get("businessProfileId");

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid adjustment reference ID.", null, 400);
    }

    if (
      !businessProfileId ||
      !mongoose.Types.ObjectId.isValid(businessProfileId)
    ) {
      return respond(false, "Valid business profile ID is required.", null, 400);
    }

    const profile = await BusinessProfile.findOne({
      _id: businessProfileId,
      ownerId: admin.id,
      isActive: true,
    })
      .select("_id legalName tradeName registrationType")
      .lean();

    if (!profile) {
      return respond(false, "Business profile not found.", null, 404);
    }

    const movement = await BillingStockLedger.findOne({
      ownerId: admin.id,
      businessProfileId: profile._id,
      referenceId: id,
      referenceModel: "MANUAL",
      movementType: {
        $in: ["ADJUSTMENT_IN", "ADJUSTMENT_OUT"],
      },
    })
      .populate({
        path: "productId",
        select: "name sku brand unit",
      })
      .lean();

    if (!movement) {
      return respond(false, "Stock adjustment not found.", null, 404);
    }

    const quantityIn = Number(movement.quantityIn || 0);
    const quantityOut = Number(movement.quantityOut || 0);
    const balanceAfter = Number(movement.balanceAfter || 0);

    const isStockIn = movement.movementType === "ADJUSTMENT_IN";

    const previousStock = isStockIn
      ? balanceAfter - quantityIn
      : balanceAfter + quantityOut;

    const product = movement.productId as unknown as {
      _id: mongoose.Types.ObjectId;
      name: string;
      sku?: string;
      brand?: string;
      unit?: string;
    } | null;

    return respond(
      true,
      "Stock adjustment details fetched successfully.",
      {
        businessProfile: {
          id: profile._id.toString(),
          legalName: profile.legalName,
          tradeName: profile.tradeName,
          registrationType: profile.registrationType,
        },
        adjustment: {
          referenceId: movement.referenceId?.toString(),
          referenceNumber: movement.referenceNumber || "",
          adjustmentType: movement.movementType,
          adjustmentLabel: isStockIn ? "Stock In" : "Stock Out",
          quantity: isStockIn ? quantityIn : quantityOut,
          previousStock,
          currentStock: balanceAfter,
          unit: movement.unit || product?.unit || "PCS",
          reason: movement.notes || "",
          movementDate: movement.movementDate,
          createdAt: movement.createdAt,
        },
        product: product
          ? {
              id: product._id.toString(),
              name: product.name,
              sku: product.sku || "",
              brand: product.brand || "",
              unit: product.unit || "PCS",
            }
          : null,
      }
    );
  } catch (error) {
    console.error("[STOCK ADJUSTMENT DETAIL ERROR]", error);

    return respond(
      false,
      "Unable to fetch stock adjustment details.",
      null,
      500
    );
  }
}
