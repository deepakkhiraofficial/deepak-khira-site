
import mongoose, { Schema, Model } from "mongoose";

export interface IBillingPurchasePaymentCounter {
  ownerId: mongoose.Types.ObjectId;
  businessProfileId: mongoose.Types.ObjectId;
  financialYear: string;
  sequence: number;
}

const BillingPurchasePaymentCounterSchema =
  new Schema<IBillingPurchasePaymentCounter>(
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
      },
    },
    { timestamps: true }
  );

BillingPurchasePaymentCounterSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    financialYear: 1,
  },
  { unique: true }
);

const BillingPurchasePaymentCounter: Model<IBillingPurchasePaymentCounter> =
  mongoose.models.BillingPurchasePaymentCounter ||
  mongoose.model<IBillingPurchasePaymentCounter>(
    "BillingPurchasePaymentCounter",
    BillingPurchasePaymentCounterSchema
  );

export default BillingPurchasePaymentCounter;
