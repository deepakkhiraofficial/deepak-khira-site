
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import BillingProduct from "@/models/BillingProduct";
import { requireSalesman } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// JSON RESPONSE
// ============================================================

function jsonResponse(
  body: Record<string, unknown>,
  status: number
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

// ============================================================
// SEARCH HELPER
// ============================================================

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ============================================================
// GET — SALESMAN ASSIGNED BRAND LIVE STOCK
// ============================================================

export async function GET(req: Request) {
  try {
    // 1. Verify Salesman authentication
    const authenticatedSalesman = await requireSalesman();

    if (!authenticatedSalesman) {
      return jsonResponse(
        {
          success: false,
          message: "Unauthorized. Salesman login required.",
        },
        401
      );
    }

    // 2. Connect to database
    await connectDB();

    // 3. Verify active Salesman and fetch assigned brands
    const salesman = await User.findOne({
      _id: authenticatedSalesman.id,
      role: "salesman",
    }).select(
      "_id ownerId businessProfileId assignedBrands isActive isArchived"
    );
    // 4. Verify Salesman account and archive status

if (!salesman) {
  return jsonResponse(
    {
      success: false,
      message: "Salesman account is unavailable.",
    },
    403
  );
}

if (salesman.isArchived === true) {
  return jsonResponse(
    {
      success: false,
      message: "Your account has been archived. Contact admin.",
    },
    403
  );
}

if (salesman.isActive === false) {
  return jsonResponse(
    {
      success: false,
      message: "Your account is inactive. Contact admin.",
    },
    403
  );
}

    // 4. Validate Business Profile assignment
    if (
      !salesman.ownerId ||
      !salesman.businessProfileId ||
      !mongoose.isValidObjectId(salesman.ownerId) ||
      !mongoose.isValidObjectId(salesman.businessProfileId)
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Salesman has no valid Business Profile assignment.",
        },
        403
      );
    }

    // 5. Verify Admin
    const admin = await User.findOne({
      _id: salesman.ownerId,
      role: "admin",
      isActive: { $ne: false },
    }).select("_id");

    if (!admin) {
      return jsonResponse(
        {
          success: false,
          message: "Assigned Admin is inactive or unavailable.",
        },
        403
      );
    }

    // 6. Verify Business Profile ownership
    const businessProfile = await BusinessProfile.findOne({
      _id: salesman.businessProfileId,
      ownerId: admin._id,
      isActive: true,
    })
      .select("_id legalName tradeName")
      .lean();

    if (!businessProfile) {
      return jsonResponse(
        {
          success: false,
          message: "Assigned Business Profile is invalid or inactive.",
        },
        403
      );
    }

    // 7. Read and normalize assigned brands
    // Empty assignment means zero product access.
    // 7. Read and normalize assigned brands
// Empty assignment means zero product access.

const assignedBrandValues: unknown[] = Array.isArray(
  salesman.assignedBrands
)
  ? (salesman.assignedBrands as unknown[])
  : [];

const assignedBrands: string[] = Array.from(
  new Set(
    assignedBrandValues
      .filter(
        (brand: unknown): brand is string =>
          typeof brand === "string" &&
          brand.trim().length > 0 &&
          brand.trim().length <= 100
      )
      .map((brand: string) => brand.trim())
  )
);

    // 8. Read query parameters
    const url = new URL(req.url);

    const search = (url.searchParams.get("q") || "").trim();
    const category = (url.searchParams.get("category") || "").trim();
    const brand = (url.searchParams.get("brand") || "").trim();

    const stockStatus =
      url.searchParams.get("stockStatus") || "all";

    const pageValue = Number(url.searchParams.get("page") || 1);
    const limitValue = Number(url.searchParams.get("limit") || 20);

    const lowStockThresholdValue = Number(
      url.searchParams.get("lowStockThreshold") || 5
    );

    // 9. Validate pagination and threshold
    if (
      !Number.isInteger(pageValue) ||
      pageValue < 1 ||
      !Number.isInteger(limitValue) ||
      limitValue < 1 ||
      !Number.isFinite(lowStockThresholdValue) ||
      lowStockThresholdValue < 1
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid pagination or stock threshold.",
        },
        400
      );
    }

    // 10. Validate search filters
    if (
      search.length > 100 ||
      category.length > 100 ||
      brand.length > 100
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Search, category or brand filter is too long.",
        },
        400
      );
    }

    const allowedStockStatuses = [
      "all",
      "in-stock",
      "low-stock",
      "out-of-stock",
    ];

    if (!allowedStockStatuses.includes(stockStatus)) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid stockStatus filter.",
        },
        400
      );
    }

    // 11. Validate requested brand against server-side assignment
    const selectedBrand = brand
      ? assignedBrands.find(
          (assignedBrand) =>
            assignedBrand.toLowerCase() === brand.toLowerCase()
        )
      : undefined;

    if (brand && !selectedBrand) {
      return jsonResponse(
        {
          success: false,
          message: "You are not assigned to this brand.",
        },
        403
      );
    }

    // 12. Pagination values
    const page = pageValue;
    const limit = Math.min(limitValue, 100);
    const skip = (page - 1) * limit;

    const lowStockThreshold = Math.min(
      lowStockThresholdValue,
      1000000
    );

    // 13. Build strictly scoped product query
    // Client cannot override owner, business or assigned brands.
    const filter: Record<string, any> = {
      ownerId: admin._id,
      businessProfileId: businessProfile._id,
      isActive: true,
      productType: "GOODS",

      // Fail closed when assignedBrands is empty.
      brand: selectedBrand
        ? selectedBrand
        : { $in: assignedBrands },
    };

    // 14. Product search
    if (search) {
      const searchRegex = new RegExp(
        escapeRegex(search),
        "i"
      );

      filter.$or = [
        { name: searchRegex },
        { sku: searchRegex },
        { description: searchRegex },
        { category: searchRegex },
        { brand: searchRegex },
      ];
    }

    // 15. Category filter
    if (category) {
      filter.category = new RegExp(
        `^${escapeRegex(category)}$`,
        "i"
      );
    }

    // 16. Stock status filter
    if (stockStatus === "in-stock") {
      filter.currentStock = { $gt: 0 };
    } else if (stockStatus === "out-of-stock") {
      filter.currentStock = { $lte: 0 };
    } else if (stockStatus === "low-stock") {
      filter.currentStock = {
        $gt: 0,
        $lte: lowStockThreshold,
      };
    }

    // 17. Fetch products and count
    const [products, total] = await Promise.all([
      BillingProduct.find(filter)
        .select(
          "_id name sku description brand category unit currentStock"
        )
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      BillingProduct.countDocuments(filter),
    ]);

    // 18. Calculate summary for ALL assigned brands
    // Summary is independent of selected brand/category/search filters.
    const stockSummary = await BillingProduct.aggregate([
      {
        $match: {
          ownerId: admin._id,
          businessProfileId: businessProfile._id,
          isActive: true,
          productType: "GOODS",
          brand: { $in: assignedBrands },
        },
      },
      {
        $group: {
          _id: null,

          totalProducts: { $sum: 1 },

          inStock: {
            $sum: {
              $cond: [
                { $gt: ["$currentStock", 0] },
                1,
                0,
              ],
            },
          },

          outOfStock: {
            $sum: {
              $cond: [
                { $lte: ["$currentStock", 0] },
                1,
                0,
              ],
            },
          },

          lowStock: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gt: ["$currentStock", 0] },
                    {
                      $lte: [
                        "$currentStock",
                        lowStockThreshold,
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },

          totalQuantity: {
            $sum: "$currentStock",
          },
        },
      },
      {
        $project: {
          _id: 0,
          totalProducts: 1,
          inStock: 1,
          outOfStock: 1,
          lowStock: 1,
          totalQuantity: 1,
        },
      },
    ]);

    const summary = stockSummary[0] || {
      totalProducts: 0,
      inStock: 0,
      outOfStock: 0,
      lowStock: 0,
      totalQuantity: 0,
    };

    // 19. Return only safe product fields
    const safeProducts = products.map((product) => {
      const quantity = Number(product.currentStock || 0);

      let status:
        | "IN_STOCK"
        | "LOW_STOCK"
        | "OUT_OF_STOCK";

      if (quantity <= 0) {
        status = "OUT_OF_STOCK";
      } else if (quantity <= lowStockThreshold) {
        status = "LOW_STOCK";
      } else {
        status = "IN_STOCK";
      }

      return {
        id: product._id.toString(),
        name: product.name,
        sku: product.sku,
        description: product.description,
        brand: product.brand || "",
        category: product.category,
        unit: product.unit,
        currentStock: quantity,
        stockStatus: status,
      };
    });

    // 20. Success response
    return jsonResponse(
      {
        success: true,
        message: "Assigned brand live stock fetched successfully.",

        businessProfile: {
          legalName: businessProfile.legalName,
          tradeName: businessProfile.tradeName,
        },

        assignedBrands,

        summary,

        filters: {
          search,
          category,
          brand: selectedBrand || "all",
          stockStatus,
          lowStockThreshold,
        },

        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
        },

        products: safeProducts,
      },
      200
    );
  } catch (error: unknown) {
    console.error(
      "SALESMAN STOCK API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to fetch live stock.",
      },
      500
    );
  }
}
