
import { Schema, models, model } from "mongoose";

const BillingPurchaseReturnCounterSchema = new Schema(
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

BillingPurchaseReturnCounterSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    financialYear: 1,
  },
  { unique: true }
);

const BillingPurchaseReturnCounter =
  models.BillingPurchaseReturnCounter ||
  model(
    "BillingPurchaseReturnCounter",
    BillingPurchaseReturnCounterSchema
  );

export default BillingPurchaseReturnCounter;
