import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { resolveCanonicalBrand } from "@/lib/billing/brand";
import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";
import {
  coordinateProductIdentity,
} from "@/lib/billing/productIdentity";

import BillingPurchase from "@/models/BillingPurchase";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCreditNote from "@/models/BillingCreditNote";
import BillingSalesOrder from "@/models/BillingSalesOrder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const GST_RATES = [0, 0.1, 0.25, 3, 5, 12, 18, 28];

const PRODUCT_IDENTITY_FIELDS = [
  "barcode",
  "productType",
  "unit",
  "hsnSacCode",
] as const;

function hasProductIdentityChanged(
  existingProduct: any,
  updates: Record<string, any>
): boolean {
  return PRODUCT_IDENTITY_FIELDS.some((field) => {
    if (!Object.prototype.hasOwnProperty.call(updates, field)) {
      return false;
    }

    const existingValue = existingProduct[field] ?? "";
    const nextValue = updates[field] ?? "";

    return String(existingValue) !== String(nextValue);
  });
}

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
  "barcode",
  "description",
  "productType",
  "hsnSacCode",
  "category",
  "size",
  "unit",
  "manufacturer",
  "countryOfOrigin",
  "gstRate",
  "mrp",
  "purchasePrice",
  "sellingPrice",
  "taxType",
  "openingStock",
  "minimumStockLevel",
  "lowStockAlertEnabled",
  "tags",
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


if (updates.barcode !== undefined) {
  updates.barcode = String(updates.barcode).trim();

  if (updates.barcode.length > 100) {
    return respond(false, "Barcode cannot exceed 100 characters.", null, 400);
  }
}

if (updates.size !== undefined) {
  updates.size = String(updates.size).trim();

  if (updates.size.length > 100) {
    return respond(false, "Product size cannot exceed 100 characters.", null, 400);
  }
}

if (updates.category !== undefined) {
  updates.category = String(updates.category).trim();
}

if (updates.manufacturer !== undefined) {
  updates.manufacturer = String(updates.manufacturer).trim();

  if (updates.manufacturer.length > 150) {
    return respond(false, "Manufacturer cannot exceed 150 characters.", null, 400);
  }
}

if (updates.countryOfOrigin !== undefined) {
  updates.countryOfOrigin = String(updates.countryOfOrigin).trim();

  if (updates.countryOfOrigin.length > 100) {
    return respond(false, "Country of origin cannot exceed 100 characters.", null, 400);
  }
}

if (updates.unit !== undefined) {
  updates.unit = String(updates.unit).trim().toUpperCase();

  if (!updates.unit || updates.unit.length > 20) {
    return respond(false, "Invalid product unit.", null, 400);
  }
}

if (updates.tags !== undefined) {
  if (!Array.isArray(updates.tags)) {
    return respond(false, "Tags must be an array.", null, 400);
  }

  const tags = updates.tags.map((tag: unknown) => String(tag).trim()).filter(Boolean);

  if (tags.length > 30 || tags.some((tag: string) => tag.length > 50)) {
    return respond(false, "Maximum 30 tags are allowed, with 50 characters each.", null, 400);
  }

  updates.tags = [...new Set(tags)];
}

if (updates.lowStockAlertEnabled !== undefined &&
    typeof updates.lowStockAlertEnabled !== "boolean") {
  return respond(false, "Invalid low stock alert setting.", null, 400);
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

    
for (const field of [
  "mrp",
  "purchasePrice",
  "sellingPrice",
  "openingStock",
  "minimumStockLevel",
]) {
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
      
      // Normalize brand only when the request includes a brand update.
      if (updates.brand !== undefined) {
        updates.brand = await resolveCanonicalBrand({
          brand: updates.brand,
          ownerId: admin.id,
          businessProfileId: String(existingProduct.businessProfileId),
          session,
        });
      }
      
      const identityChanged = hasProductIdentityChanged(
        existingProduct,
        updates
      );
      
      if (identityChanged) {
        // Coordinate with concurrent draft creation and stock operations.
        await coordinateProductIdentity({
          productIds: [existingProduct._id],
          ownerId: admin.id,
          businessProfileId: existingProduct.businessProfileId,
          session,
        });
      
        const ownershipFilter = {
          ownerId: admin.id,
          businessProfileId: existingProduct.businessProfileId,
        };
      
        const productId = existingProduct._id;
      
        const [
          hasStockMovement,
          hasDraftPurchase,
          hasDraftInvoice,
          hasDraftCreditNote,
          hasPendingSalesOrder,
        ] = await Promise.all([
          BillingStockLedger.exists({
            ...ownershipFilter,
            productId,
          }).session(session),
      
          BillingPurchase.exists({
            ...ownershipFilter,
            purchaseStatus: "DRAFT",
            "items.productId": productId,
          }).session(session),
      
          BillingInvoice.exists({
            ...ownershipFilter,
            status: "DRAFT",
            "items.productId": productId,
          }).session(session),
      
          BillingCreditNote.exists({
            ...ownershipFilter,
            status: "DRAFT",
            items: {
              $elemMatch: {
                productId,
                productType: "GOODS",
                restock: { $ne: false },
              },
            },
          }).session(session),
      
          BillingSalesOrder.exists({
            ...ownershipFilter,
            status: { $in: ["DRAFT", "CONFIRMED"] },
            "items.productId": productId,
          }).session(session),
        ]);
      
        if (
          hasStockMovement ||
          hasDraftPurchase ||
          hasDraftInvoice ||
          hasDraftCreditNote ||
          hasPendingSalesOrder
        ) {
          throw new Error("PRODUCT_IDENTITY_LOCKED");
        }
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
      // Legacy products may have openingStock populated while currentStock
      // remains at its schema default (0), with no stock ledger yet.
      // Seed that legacy balance once. Never reset products with movement history.
     
const nextProductType =
updates.productType ?? existingProduct.productType ?? "GOODS";

if (nextProductType === "GOODS") {
const openingMovementExists = await BillingStockLedger.exists({
  ownerId: admin.id,
  businessProfileId: existingProduct.businessProfileId,
  productId: existingProduct._id,
}).session(session);

const openingStockChanged =
  updates.openingStock !== undefined &&
  Number(updates.openingStock) !==
    Number(existingProduct.openingStock ?? 0);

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
} else if (openingStockChanged) {
  throw new Error("OPENING_STOCK_LOCKED");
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
    if (error?.message === "PRODUCT_IDENTITY_LOCKED") {
      return respond(
        false,
        "Product identity cannot be changed because stock movement or a pending document already references this product.",
        null,
        409
      );
    }
    if (error?.message === "OPENING_STOCK_LOCKED") {
      return respond(
        false,
        "Opening stock cannot be changed after stock movements have started.",
        null,
        409
      );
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
