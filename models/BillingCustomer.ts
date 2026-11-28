
import mongoose, { Schema, models, model } from "mongoose";

const AddressSchema = new Schema(
  {
    addressLine1: { type: String, trim: true, default: "" },
    addressLine2: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    district: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    stateCode: { type: String, trim: true, default: "" },
    pincode: { type: String, trim: true, default: "" },
    country: { type: String, trim: true, default: "India" },
  },
  { _id: false }
);

const BillingCustomerSchema = new Schema(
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

    customerType: {
      type: String,
      enum: ["REGISTERED", "UNREGISTERED"],
      default: "UNREGISTERED",
    },

    customerName: {
      type: String,
      required: true,
      trim: true,
    },

    businessName: {
      type: String,
      trim: true,
      default: "",
    },

    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      default: "",
      validate: {
        validator: (value: string) =>
          !value ||
          /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value),
        message: "Invalid GSTIN format.",
      },
    },

    phone: {
      type: String,
      trim: true,
      required: true,
    },

    alternatePhone: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    billingAddress: {
      type: AddressSchema,
      default: () => ({}),
    },

    shippingAddress: {
      type: AddressSchema,
      default: () => ({}),
    },

    sameAsBilling: {
      type: Boolean,
      default: true,
    },

    openingBalance: {
      type: Number,
      default: 0,
    },

    balanceType: {
      type: String,
      enum: ["RECEIVABLE", "PAYABLE"],
      default: "RECEIVABLE",
    },

    creditLimit: {
      type: Number,
      default: 0,
      min: 0,
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

BillingCustomerSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  customerName: 1,
});

BillingCustomerSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  phone: 1,
});

BillingCustomerSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  gstin: 1,
});

const BillingCustomer =
  models.BillingCustomer ||
  model("BillingCustomer", BillingCustomerSchema);

export default BillingCustomer;
