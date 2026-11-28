
import mongoose, { Schema, models, model } from "mongoose";

const BillingInvoiceCounterSchema = new Schema(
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
    year: {
      type: Number,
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

BillingInvoiceCounterSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    year: 1,
  },
  {
    unique: true,
    name: "unique_invoice_counter_per_business_year",
  }
);

const BillingInvoiceCounter =
  models.BillingInvoiceCounter ||
  model("BillingInvoiceCounter", BillingInvoiceCounterSchema);

export default BillingInvoiceCounter;
