
import mongoose, { Schema, models, model } from "mongoose";

const BillingProductSchema = new Schema(
  {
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

    name: {
      type: String,
      required: true,
      trim: true,
    },

    sku: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    productType: {
      type: String,
      enum: ["GOODS", "SERVICE"],
      default: "GOODS",
    },

    hsnSacCode: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      trim: true,
      default: "",
    },

    unit: {
      type: String,
      required: true,
      trim: true,
      default: "PCS",
    },

    gstRate: {
      type: Number,
      required: true,
      enum: [0, 0.1, 0.25, 3, 5, 12, 18, 28],
      default: 18,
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

    taxType: {
      type: String,
      enum: ["EXCLUSIVE", "INCLUSIVE"],
      default: "EXCLUSIVE",
    },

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
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

BillingProductSchema.index(
  { ownerId: 1, businessProfileId: 1, sku: 1 },
  {
    unique: true,
    partialFilterExpression: { sku: { $type: "string", $gt: "" } },
  }
);

// Only active products must have unique SKUs.
// Inactive (soft-deleted) products can reuse their SKU.

const BillingProduct =
  models.BillingProduct ||
  model("BillingProduct", BillingProductSchema);

export default BillingProduct;
