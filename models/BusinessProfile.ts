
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

    registrationType: {
      type: String,
      enum: ["REGULAR", "COMPOSITION", "UNREGISTERED"],
      default: "REGULAR",
      required: true,
    },

    gstin: {
      type: String,
      uppercase: true,
      trim: true,
      default: "",
      validate: {
        validator: function (value: string) {
          if (this.registrationType === "UNREGISTERED") {
            return !value;
          }
          return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value);
        },
        message: "Invalid GSTIN format",
      },
    },

    pan: {
      type: String,
      uppercase: true,
      trim: true,
      default: "",
      validate: {
        validator: (value: string) =>
          !value || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(value),
        message: "Invalid PAN format",
      },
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

    website: {
      type: String,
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
      ifsc: {
        type: String,
        default: "",
        uppercase: true,
        validate: {
          validator: (value: string) =>
            !value || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value),
          message: "Invalid IFSC format",
        },
      },
      branch: { type: String, default: "" },
      upiId: {
        type: String,
        trim: true,
        lowercase: true,
        default: "",
      },
    },

    invoiceSettings: {
      prefix: { type: String, default: "INV" },
      terms: { type: String, default: "" },
      footer: {
        type: String,
        default: "Thank you for your business!",
      },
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

// One GSTIN can belong to only one profile per owner.
// Empty GSTIN is excluded for unregistered profiles.
BusinessProfileSchema.index(
  { ownerId: 1, gstin: 1 },
  {
    unique: true,
    partialFilterExpression: { gstin: { $type: "string", $gt: "" } },
  }
);

const BusinessProfile =
  models.BusinessProfile ||
  model("BusinessProfile", BusinessProfileSchema);

export default BusinessProfile;
