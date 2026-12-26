
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { resolveCanonicalBrand } from "@/lib/billing/brand";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingProduct from "@/models/BillingProduct";
import BillingStockLedger from "@/models/BillingStockLedger";
import BusinessProfile from "@/models/BusinessProfile";
import User from "@/models/User";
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


type PlainRecord = Record<string, unknown>;



type RegexSearchCondition = {
  $regex: string;
  $options: "i";
};

type NumericRangeCondition = {
  $gte: number;
  $lt: number;
};

type BillingProductSearchCondition = {
  _id?: mongoose.Types.ObjectId;
  name?: RegexSearchCondition;
  brand?: RegexSearchCondition;
  sku?: RegexSearchCondition;
  barcode?: RegexSearchCondition;
  hsnSacCode?: RegexSearchCondition;
  category?: RegexSearchCondition;
  size?: RegexSearchCondition;
  tags?: RegexSearchCondition;
  manufacturer?: RegexSearchCondition;
  description?: RegexSearchCondition;
  unit?: RegexSearchCondition;
  sellingPrice?: NumericRangeCondition;
  mrp?: NumericRangeCondition;
  purchasePrice?: NumericRangeCondition;
};

type BillingProductFilter = {
  isActive: boolean;
  ownerId?: mongoose.Types.ObjectId;
  businessProfileId?: mongoose.Types.ObjectId;
  brand?: RegexSearchCondition;
  category?: RegexSearchCondition;
  productType?: "GOODS" | "SERVICE";
  gstRate?: number;
  taxType?: "INCLUSIVE" | "EXCLUSIVE";
  currentStock?: { $gt?: number; $eq?: number };
  $expr?: {
    $and: Array<
      { $gt: [string, number] } | { $lte: [string, string] }
    >;
  };
  $or?: BillingProductSearchCondition[];
};

type BillingProductSearchRecord = {
  name?: unknown;
  brand?: unknown;
  sku?: unknown;
  barcode?: unknown;
  hsnSacCode?: unknown;
  category?: unknown;
  size?: unknown;
  tags?: unknown;
  manufacturer?: unknown;
  description?: unknown;
  unit?: unknown;
  sellingPrice?: unknown;
  mrp?: unknown;
  purchasePrice?: unknown;
  createdAt?: unknown;
};

