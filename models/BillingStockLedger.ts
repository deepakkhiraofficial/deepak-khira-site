
import { Schema, models, model } from "mongoose";

const BillingStockLedgerSchema = new Schema(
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

    productId: {
      type: Schema.Types.ObjectId,
      ref: "BillingProduct",
      required: true,
      index: true,
    },

    movementType: {
      type: String,
      enum: [
        "OPENING",
        "PURCHASE",
        "SALE",
        "PURCHASE_RETURN",
        "SALE_RETURN",
        "ADJUSTMENT_IN",
        "ADJUSTMENT_OUT",
      ],
      required: true,
    },

    referenceModel: {
      type: String,
      enum: [
        "BillingPurchase",
        "BillingInvoice",
        "BillingPurchaseReturn",
        "BillingCreditNote",
        "MANUAL",
      ],
      required: true,
    },

    referenceId: {
      type: Schema.Types.ObjectId,
      default: null,
    },

    referenceNumber: {
      type: String,
      default: "",
      trim: true,
    },

    quantityIn: {
      type: Number,
      default: 0,
      min: 0,
    },

    quantityOut: {
      type: Number,
      default: 0,
      min: 0,
    },

    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },

    unit: {
      type: String,
      default: "PCS",
      trim: true,
    },

    movementDate: {
      type: Date,
      default: Date.now,
      index: true,
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate ledger entries for the same reference.
BillingStockLedgerSchema.index(
  {
    productId: 1,
    referenceModel: 1,
    referenceId: 1,
    movementType: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      referenceId: { $type: "objectId" },
    },
  }
);

// Optimized stock ledger queries.
BillingStockLedgerSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  productId: 1,
  movementDate: -1,
});

const BillingStockLedger =
  models.BillingStockLedger ||
  model("BillingStockLedger", BillingStockLedgerSchema);

export default BillingStockLedger;
