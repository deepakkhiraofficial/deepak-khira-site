import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import BillingProduct from "@/models/BillingProduct";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_SIZE = 16 * 1024;

function respond(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

function normalizeBrandKey(value: string): string {
  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en-IN");
}

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

async function getPrimaryAdmin() {
  const auth = await requireAdmin();

  if (!auth || !mongoose.isValidObjectId(auth.id)) {
    return {
      admin: null,
      response: respond(
        { success: false, message: "Admin authentication required." },
        401
      ),
    };
  }

  await connectDB();

  const admin = await User.findOne({
    _id: auth.id,
    role: "admin",
    isActive: { $ne: false },
  }).select("_id role adminType");

  if (!admin) {
    return {
      admin: null,
      response: respond(
        { success: false, message: "Admin account is not active." },
        403
      ),
    };
  }

  if (admin.adminType !== "PRIMARY") {
    return {
      admin: null,
      response: respond(
        {
          success: false,
          message: "Only PRIMARY Admin can merge brands.",
        },
        403
      ),
    };
  }

  return { admin, response: null };
}

// GET — ALL ADMINS, BUSINESS PROFILES AND THEIR BRANDS
export async function GET() {
  try {
    const { admin, response } = await getPrimaryAdmin();

    if (response || !admin) return response!;

    const admins = await User.find({
      role: "admin",
      isActive: { $ne: false },
    })
      .select("_id name email adminType")
      .sort({ name: 1 })
      .lean();

    const adminIds = admins.map((item) => item._id);

    const profiles = await BusinessProfile.find({
      ownerId: { $in: adminIds },
    })
      .select("_id ownerId legalName tradeName isActive")
      .sort({ createdAt: -1 })
      .lean();

    const profileIds = profiles.map((item) => item._id);

    const brandRows = profileIds.length
      ? await BillingProduct.aggregate([
          {
            $match: {
              businessProfileId: { $in: profileIds },
              brand: { $exists: true, $nin: ["", null] },
            },
          },
          {
            $group: {
              _id: {
                ownerId: "$ownerId",
                businessProfileId: "$businessProfileId",
                brand: "$brand",
              },
              productCount: { $sum: 1 },
            },
          },
          {
            $sort: { "_id.brand": 1 },
          },
        ])
      : [];

    const brandsByProfile = new Map<
      string,
      Array<{ name: string; productCount: number }>
    >();

    for (const row of brandRows) {
      const profileId = String(row._id.businessProfileId);
      const list = brandsByProfile.get(profileId) || [];

      list.push({
        name: row._id.brand,
        productCount: row.productCount,
      });

      brandsByProfile.set(profileId, list);
    }

    const profilesByAdmin = new Map<string, unknown[]>();

    for (const profile of profiles) {
      const ownerId = String(profile.ownerId);
      const list = profilesByAdmin.get(ownerId) || [];

      list.push({
        id: String(profile._id),
        legalName: profile.legalName,
        tradeName: profile.tradeName,
        isActive: profile.isActive,
        brands: brandsByProfile.get(String(profile._id)) || [],
      });

      profilesByAdmin.set(ownerId, list);
    }

    return respond({
      success: true,
      admins: admins.map((item) => ({
        id: String(item._id),
        name: item.name,
        email: item.email,
        adminType: item.adminType,
        businessProfiles:
          profilesByAdmin.get(String(item._id)) || [],
      })),
    });
  } catch (error) {
    console.error("[BRAND MERGE GET]", error);

    return respond(
      { success: false, message: "Unable to load Business Profiles." },
      500
    );
  }
}

// POST — MERGE DUPLICATE BRANDS
export async function POST(req: NextRequest) {
  const session = await mongoose.startSession();

  try {
    const { admin, response } = await getPrimaryAdmin();

    if (response || !admin) return response!;

    const contentLength = Number(
      req.headers.get("content-length") || 0
    );

    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_REQUEST_SIZE
    ) {
      return respond(
        { success: false, message: "Request body is too large." },
        413
      );
    }

    if (
      !(req.headers.get("content-type") || "")
        .toLowerCase()
        .includes("application/json")
    ) {
      return respond(
        { success: false, message: "Content-Type must be application/json." },
        415
      );
    }

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return respond(
        { success: false, message: "Invalid JSON request body." },
        400
      );
    }

    if (!isRecord(body)) {
      return respond(
        { success: false, message: "Invalid request data." },
        400
      );
    }

    const { ownerId, businessProfileId, primaryBrand } = body;
    const duplicateBrands = body.duplicateBrands;

    if (
      typeof ownerId !== "string" ||
      !mongoose.isValidObjectId(ownerId) ||
      typeof businessProfileId !== "string" ||
      !mongoose.isValidObjectId(businessProfileId)
    ) {
      return respond(
        { success: false, message: "Valid ownerId and businessProfileId are required." },
        400
      );
    }

    if (
      typeof primaryBrand !== "string" ||
      !primaryBrand.trim() ||
      primaryBrand.trim().length > 100
    ) {
      return respond(
        { success: false, message: "Valid primaryBrand is required." },
        400
      );
    }

    if (
      !Array.isArray(duplicateBrands) ||
      duplicateBrands.length < 1 ||
      duplicateBrands.length > 50
    ) {
      return respond(
        {
          success: false,
          message: "Select between 1 and 50 duplicate brands.",
        },
        400
      );
    }

    const requestedDuplicates: string[] = [];

    for (const item of duplicateBrands) {
      if (
        typeof item !== "string" ||
        !item.trim() ||
        item.trim().length > 100
      ) {
        return respond(
          { success: false, message: "Invalid duplicate brand name." },
          400
        );
      }

      requestedDuplicates.push(item.trim());
    }

    const uniqueDuplicates = Array.from(
      new Set(requestedDuplicates)
    );

    const canonicalBrand = primaryBrand
      .normalize("NFKC")
      .trim()
      .replace(/\s+/g, " ");

    const primaryKey = normalizeBrandKey(canonicalBrand);

    if (uniqueDuplicates.includes(canonicalBrand)) {
        return respond(
          {
            success: false,
            message: "Primary Brand cannot be selected as its own duplicate.",
          },
          400
        );
      }

    let result:
      | {
          updatedProducts: number;
          updatedSalesmen: number;
          primaryBrand: string;
        }
      | undefined;

    await session.withTransaction(async () => {
      const profile = await BusinessProfile.findOne({
        _id: businessProfileId,
        ownerId,
      })
        .select("_id ownerId")
        .session(session);

      if (!profile) {
        throw new Error("BUSINESS_PROFILE_NOT_FOUND");
      }

      const owner = await User.findOne({
        _id: ownerId,
        role: "admin",
      })
        .select("_id")
        .session(session);

      if (!owner) {
        throw new Error("ADMIN_NOT_FOUND");
      }

      const availableBrands = await BillingProduct.distinct(
        "brand",
        {
          ownerId,
          businessProfileId,
          brand: { $exists: true, $nin: ["", null] },
        }
      ).session(session);

      const existingBrands = new Set(
        availableBrands
          .filter(
            (brand): brand is string =>
              typeof brand === "string" && !!brand.trim()
          )
          .map((brand) => brand.trim())
      );

      if (!existingBrands.has(canonicalBrand)) {
        throw new Error("PRIMARY_BRAND_NOT_FOUND");
      }

      const missingDuplicates = uniqueDuplicates.filter(
        (brand) => !existingBrands.has(brand)
      );

      if (missingDuplicates.length > 0) {
        throw new Error("DUPLICATE_BRAND_NOT_FOUND");
      }

      const productUpdate = await BillingProduct.updateMany(
        {
          ownerId,
          businessProfileId,
          brand: { $in: uniqueDuplicates },
        },
        {
          $set: { brand: canonicalBrand },
        },
        { session }
      );

      const duplicateKeys = new Set(
        uniqueDuplicates.map(normalizeBrandKey)
      );

      const salesmen = await User.find({
        role: "salesman",
        ownerId,
        businessProfileId,
      })
        .select("_id assignedBrands")
        .session(session)
        .lean();

      const operations = salesmen
        .map((salesman) => {
          const original = Array.isArray(salesman.assignedBrands)
            ? salesman.assignedBrands
            : [];

          const normalized = new Map<string, string>();

          for (const value of original) {
            if (typeof value !== "string" || !value.trim()) continue;

            const clean = value.trim();
            const key = normalizeBrandKey(clean);

            if (duplicateKeys.has(key) || key === primaryKey) {
              normalized.set(primaryKey, canonicalBrand);
            } else if (!normalized.has(key)) {
              normalized.set(key, clean);
            }
          }

          const updated = Array.from(normalized.values());

          const unchanged =
            original.length === updated.length &&
            original.every(
                (value: string, index: number) => value === updated[index]
              );
          if (unchanged) return null;

          return {
            updateOne: {
              filter: { _id: salesman._id },
              update: { $set: { assignedBrands: updated } },
            },
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (operations.length > 0) {
        await User.bulkWrite(operations, { session });
      }

      result = {
        updatedProducts: productUpdate.modifiedCount,
        updatedSalesmen: operations.length,
        primaryBrand: canonicalBrand,
      };
    });

    return respond({
      success: true,
      message: "Duplicate brands merged successfully.",
      result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const knownErrors: Record<string, string> = {
      BUSINESS_PROFILE_NOT_FOUND:
        "Business Profile does not belong to the selected Admin.",
      ADMIN_NOT_FOUND: "Selected Admin was not found.",
      PRIMARY_BRAND_NOT_FOUND:
        "Primary Brand does not exist in this Business Profile.",
      DUPLICATE_BRAND_NOT_FOUND:
        "One or more selected duplicate brands do not exist in this Business Profile.",
    };

    if (knownErrors[message]) {
      return respond(
        { success: false, message: knownErrors[message] },
        400
      );
    }

    console.error("[BRAND MERGE POST]", error);

    return respond(
      { success: false, message: "Brand merge failed. No changes were committed." },
      500
    );
  } finally {
    await session.endSession();
  }
}