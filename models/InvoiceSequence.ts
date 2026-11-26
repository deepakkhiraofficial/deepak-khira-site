
import { Schema, models, model } from "mongoose";

const InvoiceSequenceSchema = new Schema(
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
      match: /^[0-9]{4}-[0-9]{2}$/,
    },

    series: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      default: "INV",
    },

    lastNumber: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
  },
  { timestamps: true }
);

InvoiceSequenceSchema.index(
  {
    businessProfileId: 1,
    financialYear: 1,
    series: 1,
  },
  { unique: true }
);

const InvoiceSequence =
  models.InvoiceSequence ||
  model("InvoiceSequence", InvoiceSequenceSchema);

export default InvoiceSequence;
