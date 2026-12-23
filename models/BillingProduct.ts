
import mongoose from "mongoose";

const { Schema, models, model } = mongoose;

const BillingProductSchema = new Schema(
  {
    // BUSINESS OWNERSHIP
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    businessProfileId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
      index: true,
    },

    // BASIC PRODUCT DETAILS
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    brand: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100,
    },

    sku: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      maxlength: 100,
    },

    barcode: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },

    productType: {
      type: String,
      enum: ["GOODS", "SERVICE"],
      default: "GOODS",
      required: true,
    },

    category: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100,
    },

    // PRODUCT SPECIFICATIONS
    size: {
      type: String,
      trim: true,
      default: "",
      maxlength: 100,
    },

    unit: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      default: "PCS",
      maxlength: 20,
    },

    hsnSacCode: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },

    manufacturer: {
      type: String,
      trim: true,
      default: "",
      maxlength: 150,
    },

    countryOfOrigin: {
      type: String,
      trim: true,
      default: "India",
      maxlength: 100,
    },

    // GST & TAX
    gstRate: {
      type: Number,
      required: true,
      enum: [0, 0.1, 0.25, 3, 5, 12, 18, 28],
      default: 18,
    },

    taxType: {
      type: String,
      enum: ["EXCLUSIVE", "INCLUSIVE"],
      default: "EXCLUSIVE",
      required: true,
    },

    // PRODUCT PRICING
    mrp: {
      type: Number,
      min: 0,
      default: 0,
    },

    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    // INVENTORY MANAGEMENT
    openingStock: {
      type: Number,
      min: 0,
      default: 0,
    },

    currentStock: {
      type: Number,
      min: 0,
      default: 0,
    },

    minimumStockLevel: {
      type: Number,
      min: 0,
      default: 0,
    },

    lowStockAlertEnabled: {
      type: Boolean,
      default: true,
    },

    // PRODUCT ORGANIZATION
    tags: {
      type: [String],
      default: [],
    },

    // STATUS
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

        // INTERNAL PRODUCT IDENTITY COORDINATION
        identityRevision: {
          type: Number,
          default: 0,
          select: false,
        },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// UNIQUE SKU PER BUSINESS
BillingProductSchema.index(
  { ownerId: 1, businessProfileId: 1, sku: 1 },
  {
    unique: true,
    partialFilterExpression: {
      sku: { $type: "string", $gt: "" },
    },
    name: "unique_product_sku_per_business",
  }
);

// BARCODE LOOKUP
BillingProductSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  barcode: 1,
});

// BRAND-WISE STOCK LOOKUP
BillingProductSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  brand: 1,
  isActive: 1,
});

// CATEGORY-WISE PRODUCT LOOKUP
BillingProductSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  category: 1,
  isActive: 1,
});

// LOW STOCK LOOKUP
BillingProductSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  currentStock: 1,
  minimumStockLevel: 1,
  isActive: 1,
});

const BillingProduct =
  models.BillingProduct ||
  model("BillingProduct", BillingProductSchema);

export default BillingProduct;
