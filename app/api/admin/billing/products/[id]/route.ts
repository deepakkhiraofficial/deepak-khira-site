import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const GST_RATES = [0, 0.1, 0.25, 3, 5, 12, 18, 28];

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json({ success, message, data }, { status });
}

async function authorizeAdmin() {
  const admin = await getAuthUser("admin-token");

  if (
    !admin ||
    admin.role !== "admin" ||
    !mongoose.Types.ObjectId.isValid(admin.id)
  ) {
    return null;
  }

  return admin;
}

function roundQuantity(value: number) {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

// GET: Fetch single billing product
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid product ID.", null, 400);
    }

    const product = await BillingProduct.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!product) {
      return respond(false, "Product not found.", null, 404);
    }

    return respond(true, "Product fetched successfully.", product);
  } catch (error) {
    console.error("[BILLING PRODUCT GET]", error);
    return respond(false, "Unable to fetch product.", null, 500);
  }
}

// PATCH: Update product details without overwriting stock movements.
export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  const session = await mongoose.startSession();

  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid product ID.", null, 400);
    }

    let body: any;

    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", null, 400);
    }

    const allowedFields = [
      "name",
      "brand",
      "sku",
      "description",
      "productType",
      "hsnSacCode",
      "category",
      "unit",
      "gstRate",
      "purchasePrice",
      "sellingPrice",
      "taxType",
      "openingStock",
      "isActive",
    ];

    const updates: Record<string, any> = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        updates[field] = body[field];
      }
    }

    if (!Object.keys(updates).length) {
      return respond(false, "No valid fields provided.", null, 400);
    }

    if (updates.name !== undefined) {
      updates.name = String(updates.name).trim();
      if (!updates.name) {
        return respond(false, "Product name is required.", null, 400);
      }
    }
    if (updates.brand !== undefined) {
      updates.brand = String(updates.brand).trim();
    
      if (updates.brand.length > 100) {
        return respond(
          false,
          "Brand name cannot exceed 100 characters.",
          null,
          400
        );
      }
    }

    if (updates.sku !== undefined) {
      updates.sku = String(updates.sku).trim().toUpperCase();
    }

    if (updates.productType !== undefined) {
      updates.productType = String(updates.productType).toUpperCase();
      if (!["GOODS", "SERVICE"].includes(updates.productType)) {
        return respond(false, "Invalid product type.", null, 400);
      }
    }

    if (updates.hsnSacCode !== undefined) {
      updates.hsnSacCode = String(updates.hsnSacCode).trim();
      if (!/^\d{4,8}$/.test(updates.hsnSacCode)) {
        return respond(false, "Invalid HSN/SAC code.", null, 400);
      }
    }

    if (
      updates.productType === "SERVICE" &&
      updates.hsnSacCode !== undefined &&
      !/^\d{6}$/.test(updates.hsnSacCode)
    ) {
      return respond(
        false,
        "Service requires a 6-digit SAC code.",
        null,
        400
      );
    }

    if (updates.unit !== undefined) {
      updates.unit = String(updates.unit).trim().toUpperCase();
      if (!updates.unit) {
        return respond(false, "Unit is required.", null, 400);
      }
    }

    if (
      updates.gstRate !== undefined &&
      !GST_RATES.includes(Number(updates.gstRate))
    ) {
      return respond(false, "Invalid GST rate.", null, 400);
    }

    if (updates.gstRate !== undefined) {
      updates.gstRate = Number(updates.gstRate);
    }

    if (updates.taxType !== undefined) {
      updates.taxType = String(updates.taxType).toUpperCase();
      if (!["INCLUSIVE", "EXCLUSIVE"].includes(updates.taxType)) {
        return respond(false, "Invalid tax type.", null, 400);
      }
    }

    for (const field of ["purchasePrice", "sellingPrice", "openingStock"]) {
      if (updates[field] !== undefined) {
        const value = Number(updates[field]);
        if (!Number.isFinite(value) || value < 0) {
          return respond(false, `Invalid ${field}.`, null, 400);
        }
        updates[field] = value;
      }
    }

    if (
      updates.isActive !== undefined &&
      typeof updates.isActive !== "boolean"
    ) {
      return respond(false, "Invalid active status.", null, 400);
    }

    let updatedProduct: any = null;

    await session.withTransaction(async () => {
      const existingProduct = await BillingProduct.findOne({
        _id: id,
        ownerId: admin.id,
      }).session(session);

      if (!existingProduct) {
        throw new Error("PRODUCT_NOT_FOUND");
      }

      if (updates.sku) {
        const duplicate = await BillingProduct.findOne({
          _id: { $ne: id },
          ownerId: admin.id,
          businessProfileId: existingProduct.businessProfileId,
          sku: updates.sku,
          isActive: true,
        })
          .session(session)
          .lean();

        if (duplicate) {
          throw new Error("DUPLICATE_SKU");
        }
      }

      const nextProductType =
        updates.productType ?? existingProduct.productType ?? "GOODS";

      // Legacy products may have openingStock populated while currentStock
      // remains at its schema default (0), with no stock ledger yet.
      // Seed that legacy balance once. Never reset products with movement history.
      if (nextProductType === "GOODS") {
        const openingMovementExists = await BillingStockLedger.exists({
          ownerId: admin.id,
          businessProfileId: existingProduct.businessProfileId,
          productId: existingProduct._id,
        }).session(session);

        if (!openingMovementExists) {
          const openingStock = Number(
            updates.openingStock ?? existingProduct.openingStock ?? 0
          );

          const existingCurrentStock = Number(
            existingProduct.currentStock ?? 0
          );

          const initialCurrentStock =
            existingCurrentStock > 0 ? existingCurrentStock : openingStock;

          updates.currentStock = roundQuantity(initialCurrentStock);

          await BillingStockLedger.create(
            [
              {
                ownerId: admin.id,
                businessProfileId: existingProduct.businessProfileId,
                productId: existingProduct._id,
                movementType: "OPENING",
                referenceModel: "MANUAL",
                referenceId: null,
                referenceNumber: "",
                quantityIn: initialCurrentStock,
                quantityOut: 0,
                balanceAfter: initialCurrentStock,
                unit: updates.unit ?? existingProduct.unit ?? "PCS",
                movementDate: new Date(),
                notes: "Opening stock initialized for legacy product",
              },
            ],
            { session }
          );
        }
      } else if (nextProductType === "SERVICE") {
        updates.currentStock = 0;
      }

      updatedProduct = await BillingProduct.findOneAndUpdate(
        {
          _id: id,
          ownerId: admin.id,
        },
        { $set: updates },
        {
          new: true,
          runValidators: true,
          session,
        }
      );
    });

    return respond(
      true,
      "Product updated successfully.",
      updatedProduct
    );
  } catch (error: any) {
    if (error?.message === "PRODUCT_NOT_FOUND") {
      return respond(false, "Product not found.", null, 404);
    }

    if (error?.message === "DUPLICATE_SKU" || error?.code === 11000) {
      return respond(false, "This SKU already exists in this business.", null, 409);
    }

    console.error("[BILLING PRODUCT PATCH]", error);

    return respond(
      false,
      error?.name === "ValidationError"
        ? error.message
        : "Unable to update product.",
      null,
      error?.name === "ValidationError" ? 400 : 500
    );
  } finally {
    await session.endSession();
  }
}

// DELETE: Soft delete billing product
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return respond(false, "Invalid product ID.", null, 400);
    }

    const product = await BillingProduct.findOneAndUpdate(
      {
        _id: id,
        ownerId: admin.id,
      },
      { $set: { isActive: false } },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!product) {
      return respond(
        false,
        "Product not found or you do not have permission to delete it.",
        null,
        404
      );
    }

    return respond(
      true,
      "Product deactivated successfully.",
      { productId: product._id }
    );
  } catch (error: any) {
    console.error("[BILLING PRODUCT DELETE]", error);
    return respond(
      false,
      error?.message || "Unable to delete product.",
      null,
      500
    );
  }
}
