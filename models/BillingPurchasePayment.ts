
import mongoose, { Schema, Model } from "mongoose";

export interface IBillingPurchasePayment {
  ownerId: mongoose.Types.ObjectId;
  businessProfileId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  purchaseId: mongoose.Types.ObjectId;

  paymentNumber: string;
  amount: number;
  paymentDate: Date;
  paymentMode: "CASH" | "UPI" | "BANK" | "CHEQUE" | "OTHER";

  transactionReference?: string;
  notes?: string;
  isCancelled: boolean;
  cancellationReason?: string;
}

const BillingPurchasePaymentSchema =
  new Schema<IBillingPurchasePayment>(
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
      },
      supplierId: {
        type: Schema.Types.ObjectId,
        ref: "BillingSupplier",
        required: true,
      },
      purchaseId: {
        type: Schema.Types.ObjectId,
        ref: "BillingPurchase",
        required: true,
      },
      paymentNumber: {
        type: String,
        required: true,
        trim: true,
      },
      amount: {
        type: Number,
        required: true,
        min: 0.01,
      },
      paymentDate: {
        type: Date,
        default: Date.now,
      },
      paymentMode: {
        type: String,
        enum: ["CASH", "UPI", "BANK", "CHEQUE", "OTHER"],
        required: true,
      },
      transactionReference: {
        type: String,
        trim: true,
      },
      notes: {
        type: String,
        trim: true,
      },
      isCancelled: {
        type: Boolean,
        default: false,
      },
      cancellationReason: {
        type: String,
        trim: true,
      },
    },
    { timestamps: true }
  );

BillingPurchasePaymentSchema.index(
  { ownerId: 1, businessProfileId: 1, paymentNumber: 1 },
  { unique: true }
);

BillingPurchasePaymentSchema.index({
  ownerId: 1,
  supplierId: 1,
  paymentDate: -1,
});

const BillingPurchasePayment: Model<IBillingPurchasePayment> =
  mongoose.models.BillingPurchasePayment ||
  mongoose.model<IBillingPurchasePayment>(
    "BillingPurchasePayment",
    BillingPurchasePaymentSchema
  );

export default BillingPurchasePayment;
