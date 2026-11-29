
import mongoose, { Schema, models, model } from "mongoose";

const BillingDebitNoteCounterSchema = new Schema(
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
      trim: true,
    },

    sequence: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

BillingDebitNoteCounterSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    financialYear: 1,
  },
  { unique: true }
);

const BillingDebitNoteCounter =
  models.BillingDebitNoteCounter ||
  model("BillingDebitNoteCounter", BillingDebitNoteCounterSchema);

export default BillingDebitNoteCounter;
