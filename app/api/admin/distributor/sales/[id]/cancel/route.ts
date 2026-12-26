import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BillingSalesOrder from "@/models/BillingSalesOrder";
import { coordinateProductIdentity } from "@/lib/billing/productIdentity";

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
  request: NextRequest,
  { params }: RouteContext
) {
  let session: mongoose.ClientSession | null = null;

  try {
    // 1. Authentication and permission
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

    // 3. Validate cancellation reason
    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid request body.", null, 400);
    }

    const cancellationReason = String(
      body.cancellationReason || ""
    ).trim();

    if (!cancellationReason) {
      return respond(
        false,
        "Please provide a cancellation reason.",
        null,
        400
      );
    }

    if (cancellationReason.length > 500) {
      return respond(
        false,
        "Cancellation reason cannot exceed 500 characters.",
        null,
        400
      );
    }

    await connectDB();

    // 4. Start transaction
    session = await mongoose.startSession();

    let cancelledOrder: any = null;

    await session.withTransaction(async () => {
      // 5. Find order inside transaction
      const order = await BillingSalesOrder.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!order) {
        throw new Error("SALES_ORDER_NOT_FOUND");
      }

      // 6. Only DRAFT and CONFIRMED can be cancelled
      if (order.status === "INVOICED" || order.invoiceId) {
        throw new Error("SALES_ORDER_ALREADY_INVOICED");
      }

      if (order.status === "CANCELLED") {
        throw new Error("SALES_ORDER_ALREADY_CANCELLED");
      }

      if (!["DRAFT", "CONFIRMED"].includes(order.status)) {
        throw new Error("SALES_ORDER_INVALID_STATUS");
      }

      if (!order.businessProfileId) {
        throw new Error("BUSINESS_PROFILE_NOT_FOUND");
      }

   
      // 7. Group products using their original ownership snapshots.
      // Legacy orders without source identity use the order owner's identity.
      const productGroups = new Map<
        string,
        {
          ownerId: string;
          businessProfileId: string;
          productIds: string[];
        }
      >();

      for (const item of order.items as any[]) {
        const productId = String(item.productId || "");

        if (!mongoose.Types.ObjectId.isValid(productId)) {
          throw new Error("INVALID_PRODUCT_REFERENCE");
        }

        const productOwnerId = String(
          item.productOwnerId || admin.id
        );

        const productBusinessProfileId = String(
          item.productBusinessProfileId || order.businessProfileId
        );

        if (
          !mongoose.Types.ObjectId.isValid(productOwnerId) ||
          !mongoose.Types.ObjectId.isValid(productBusinessProfileId)
        ) {
          throw new Error("INVALID_PRODUCT_IDENTITY");
        }

        const groupKey =
          `${productOwnerId}:${productBusinessProfileId}`;

        const existingGroup = productGroups.get(groupKey);

        if (existingGroup) {
          if (!existingGroup.productIds.includes(productId)) {
            existingGroup.productIds.push(productId);
          }
        } else {
          productGroups.set(groupKey, {
            ownerId: productOwnerId,
            businessProfileId: productBusinessProfileId,
            productIds: [productId],
          });
        }
      }

      // 8. Coordinate each original owner's products independently.
      if (!session || !session.inTransaction()) {
        throw new Error("TRANSACTION_NOT_ACTIVE");
      }

      for (const group of productGroups.values()) {
        await coordinateProductIdentity({
          productIds: group.productIds,
          ownerId: group.ownerId,
          businessProfileId: group.businessProfileId,
          session,
        });
      }


      // 9. Conditional order cancellation
      const updatedOrder = await BillingSalesOrder.findOneAndUpdate(
        {
          _id: order._id,
          ownerId: admin.id,
          status: { $in: ["DRAFT", "CONFIRMED"] },
          invoiceId: null,
        },
        {
          $set: {
            status: "CANCELLED",
            cancelledAt: new Date(),
            cancellationReason,
          },
        },
        {
          new: true,
          runValidators: true,
          session,
        }
      );

      if (!updatedOrder) {
        throw new Error("SALES_ORDER_CANCELLATION_CONFLICT");
      }

      cancelledOrder = updatedOrder;
    });

    if (!cancelledOrder) {
      throw new Error("SALES_ORDER_CANCELLATION_FAILED");
    }

    return respond(
      true,
      "Sales order cancelled successfully.",
      cancelledOrder,
      200
    );
  } catch (error: any) {
    const errorMessage = error?.message || "";

    if (errorMessage === "SALES_ORDER_NOT_FOUND") {
      return respond(false, "Sales order not found.", null, 404);
    }

    if (errorMessage === "SALES_ORDER_ALREADY_INVOICED") {
      return respond(
        false,
        "This sales order is already invoiced and cannot be cancelled.",
        null,
        409
      );
    }

    if (errorMessage === "SALES_ORDER_ALREADY_CANCELLED") {
      return respond(
        false,
        "This sales order is already cancelled.",
        null,
        409
      );
    }

    if (errorMessage === "SALES_ORDER_INVALID_STATUS") {
      return respond(
        false,
        "This sales order cannot be cancelled in its current status.",
        null,
        409
      );
    }

    if (errorMessage === "BUSINESS_PROFILE_NOT_FOUND") {
      return respond(
        false,
        "Sales order business profile not found.",
        null,
        404
      );
    }

    if (errorMessage === "INVALID_PRODUCT_REFERENCE") {
      return respond(
        false,
        "Sales order contains an invalid product reference.",
        null,
        400
      );
      if (errorMessage === "INVALID_PRODUCT_IDENTITY") {
        return respond(
          false,
          "Sales order contains invalid product ownership details.",
          null,
          400
        );
      }
    }

    if (errorMessage === "SALES_ORDER_CANCELLATION_CONFLICT") {
      return respond(
        false,
        "Sales order status changed. Refresh and try again.",
        null,
        409
      );
    }

    if (errorMessage === "SALES_ORDER_CANCELLATION_FAILED") {
      return respond(
        false,
        "Unable to cancel sales order.",
        null,
        500
      );
    }

    if (error instanceof mongoose.Error.ValidationError) {
      return respond(false, error.message, null, 400);
    }

    console.error("[SALES ORDER CANCELLATION]", error);

    return respond(
      false,
      "Unable to cancel sales order. Please try again.",
      null,
      500
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}