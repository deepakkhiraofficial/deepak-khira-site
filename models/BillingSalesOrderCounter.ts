
import mongoose, { Schema, models, model } from "mongoose";

const BillingSalesOrderCounterSchema = new Schema(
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

BillingSalesOrderCounterSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    year: 1,
  },
  {
    unique: true,
    name: "unique_sales_order_counter_per_business_year",
  }
);

const BillingSalesOrderCounter =
  models.BillingSalesOrderCounter ||
  model("BillingSalesOrderCounter", BillingSalesOrderCounterSchema);

export default BillingSalesOrderCounter;
