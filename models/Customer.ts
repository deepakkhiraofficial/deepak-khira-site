
import mongoose, { Schema, models, model } from "mongoose";

const AddressSchema = new Schema(
  {
    addressLine1: { type: String, trim: true, default: "", maxlength: 200 },
    addressLine2: { type: String, trim: true, default: "", maxlength: 200 },
    city: { type: String, trim: true, default: "", maxlength: 100 },
    district: { type: String, trim: true, default: "", maxlength: 100 },
    state: { type: String, trim: true, default: "", maxlength: 100 },

    stateCode: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: (value: string) => !value || /^[0-9]{2}$/.test(value),
        message: "State code must be exactly 2 digits",
      },
    },

    pincode: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator: (value: string) => !value || /^[0-9]{6}$/.test(value),
        message: "Pincode must be exactly 6 digits",
      },
    },

    country: { type: String, trim: true, default: "India", maxlength: 100 },
  },
  { _id: false }
);

const CustomerSchema = new Schema(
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
      required: [true, "Customer name is required"],
      trim: true,
      minlength: [2, "Customer name must be at least 2 characters"],
      maxlength: [150, "Customer name cannot exceed 150 characters"],
    },

    customerCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      maxlength: 30,
    },

    customerType: {
      type: String,
      enum: ["RETAIL", "WHOLESALE", "DISTRIBUTOR", "OTHER"],
      default: "RETAIL",
    },

    gstRegistrationType: {
      type: String,
      enum: [
        "REGISTERED",
        "UNREGISTERED",
        "COMPOSITION",
        "SEZ",
        "CONSUMER",
        "OTHER",
      ],
      default: "UNREGISTERED",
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

    phone: {
      type: String,
      trim: true,
      default: "",
      maxlength: 20,
      validate: {
        validator: (value: string) =>
          !value || /^\+?[0-9\s()-]{7,20}$/.test(value),
        message: "Invalid phone number",
      },
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
      maxlength: 150,
      validate: {
        validator: (value: string) =>
          !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
        message: "Invalid email address",
      },
    },

    billingAddress: {
      type: AddressSchema,
      default: () => ({}),
    },

    shippingAddress: {
      type: AddressSchema,
      default: () => ({}),
    },

    sameAsBillingAddress: {
      type: Boolean,
      default: true,
    },

    creditLimit: {
      type: Number,
      min: [0, "Credit limit cannot be negative"],
      default: 0,
    },

    openingBalance: {
      type: Number,
      default: 0,
    },

    notes: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

// Unique customer code per owner and business.
// Blank customer codes are excluded from this unique index.
CustomerSchema.index(
  { ownerId: 1, businessProfileId: 1, customerCode: 1 },
  {
    unique: true,
    partialFilterExpression: {
      customerCode: { $gt: "" },
    },
    name: "unique_customer_code_per_business",
  }
);

CustomerSchema.index({
  ownerId: 1,
  name: "text",
  phone: "text",
});

const Customer =
  models.Customer || model("Customer", CustomerSchema);

export default Customer;
