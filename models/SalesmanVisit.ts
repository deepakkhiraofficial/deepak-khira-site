
import mongoose, { Schema, models, model } from "mongoose";

const SalesmanVisitSchema = new Schema(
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

    salesmanId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    customerId: {
      type: Schema.Types.ObjectId,
      ref: "BillingCustomer",
      required: true,
      index: true,
    },

    visitDate: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },

    checkInAt: {
      type: Date,
      required: true,
      default: Date.now,
    },

    checkOutAt: {
      type: Date,
      default: null,
    },

    purpose: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    outcome: {
      type: String,
      enum: [
        "ORDER_RECEIVED",
        "PAYMENT_COLLECTED",
        "FOLLOW_UP",
        "NO_ORDER",
        "CUSTOMER_UNAVAILABLE",
        "OTHER",
      ],
      default: "OTHER",
    },

    status: {
      type: String,
      enum: ["IN_PROGRESS", "COMPLETED", "CANCELLED"],
      default: "IN_PROGRESS",
      index: true,
    },

    location: {
      latitude: {
        type: Number,
        min: -90,
        max: 90,
        default: null,
      },
      longitude: {
        type: Number,
        min: -180,
        max: 180,
        default: null,
      },
      address: {
        type: String,
        trim: true,
        maxlength: 500,
        default: "",
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

SalesmanVisitSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  salesmanId: 1,
  visitDate: -1,
});

SalesmanVisitSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  customerId: 1,
  visitDate: -1,
});

const SalesmanVisit =
  models.SalesmanVisit ||
  model("SalesmanVisit", SalesmanVisitSchema);

export default SalesmanVisit;