function isPlainRecord(value: unknown): value is PlainRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateProduct(body: PlainRecord) {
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

  if (!Number.isSafeInteger(openingStock) || !Number.isSafeInteger(minimumStockLevel)) {
    return "Opening stock and minimum stock level must be whole numbers. Decimal values are not allowed.";
  }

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


// Normalize case, punctuation and whitespace consistently for relevance scoring.
// Query tokenization happens on whitespace, but repeated spaces never affect matching.
function normalizeSearchText(value: unknown): string {
  const raw = Array.isArray(value)
    ? value.map((item) => String(item ?? "")).join(" ")
    : String(value ?? "");

  return raw
    .normalize("NFKC")
    .toLocaleLowerCase("en-IN")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function getSearchKeywords(value: string): string[] {
  const normalized = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  return [
    ...new Set(
      normalized
        .split(" ")
        .map((item) => item.trim())
        .filter(Boolean)
    ),
  ].slice(0, 20);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getNumericSearchValue(keyword: string): number | null {
  const normalized = keyword.replace(/[₹,]/g, "");

  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return null;
  }

  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Rank products by relevance while retaining partial keyword matches.
 * A product matching every keyword in its title ranks above products that
 * match only one word (for example, "women cream" ranks before "hand cream").
 */
function getTimestamp(value: unknown): number {
  const date = value instanceof Date ? value : new Date(String(value ?? ""));
  const timestamp = date.getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function scoreBillingProduct(
  product: BillingProductSearchRecord,
  keywords: string[],
  normalizedPhrase: string
): number {
  const fields = [
    { value: product.name, weight: 1400 },
    { value: product.sku, weight: 1250 },
    { value: product.barcode, weight: 1200 },
    { value: product.brand, weight: 1100 },
    { value: product.category, weight: 1050 },
    { value: product.tags, weight: 1050 },
    { value: product.size, weight: 1000 },
    { value: product.hsnSacCode, weight: 950 },
    { value: product.manufacturer, weight: 800 },
    { value: product.description, weight: 700 },
    { value: product.unit, weight: 500 },
    { value: product.sellingPrice, weight: 1150 },
    { value: product.mrp, weight: 1000 },
    { value: product.purchasePrice, weight: 900 },
  ].map((field) => ({
    ...field,
    text: normalizeSearchText(field.value),
  }));

  const normalizedKeywords = keywords.map(normalizeSearchText).filter(Boolean);
  const nameText = normalizeSearchText(product.name);
  const perKeywordScores = normalizedKeywords.map((keyword) =>
    Math.max(
      0,
      ...fields
        .filter((field) => field.text.includes(keyword))
        .map((field) => field.weight)
    )
  );

  const matchedKeywordCount = perKeywordScores.filter((score) => score > 0).length;
  const allKeywordsMatched = matchedKeywordCount === normalizedKeywords.length;
  const allKeywordsInName =
    normalizedKeywords.length > 0 &&
    normalizedKeywords.every((keyword) => nameText.includes(keyword));
  const phraseMatchedInName =
    normalizedPhrase.length > 0 && nameText.includes(normalizedPhrase);
  const phraseMatchedAnywhere =
    normalizedPhrase.length > 0 &&
    fields.some((field) => field.text.includes(normalizedPhrase));

  let score = perKeywordScores.reduce((total, value) => total + value, 0);
  score += matchedKeywordCount * 150;

  if (allKeywordsMatched) score += 3_000;
  if (phraseMatchedAnywhere) score += 3_500;
  if (allKeywordsInName) score += 8_000;
  if (phraseMatchedInName) score += 6_000;

  return score;
}

// GET: Search and list billing products with relevance-ranked results.
export async function GET(request: NextRequest) {
  try {
    const admin = await authorizeAdmin();

    if (!admin) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;
    const purpose = params.get("purpose") || "";
    const isDistributorSales = purpose === "distributor-sales";
    const rawSearch = params.get("search") || "";
    const searchKeywords = getSearchKeywords(rawSearch);
    const normalizedPhrase = normalizeSearchText(rawSearch);
    const businessProfileId = params.get("businessProfileId") || "";

    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.get("limit")) || 20));

    // Verify actual admin type from database.
    // getAuthUser() only returns id and role.
    let isPrimaryAdmin = false;

    if (isDistributorSales) {
      const adminRecord = await User.findById(admin.id)
        .select("adminType")
        .lean();
      isPrimaryAdmin = adminRecord?.adminType === "PRIMARY";
    }

    // Default: only current admin's products.
    const filter: BillingProductFilter = { isActive: true };

    // Only PRIMARY Admin can access products of all owners,
    // and only through the distributor sales purpose.
    if (!isDistributorSales || !isPrimaryAdmin) {
      filter.ownerId = new mongoose.Types.ObjectId(admin.id);
    }

    // Normal billing screens remain business-profile scoped.
    // Distributor sales can select products from other owners.
    if (businessProfileId && !isDistributorSales) {
      if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
        return respond(false, "Invalid business profile ID.", null, 400);
      }
      filter.businessProfileId = new mongoose.Types.ObjectId(businessProfileId);
    }

    // Keep filter-option queries scoped to the authenticated owner's active
    // catalogue, not to the current search/filter selection.
    const scopeFilter: BillingProductFilter = { ...filter };
    const includeFilterOptions = params.get("includeFilterOptions") === "true";

    const selectedBrand = (params.get("brand") || "").trim();
    const selectedCategory = (params.get("category") || "").trim();
    const selectedProductType = (params.get("productType") || "").toUpperCase();
    const selectedTaxType = (params.get("taxType") || "").toUpperCase();
    const selectedGstRate = params.get("gstRate");
    const selectedStockStatus = (params.get("stockStatus") || "").toUpperCase();

    if (selectedBrand) {
      filter.brand = { $regex: `^${escapeRegex(selectedBrand)}$`, $options: "i" };
    }
    if (selectedCategory) {
      filter.category = { $regex: `^${escapeRegex(selectedCategory)}$`, $options: "i" };
    }
    if (selectedProductType === "GOODS" || selectedProductType === "SERVICE") {
      filter.productType = selectedProductType;
    }
    if (selectedTaxType === "INCLUSIVE" || selectedTaxType === "EXCLUSIVE") {
      filter.taxType = selectedTaxType;
    }
    if (selectedGstRate) {
      const parsedGstRate = Number(selectedGstRate);
      if (GST_RATES.includes(parsedGstRate)) filter.gstRate = parsedGstRate;
    }
    if (selectedStockStatus === "IN_STOCK") {
      filter.currentStock = { $gt: 0 };
    } else if (selectedStockStatus === "OUT_OF_STOCK") {
      filter.currentStock = { $eq: 0 };
    } else if (selectedStockStatus === "LOW_STOCK") {
      filter.$expr = {
        $and: [
          { $gt: ["$minimumStockLevel", 0] },
          { $lte: ["$currentStock", "$minimumStockLevel"] },
        ],
      };
    }

    const filterOptionsPromise = includeFilterOptions
      ? Promise.all([
          BillingProduct.distinct("brand", scopeFilter as never),
          BillingProduct.distinct("category", scopeFilter as never),
          BillingProduct.distinct("gstRate", scopeFilter as never),
        ]).then(([brands, categories, gstRates]) => ({
          brands: (brands as unknown[])
            .map((value) => String(value ?? "").trim())
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })),
          categories: (categories as unknown[])
            .map((value) => String(value ?? "").trim())
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })),
          gstRates: (gstRates as unknown[])
            .map((value) => Number(value))
            .filter((value) => Number.isFinite(value))
            .sort((a, b) => a - b),
        }))
      : Promise.resolve(undefined);

    if (searchKeywords.length > 0) {
      const searchConditions: BillingProductSearchCondition[] = [];

      // Fetch candidates matching at least one keyword. Ranking below makes
      // products matching all words in the title/phrase appear first.
      for (const keyword of searchKeywords) {
        const textMatch: RegexSearchCondition = {
          $regex: escapeRegex(keyword),
          $options: "i",
        };

        searchConditions.push(
          { name: textMatch },
          { brand: textMatch },
          { sku: textMatch },
          { barcode: textMatch },
          { hsnSacCode: textMatch },
          { category: textMatch },
          { size: textMatch },
          { tags: textMatch },
          { manufacturer: textMatch },
          { description: textMatch },
          { unit: textMatch }
        );

        const numericValue = getNumericSearchValue(keyword);
        if (numericValue !== null) {
          const priceMatch = {
            $gte: Math.max(0, numericValue - 0.005),
            $lt: numericValue + 0.005,
          };
          searchConditions.push(
            { sellingPrice: priceMatch },
            { mrp: priceMatch },
            { purchasePrice: priceMatch }
          );
        }
      }

      // Support a full MongoDB product ID.
      const compactSearch = rawSearch.normalize("NFKC").trim();
      if (/^[a-fA-F0-9]{24}$/.test(compactSearch)) {
        searchConditions.push({
          _id: new mongoose.Types.ObjectId(compactSearch),
        });
      }

      filter.$or = searchConditions;
    }

    if (searchKeywords.length > 0) {
      const candidates = await BillingProduct.find(filter as never)
        .sort({ createdAt: -1 })
        .lean();

      const ranked = candidates
        .map((product) => {
          const searchableProduct = product as unknown as BillingProductSearchRecord;
          return {
            product,
            score: scoreBillingProduct(
              searchableProduct,
              searchKeywords,
              normalizedPhrase
            ),
            createdAt: getTimestamp(searchableProduct.createdAt),
          };
        })
        .sort((left, right) => {
          if (right.score !== left.score) return right.score - left.score;
          return right.createdAt - left.createdAt;
        });

      const total = ranked.length;
      const products = ranked
        .slice((page - 1) * limit, page * limit)
        .map((item) => item.product);
      const filterOptions = await filterOptionsPromise;

      return respond(true, "Billing products fetched successfully.", {
        products,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        ...(filterOptions ? { filters: filterOptions } : {}),
      });
    }

    // Empty search retains efficient database pagination.
    const [products, total, filterOptions] = await Promise.all([
      BillingProduct.find(filter as never)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      BillingProduct.countDocuments(filter as never),
      filterOptionsPromise,
    ]);

    return respond(true, "Billing products fetched successfully.", {
      products,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      ...(filterOptions ? { filters: filterOptions } : {}),
    });
  } catch (error) {
    console.error("[BILLING PRODUCTS GET]", error);
    return respond(false, "Unable to fetch billing products.", null, 500);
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

    const body: unknown = await request.json();

    if (!isPlainRecord(body)) {
      return respond(false, "Invalid product payload.", null, 400);
    }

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

    let createdProduct: unknown = null;

    await session.withTransaction(async () => {
      // Normalize brand using an existing brand name
      // within the same owner and business profile.
      const canonicalBrand = await resolveCanonicalBrand({
        brand: payload.brand,
        ownerId: admin.id,
        businessProfileId: payload.businessProfileId,
        session,
      });
    
      const [product] = await BillingProduct.create(
        [
          {
            ...payload,
            brand: canonicalBrand,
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
  } catch (error: unknown) {
    const errorRecord = isPlainRecord(error) ? error : {};
    const errorName = error instanceof Error ? error.name : errorRecord.name;
    const errorMessage =
      error instanceof Error
        ? error.message
        : typeof errorRecord.message === "string"
          ? errorRecord.message
          : "";

    if (errorRecord.code === 11000) {
      return respond(false, "This SKU already exists.", null, 409);
    }

    if (errorName === "ValidationError") {
      return respond(false, errorMessage, null, 400);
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
