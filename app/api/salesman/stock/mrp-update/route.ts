import mongoose from "mongoose";
import { NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { requireSalesman } from "@/lib/auth";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import BillingProduct from "@/models/BillingProduct";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const MAX_MRP = 1_000_000_000;


function respond(
  success: boolean,
  message: string,
  data: Record<string, unknown> = {},
  status = 200
) {
  return NextResponse.json(
    { success, message, ...data },
    {
      status,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    }
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeAssignedBrands(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const unique = new Map<string, string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const brand = item.trim();
    if (!brand || brand.length > 100) continue;
    const key = brand.toLocaleLowerCase("en-IN");
    if (!unique.has(key)) unique.set(key, brand);
  }
  return [...unique.values()];
}

async function getSalesmanContext() {
  const authenticated = await requireSalesman();
  if (!authenticated?.id || !mongoose.isValidObjectId(authenticated.id)) {
    return { error: respond(false, "Salesman login required.", {}, 401) };
  }

  await connectDB();

  const salesman = await User.findOne({
    _id: authenticated.id,
    role: "salesman",
    isActive: { $ne: false },
    isArchived: { $ne: true },
  }).select("_id ownerId businessProfileId assignedBrands isActive isArchived");

  if (!salesman) {
    return {
      error: respond(false, "Salesman account is inactive or unavailable.", {}, 403),
    };
  }

  if (
    !salesman.ownerId ||
    !salesman.businessProfileId ||
    !mongoose.isValidObjectId(salesman.ownerId) ||
    !mongoose.isValidObjectId(salesman.businessProfileId)
  ) {
    return {
      error: respond(false, "Salesman has no valid Business Profile assignment.", {}, 403),
    };
  }

  const [admin, businessProfile] = await Promise.all([
    User.findOne({
      _id: salesman.ownerId,
      role: "admin",
      isActive: { $ne: false },
    }).select("_id"),
    BusinessProfile.findOne({
      _id: salesman.businessProfileId,
      ownerId: salesman.ownerId,
      isActive: true,
    })
      .select("_id legalName tradeName")
      .lean(),
  ]);

  if (!admin || !businessProfile) {
    return {
      error: respond(false, "Assigned Admin or Business Profile is unavailable.", {}, 403),
    };
  }

  const assignedBrands = normalizeAssignedBrands(salesman.assignedBrands);

  // KhiraMart rule: one active brand is assigned to one salesman.
  if (assignedBrands.length !== 1) {
    return {
      error: respond(
        false,
        assignedBrands.length === 0
          ? "No brand is assigned to your account. Contact admin."
          : "More than one brand is assigned to your account. Ask admin to correct the assignment before updating MRP.",
        {},
        403
      ),
    };
  }

  const brandAssignedElsewhere = await User.findOne({
    _id: { $ne: salesman._id },
    role: "salesman",
    ownerId: salesman.ownerId,
    businessProfileId: businessProfile._id,
    isActive: { $ne: false },
    isArchived: { $ne: true },
    assignedBrands: assignedBrands[0],
  }).select("_id");

  if (brandAssignedElsewhere) {
    return {
      error: respond(
        false,
        "This brand is also assigned to another active salesman. Ask admin to resolve the assignment before updating MRP.",
        {},
        403
      ),
    };
  }

  return {
    salesman,
    admin,
    businessProfile,
    assignedBrands,
  };
}

// GET: list only active goods belonging to this salesman's assigned brand(s).
export async function GET(request: Request) {
  try {
    const context = await getSalesmanContext();
    if ("error" in context) return context.error;

    const { salesman, businessProfile, assignedBrands } = context;
    const url = new URL(request.url);
    const search = (url.searchParams.get("q") || "").trim();
    const pageValue = Number(url.searchParams.get("page") || 1);
    const limitValue = Number(url.searchParams.get("limit") || 20);

    if (search.length > MAX_SEARCH_LENGTH) {
      return respond(false, "Search text is too long.", {}, 400);
    }

    if (
      !Number.isSafeInteger(pageValue) ||
      pageValue < 1 ||
      !Number.isSafeInteger(limitValue) ||
      limitValue < 1
    ) {
      return respond(false, "Invalid pagination values.", {}, 400);
    }

    const page = pageValue;
    const limit = Math.min(limitValue, MAX_LIMIT);
    const escaped = search ? escapeRegex(search) : "";
    const baseFilter = {
      ownerId: salesman.ownerId,
      businessProfileId: businessProfile._id,
      isActive: true,
      productType: "GOODS",
      brand: { $in: assignedBrands },
      ...(search
        ? {
            $or: [
              { name: { $regex: escaped, $options: "i" } },
              { sku: { $regex: escaped, $options: "i" } },
              { barcode: { $regex: escaped, $options: "i" } },
              { hsnSacCode: { $regex: escaped, $options: "i" } },
            ],
          }
        : {}),
    };

    const [products, total] = await Promise.all([
      assignedBrands.length
        ? BillingProduct.find(baseFilter)
            .select("_id name brand sku barcode size unit hsnSacCode mrp sellingPrice currentStock")
            .sort({ brand: 1, name: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean()
        : Promise.resolve([]),
      assignedBrands.length ? BillingProduct.countDocuments(baseFilter) : 0,
    ]);

    const productRows = products.map((product) => ({
      id: product._id.toString(),
      name: product.name,
      brand: product.brand || "",
      sku: product.sku || "",
      barcode: product.barcode || "",
      size: product.size || "",
      unit: product.unit || "PCS",
      hsnSacCode: product.hsnSacCode || "",
      mrp: Number(product.mrp || 0),
      sellingPrice: Number(product.sellingPrice || 0),
      currentStock: Number(product.currentStock || 0),
    }));

    return respond(true, "Assigned brand products fetched successfully.", {
      businessProfile: {
        legalName: businessProfile.legalName,
        tradeName: businessProfile.tradeName,
      },
      assignedBrands,
      products: productRows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error: unknown) {
    console.error(
      "SALESMAN MRP GET ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return respond(false, "Unable to load assigned products.", {}, 500);
  }
}

// PATCH: update only MRP; identity, selling price, stock and ownership are immutable here.
export async function PATCH(request: Request) {
  try {
    const context = await getSalesmanContext();
    if ("error" in context) return context.error;

    const { salesman, businessProfile, assignedBrands } = context;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return respond(false, "Invalid JSON request body.", {}, 400);
    }

    if (!isPlainObject(body)) {
      return respond(false, "Invalid request data.", {}, 400);
    }

    const productId = typeof body.productId === "string" ? body.productId.trim() : "";
    if (!mongoose.isValidObjectId(productId)) {
      return respond(false, "Valid productId is required.", {}, 400);
    }

    if (typeof body.mrp !== "number") {
      return respond(false, "MRP must be sent as a number.", {}, 400);
    }

    const mrp = body.mrp;
    if (
      !Number.isFinite(mrp) ||
      mrp < 0 ||
      mrp > MAX_MRP ||
      Math.abs(mrp * 100 - Math.round(mrp * 100)) > 0.000001
    ) {
      return respond(false, "MRP must be a valid non-negative amount with up to 2 decimal places.", {}, 400);
    }

    if (assignedBrands.length === 0) {
      return respond(false, "No brand is assigned to your account. Contact admin.", {}, 403);
    }

    const productFilter = {
      _id: new mongoose.Types.ObjectId(productId),
      ownerId: salesman.ownerId,
      businessProfileId: businessProfile._id,
      isActive: true,
      productType: "GOODS",
      brand: { $in: assignedBrands },
    };

    const existingProduct = await BillingProduct.findOne(productFilter)
      .select("_id name brand sku mrp sellingPrice")
      .lean();

    if (!existingProduct) {
      return respond(false, "Product not found or it is outside your assigned brand.", {}, 404);
    }

    const previousMrp = Number(existingProduct.mrp || 0);
    const updatedProduct = await BillingProduct.findOneAndUpdate(
      productFilter,
      { $set: { mrp } },
      { new: true, runValidators: true }
    )
      .select("_id name brand sku mrp sellingPrice")
      .lean();

    if (!updatedProduct) {
      return respond(false, "Product changed or is no longer available. Refresh and try again.", {}, 409);
    }

    return respond(true, "MRP updated successfully.", {
      product: {
        id: updatedProduct._id.toString(),
        name: updatedProduct.name,
        brand: updatedProduct.brand || "",
        sku: updatedProduct.sku || "",
        previousMrp,
        mrp: Number(updatedProduct.mrp || 0),
        sellingPrice: Number(updatedProduct.sellingPrice || 0),
      },
    });
  } catch (error: unknown) {
    console.error(
      "SALESMAN MRP PATCH ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return respond(false, "Unable to update MRP.", {}, 500);
  }
}
