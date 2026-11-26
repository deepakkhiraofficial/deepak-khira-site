
import mongoose, { Schema, models, model } from "mongoose";

const BusinessProfileSchema = new Schema(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    legalName: {
      type: String,
      required: true,
      trim: true,
    },

    tradeName: {
      type: String,
      trim: true,
      default: "",
    },

    gstin: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
    },

    pan: {
      type: String,
      uppercase: true,
      trim: true,
      default: "",
    },

    businessType: {
      type: String,
      enum: ["PROPRIETORSHIP", "PARTNERSHIP", "COMPANY", "OTHER"],
      default: "PROPRIETORSHIP",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },

    address: {
      type: String,
      required: true,
      trim: true,
    },

    city: {
      type: String,
      required: true,
      trim: true,
    },

    district: {
      type: String,
      trim: true,
      default: "",
    },

    state: {
      type: String,
      required: true,
      trim: true,
    },

    stateCode: {
      type: String,
      required: true,
      match: /^[0-9]{2}$/,
    },

    pincode: {
      type: String,
      required: true,
      match: /^[1-9][0-9]{5}$/,
    },

    country: {
      type: String,
      default: "India",
    },

    bankDetails: {
      bankName: { type: String, default: "" },
      accountHolder: { type: String, default: "" },
      accountNumber: { type: String, default: "" },
      ifsc: { type: String, default: "" },
      branch: { type: String, default: "" },
    },

    invoiceSettings: {
      prefix: { type: String, default: "INV" },
      terms: { type: String, default: "" },
      footer: { type: String, default: "Thank you for your business!" },
      showBankDetails: { type: Boolean, default: true },
    },

    isDefault: {
      type: Boolean,
      default: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

BusinessProfileSchema.index(
  { ownerId: 1, gstin: 1 },
  { unique: true }
);

const BusinessProfile =
  models.BusinessProfile ||
  model("BusinessProfile", BusinessProfileSchema);

export default BusinessProfile;
