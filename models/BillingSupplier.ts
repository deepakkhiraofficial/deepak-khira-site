
import mongoose, { Schema, Document, Model } from "mongoose";

export interface IBillingSupplier extends Document {
  ownerId: mongoose.Types.ObjectId;
  businessProfileId: mongoose.Types.ObjectId;

  supplierType: "REGISTERED" | "UNREGISTERED";
  supplierName: string;
  companyName?: string;
  gstin?: string;

  phone?: string;
  email?: string;

  billingAddress?: string;
  shippingAddress?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;

  openingBalance: number;
  balanceType: "PAYABLE" | "ADVANCE";

  notes?: string;
  isActive: boolean;

  createdAt: Date;
  updatedAt: Date;
}

const BillingSupplierSchema = new Schema<IBillingSupplier>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },

    businessProfileId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "BusinessProfile",
    },

    supplierType: {
      type: String,
      enum: ["REGISTERED", "UNREGISTERED"],
      default: "UNREGISTERED",
    },

    supplierName: {
      type: String,
      required: true,
      trim: true,
    },

    companyName: {
      type: String,
      trim: true,
    },

    gstin: {
      type: String,
      uppercase: true,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
    },

    billingAddress: {
      type: String,
      trim: true,
    },

    shippingAddress: {
      type: String,
      trim: true,
    },

    city: {
      type: String,
      trim: true,
    },

    state: {
      type: String,
      trim: true,
    },

    stateCode: {
      type: String,
      trim: true,
    },

    pincode: {
      type: String,
      trim: true,
    },

    openingBalance: {
      type: Number,
      default: 0,
      min: 0,
    },

    balanceType: {
      type: String,
      enum: ["PAYABLE", "ADVANCE"],
      default: "PAYABLE",
    },

    notes: {
      type: String,
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

BillingSupplierSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  isActive: 1,
});

const BillingSupplier: Model<IBillingSupplier> =
  mongoose.models.BillingSupplier ||
  mongoose.model<IBillingSupplier>(
    "BillingSupplier",
    BillingSupplierSchema
  );

export default BillingSupplier;
