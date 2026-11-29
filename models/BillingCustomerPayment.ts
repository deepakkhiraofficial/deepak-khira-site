
import mongoose, { Schema, models, model } from "mongoose";

const PaymentAllocationSchema = new Schema(
  {
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "BillingInvoice",
      required: true,
    },

    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
  },
  { _id: true }
);

const BillingCustomerPaymentSchema = new Schema(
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

    customerId: {
      type: Schema.Types.ObjectId,
      ref: "BillingCustomer",
      required: true,
      index: true,
    },

    paymentNumber: {
      type: String,
      required: true,
      trim: true,
    },

    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    paymentMode: {
      type: String,
      enum: [
        "CASH",
        "BANK_TRANSFER",
        "UPI",
        "CHEQUE",
        "CARD",
        "OTHER",
      ],
      required: true,
    },

    transactionReference: {
      type: String,
      trim: true,
      default: "",
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    allocatedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    advanceAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    allocations: {
      type: [PaymentAllocationSchema],
      default: [],
    },

    status: {
      type: String,
      enum: ["POSTED", "CANCELLED"],
      default: "POSTED",
      index: true,
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },

    cancellationReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

BillingCustomerPaymentSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    paymentNumber: 1,
  },
  { unique: true }
);

BillingCustomerPaymentSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  customerId: 1,
  paymentDate: -1,
});

BillingCustomerPaymentSchema.index({
  ownerId: 1,
  customerId: 1,
  "allocations.invoiceId": 1,
});

const BillingCustomerPayment =
  models.BillingCustomerPayment ||
  model("BillingCustomerPayment", BillingCustomerPaymentSchema);

export default BillingCustomerPayment;
