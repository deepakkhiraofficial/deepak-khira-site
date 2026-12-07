
import mongoose from "mongoose";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// ============================================================
// CONFIGURATION
// ============================================================

const OWNER_ID = "6a7e9e9ab92de9e97438a2d9";

const BUSINESS_PROFILE_ID = "6b0857c66c445d979531951d";

// Default = DRY RUN.
// Actual database update requires --apply.
const APPLY_CHANGES = process.argv.includes("--apply");

// ============================================================
// ENVIRONMENT CONFIGURATION
// ============================================================

function loadEnvironment(): void {
  const localEnvPath = resolve(process.cwd(), ".env.local");
  const envPath = resolve(process.cwd(), ".env");

  // Load .env.local first (Next.js local environment).
  if (existsSync(localEnvPath)) {
    process.loadEnvFile(localEnvPath);
    console.log("Environment loaded: .env.local");
  }

  // Load .env only for variables not already defined.
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
    console.log("Environment loaded: .env");
  }

  if (!process.env.MONGO_URI) {
    throw new Error(
      "MONGO_URI is missing. Please check your .env.local file."
    );
  }
}

// ============================================================
// BRAND MAPPING — VERIFIED 17 PRODUCTS
// ============================================================

type BrandAssignment = {
  productId: string;
  sku: string;
  brand: string;
};

const BRAND_ASSIGNMENTS: BrandAssignment[] = [
  // LABOLIA BEAUTE — 5 PRODUCTS

  {
    productId: "6b0865d66988cfb7b7b5a8d6",
    sku: "KHIRA-LB-GLCRIN-110ML",
    brand: "LABOLIA BEAUTE",
  },
  {
    productId: "6b0c3bd7c72e8d2eb5b00190",
    sku: "KHIRA-LB-GLYSRIN-110ML",
    brand: "LABOLIA BEAUTE",
  },
  {
    productId: "6b0c3e17c72e8d2eb5b00191",
    sku: "KHIRA-LB-ADYCC-25GM",
    brand: "LABOLIA BEAUTE",
  },
  {
    productId: "6b0c3fa1bd701a158ca36610",
    sku: "KHIRA-LB-BOROLB-19GM",
    brand: "LABOLIA BEAUTE",
  },
  {
    productId: "6b0c41310727ba3efecc4628",
    sku: "KHIRA-LB-SBMC-50GM",
    brand: "LABOLIA BEAUTE",
  },

  // AYUR HERBALS — 1 PRODUCT

  {
    productId: "6b0c3a2f024322084cc9514e",
    sku: "KHIRA-AHCC-200ML",
    brand: "AYUR HERBALS",
  },

  // NATURE'S ESSENCE — 11 PRODUCTS

  {
    productId: "6b10eb892804416ac5155844",
    sku: "KHIRA-NE-GFK-75GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b10ecd62804416ac5155845",
    sku: "KHIRA-NE-D-TAN-B-8G-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b110f485313df8be5570211",
    sku: "KHIRA-NE-HRC-50GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b14df4b567176a34a113035",
    sku: "KHIRA-NE-GFK-60GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b14e085567176a34a113037",
    sku: "KHIRA-NE-DFK-60GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b14e16d567176a34a113039",
    sku: "KHIRA-NE-GFK-21GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b14e1c6567176a34a11303b",
    sku: "KHIRA-NE-DFK-21GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b14e9da567176a34a11304d",
    sku: "KHIRA-NE-DETAN-POUCH-10GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b1605824b8d907741f95282",
    sku: "KHIRA-NE-PS-12ML-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b1606404b8d907741f95284",
    sku: "KHIRA-NE-ALOVRAGEL-50GM-P01",
    brand: "NATURE'S ESSENCE",
  },
  {
    productId: "6b1606bb4b8d907741f95286",
    sku: "KHIRA-NE-ALOVRAGEL-100G-P01",
    brand: "NATURE'S ESSENCE",
  },
];

