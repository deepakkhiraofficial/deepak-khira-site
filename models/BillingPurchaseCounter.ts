
import { Schema, models, model } from "mongoose";

const BillingPurchaseCounterSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    businessProfileId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      required: true,
    },

    financialYear: {
      type: String,
      required: true,
    },

    sequence: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

BillingPurchaseCounterSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    financialYear: 1,
  },
  { unique: true }
);

const BillingPurchaseCounter =
  models.BillingPurchaseCounter ||
  model("BillingPurchaseCounter", BillingPurchaseCounterSchema);

export default BillingPurchaseCounter;
