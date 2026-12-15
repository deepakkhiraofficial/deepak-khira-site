
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";
import BusinessProfile from "@/models/BusinessProfile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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


function validateProduct(body: any) {
  const name = String(body.name || "").trim();
  const brand = String(body.brand || "").trim();
  const businessProfileId = String(body.businessProfileId || "");
  const hsnSacCode = String(body.hsnSacCode || "").trim();
  const productType = String(body.productType || "GOODS").toUpperCase();
  const unit = String(body.unit || "PCS").trim().toUpperCase();
  const gstRate = Number(body.gstRate);
  const purchasePrice = Number(body.purchasePrice);
  const sellingPrice = Number(body.sellingPrice);
  const mrp = Number(body.mrp ?? 0);
  const openingStock = Number(body.openingStock ?? 0);
  const minimumStockLevel = Number(body.minimumStockLevel ?? 0);
  const taxType = String(body.taxType || "EXCLUSIVE").toUpperCase();

  const size = String(body.size || "").trim();
  const barcode = String(body.barcode || "").trim();
  const manufacturer = String(body.manufacturer || "").trim();
  const countryOfOrigin = String(body.countryOfOrigin || "India").trim();

  const tags = Array.isArray(body.tags)
    ? body.tags.map((tag: unknown) => String(tag).trim()).filter(Boolean)
    : [];

  if (!name) return "Product name is required.";

  if (name.length > 200) {
    return "Product name cannot exceed 200 characters.";
  }

  if (brand.length > 100) {
    return "Brand name cannot exceed 100 characters.";
  }

  if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
    return "Select a valid business profile.";
  }

  if (!["GOODS", "SERVICE"].includes(productType)) {
    return "Invalid product type.";
  }

  if (!/^[0-9]{4,8}$/.test(hsnSacCode)) {
    return "HSN/SAC code must contain 4 to 8 digits.";
  }

  if (productType === "SERVICE" && hsnSacCode.length !== 6) {
    return "SAC code must contain 6 digits.";
  }

  if (!GST_RATES.includes(gstRate)) {
    return "Select a valid GST rate.";
  }

  if (!unit) return "Unit is required.";

  if (
    !Number.isFinite(purchasePrice) ||
    purchasePrice < 0 ||
    !Number.isFinite(sellingPrice) ||
    sellingPrice < 0 ||
    !Number.isFinite(mrp) ||
    mrp < 0 ||
    !Number.isFinite(openingStock) ||
    openingStock < 0 ||
    !Number.isFinite(minimumStockLevel) ||
    minimumStockLevel < 0
  ) {
    return "Prices and stock must be valid non-negative numbers.";
  }

  if (!["INCLUSIVE", "EXCLUSIVE"].includes(taxType)) {
    return "Invalid tax type.";
  }

  if (size.length > 100) {
    return "Product size cannot exceed 100 characters.";
  }

  if (barcode.length > 100) {
    return "Barcode cannot exceed 100 characters.";
  }

  if (manufacturer.length > 150) {
    return "Manufacturer cannot exceed 150 characters.";
  }

  if (countryOfOrigin.length > 100) {
    return "Country of origin cannot exceed 100 characters.";
  }

  if (tags.length > 30 || tags.some((tag: string) => tag.length > 50)) {
    return "Maximum 30 tags are allowed, with 50 characters each.";
  }

  return {
    businessProfileId,
    name,
    brand,
    sku: String(body.sku || "").trim().toUpperCase(),
    barcode,
    description: String(body.description || "").trim(),
    productType,
    hsnSacCode,
    category: String(body.category || "").trim(),
    size,
    unit,
    manufacturer,
    countryOfOrigin,
    gstRate,
    mrp,
    purchasePrice,
    sellingPrice,
    taxType,
    openingStock,
    minimumStockLevel,
    lowStockAlertEnabled: body.lowStockAlertEnabled !== false,
    tags: [...new Set(tags)],
    isActive: body.isActive !== false,
  };
}

// GET: Search and list billing products
export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;
    const search = (params.get("search") || "").trim();
    const businessProfileId = params.get("businessProfileId") || "";
    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(params.get("limit")) || 20)
    );

    const filter: Record<string, any> = {
      ownerId: admin.id,
      isActive: true,
    };

    if (businessProfileId) {
      if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
        return respond(false, "Invalid business profile ID.", null, 400);
      }

      filter.businessProfileId = businessProfileId;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { brand: { $regex: escaped, $options: "i" } },
        { sku: { $regex: escaped, $options: "i" } },
        { barcode: { $regex: escaped, $options: "i" } },
        { hsnSacCode: { $regex: escaped, $options: "i" } },
        { category: { $regex: escaped, $options: "i" } },
      ];
    }

    const [products, total] = await Promise.all([
      BillingProduct.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingProduct.countDocuments(filter),
    ]);

    return respond(true, "Billing products fetched successfully.", {
      products,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("[BILLING PRODUCTS GET]", error);

    return respond(
      false,
      "Unable to fetch billing products.",
      null,
      500
    );
  }
}

// POST: Create billing product and its opening stock ledger entry.
export async function POST(request: NextRequest) {
  const session = await mongoose.startSession();

  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    const body = await request.json();
    const payload = validateProduct(body);

    if (typeof payload === "string") {
      return respond(false, payload, null, 400);
    }

    await connectDB();

    const business = await BusinessProfile.findOne({
      _id: payload.businessProfileId,
      ownerId: admin.id,
      isActive: true,
    }).lean();

    if (!business) {
      return respond(
        false,
        "Active business profile not found.",
        null,
        404
      );
    }

    if (payload.sku) {
      const duplicate = await BillingProduct.findOne({
        ownerId: admin.id,
        businessProfileId: payload.businessProfileId,
        sku: payload.sku,
        isActive: true,
      }).lean();

      if (duplicate) {
        return respond(
          false,
          "This SKU already exists in this business.",
          null,
          409
        );
      }
    }

    let createdProduct: any = null;

    await session.withTransaction(async () => {
      const [product] = await BillingProduct.create(
        [
          {
            ...payload,
            ownerId: admin.id,

            // Opening stock is the initial available stock.
            currentStock:
              payload.productType === "GOODS"
                ? payload.openingStock
                : 0,
          },
        ],
        { session }
      );

      createdProduct = product;

      // Keep stock ledger as the source of stock movement history.
      if (payload.productType === "GOODS") {
        await BillingStockLedger.create(
          [
            {
              ownerId: admin.id,
              businessProfileId: payload.businessProfileId,
              productId: product._id,
              movementType: "OPENING",
              referenceModel: "MANUAL",
              referenceId: null,
              referenceNumber: "",
              quantityIn: payload.openingStock,
              quantityOut: 0,
              balanceAfter: payload.openingStock,
              unit: payload.unit,
              movementDate: new Date(),
              notes: "Initial opening stock",
            },
          ],
          { session }
        );
      }
    });

    return respond(
      true,
      "Billing product created successfully.",
      createdProduct,
      201
    );
  } catch (error: any) {
    if (error?.code === 11000) {
      return respond(false, "This SKU already exists.", null, 409);
    }

    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400);
    }

    console.error("[BILLING PRODUCTS POST]", error);

    return respond(
      false,
      "Unable to create billing product.",
      null,
      500
    );
  } finally {
    await session.endSession();
  }
}