// ============================================================
// MAIN FUNCTION
// ============================================================

async function backfillProductBrands(): Promise<void> {
  let databaseConnected = false;

  try {
    console.log("\n======================================");
    console.log("       PRODUCT BRAND BACKFILL");
    console.log("======================================\n");

    console.log("Mode:", APPLY_CHANGES ? "APPLY" : "DRY RUN");
    console.log("Total assignments:", BRAND_ASSIGNMENTS.length);

    if (BRAND_ASSIGNMENTS.length !== 17) {
      throw new Error("Expected exactly 17 brand assignments.");
    }

    const uniqueIds = new Set(
      BRAND_ASSIGNMENTS.map((item) => item.productId)
    );

    if (uniqueIds.size !== BRAND_ASSIGNMENTS.length) {
      throw new Error("Duplicate Product IDs found in mapping.");
    }

    // --------------------------------------------------------
    // LOAD ENVIRONMENT BEFORE IMPORTING DATABASE MODULE
    // --------------------------------------------------------

    loadEnvironment();

    // Dynamic imports prevent lib/db.ts from executing
    // before MONGO_URI has been loaded.
    const [{ default: connectDB }, { default: BillingProduct }] =
      await Promise.all([
        import("../lib/db"),
        import("../models/BillingProduct"),
      ]);

    await connectDB();
    databaseConnected = true;

    console.log("\nMongoDB connected successfully.");

    const ownerObjectId = new mongoose.Types.ObjectId(OWNER_ID);

    const businessObjectId = new mongoose.Types.ObjectId(
      BUSINESS_PROFILE_ID
    );

    // --------------------------------------------------------
    // FETCH REQUIRED PRODUCTS
    // --------------------------------------------------------

    const products = await BillingProduct.find({
      _id: {
        $in: BRAND_ASSIGNMENTS.map(
          (item) => new mongoose.Types.ObjectId(item.productId)
        ),
      },
    })
      .select("_id sku ownerId businessProfileId isActive brand")
      .lean();

    const productMap = new Map(
      products.map((product) => [
        product._id.toString(),
        product,
      ])
    );

    const pendingUpdates: BrandAssignment[] = [];
    const alreadyCorrect: BrandAssignment[] = [];

    // --------------------------------------------------------
    // PREFLIGHT VALIDATION
    // --------------------------------------------------------

    console.log("\nChecking all Product records...\n");

    for (const assignment of BRAND_ASSIGNMENTS) {
      const product = productMap.get(assignment.productId);

      if (!product) {
        throw new Error(
          `Product not found: ${assignment.productId}`
        );
      }

      if (product.sku !== assignment.sku) {
        throw new Error(
          `SKU mismatch for Product ${assignment.productId}`
        );
      }

      if (
        product.ownerId.toString() !== OWNER_ID ||
        product.businessProfileId.toString() !== BUSINESS_PROFILE_ID
      ) {
        throw new Error(
          `Ownership mismatch for SKU: ${assignment.sku}`
        );
      }

      if (product.isActive !== true) {
        throw new Error(
          `Inactive Product found: ${assignment.sku}`
        );
      }

      const existingBrand =
        typeof product.brand === "string"
          ? product.brand.trim()
          : "";

      if (existingBrand) {
        if (
          existingBrand.toLowerCase() !==
          assignment.brand.toLowerCase()
        ) {
          throw new Error(
            `Existing Brand conflict for SKU: ${assignment.sku}. ` +
            `Existing: ${existingBrand}, Expected: ${assignment.brand}`
          );
        }

        alreadyCorrect.push(assignment);

        console.log(
          `SKIP: ${assignment.sku} — already correct`
        );

        continue;
      }

      pendingUpdates.push(assignment);

      console.log(
        `READY: ${assignment.sku} => ${assignment.brand}`
      );
    }

    console.log("\n--------------------------------------");
    console.log("Preflight validation successful.");
    console.log("Already correct:", alreadyCorrect.length);
    console.log("Pending updates:", pendingUpdates.length);
    console.log("--------------------------------------\n");

    // --------------------------------------------------------
    // DRY RUN
    // --------------------------------------------------------

    if (!APPLY_CHANGES) {
      console.log("DRY RUN COMPLETED.");
      console.log("No database records were modified.");

      console.log(
        "\nRun with --apply to perform the actual update."
      );

      return;
    }

    // --------------------------------------------------------
    // SAFE BULK UPDATE
    // --------------------------------------------------------

    if (pendingUpdates.length === 0) {
      console.log("All Products already have correct Brands.");
      return;
    }

    console.log("Applying Brand updates...\n");

    const operations = pendingUpdates.map((item) => ({
      updateOne: {
        filter: {
          _id: new mongoose.Types.ObjectId(item.productId),
          sku: item.sku,
          ownerId: ownerObjectId,
          businessProfileId: businessObjectId,
          isActive: true,

          // Never overwrite an existing Brand.
          brand: { $in: [null, ""] },
        },
        update: {
          $set: {
            brand: item.brand,
          },
        },
      },
    }));

    const result = await BillingProduct.bulkWrite(
      operations,
      { ordered: true }
    );

    console.log("Matched:", result.matchedCount);
    console.log("Modified:", result.modifiedCount);

    if (result.matchedCount !== pendingUpdates.length) {
      throw new Error(
        "Some products were not matched during bulk update. " +
        "Please inspect the database before retrying."
      );
    }

    // --------------------------------------------------------
    // POST-UPDATE VERIFICATION
    // --------------------------------------------------------

    const verifiedProducts = await BillingProduct.find({
      _id: {
        $in: BRAND_ASSIGNMENTS.map(
          (item) => new mongoose.Types.ObjectId(item.productId)
        ),
      },
      ownerId: ownerObjectId,
      businessProfileId: businessObjectId,
    })
      .select("_id sku brand")
      .lean();

    const verifiedMap = new Map(
      verifiedProducts.map((product) => [
        product._id.toString(),
        product,
      ])
    );

    for (const assignment of BRAND_ASSIGNMENTS) {
      const product = verifiedMap.get(assignment.productId);

      if (
        !product ||
        product.sku !== assignment.sku ||
        product.brand !== assignment.brand
      ) {
        throw new Error(
          `Post-update verification failed: ${assignment.sku}`
        );
      }
    }

    // --------------------------------------------------------
    // BRAND COUNTS
    // --------------------------------------------------------

    const brandCounts = await BillingProduct.aggregate([
      {
        $match: {
          _id: {
            $in: BRAND_ASSIGNMENTS.map(
              (item) => new mongoose.Types.ObjectId(item.productId)
            ),
          },
          ownerId: ownerObjectId,
          businessProfileId: businessObjectId,
          isActive: true,
        },
      },
      {
        $group: {
          _id: "$brand",
          count: { $sum: 1 },
        },
      },
      {
        $sort: {
          _id: 1,
        },
      },
    ]);

    console.log("\n======================================");
    console.log("       VERIFICATION SUCCESSFUL");
    console.log("======================================");

    console.table(
      brandCounts.map((item) => ({
        Brand: item._id,
        Products: item.count,
      }))
    );

    console.log("Verified Products:", verifiedProducts.length);
    console.log("Modified Products:", result.modifiedCount);
    console.log("\nBrand backfill completed successfully.");
  } finally {
    if (databaseConnected) {
      await mongoose.disconnect();
      console.log("\nMongoDB connection closed.");
    }
  }
}

// ============================================================
// EXECUTION
// ============================================================

backfillProductBrands().catch((error: unknown) => {
  console.error(
    "\nBRAND BACKFILL FAILED:",
    error instanceof Error ? error.message : error
  );

  process.exitCode = 1;
});
