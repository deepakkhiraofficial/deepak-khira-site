
import { Schema, models, model } from "mongoose";

const InvoicePaymentSchema = new Schema(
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

    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "Invoice",
      required: true,
      index: true,
    },

    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
    },

    receiptNumber: {
      type: String,
      trim: true,
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    paymentMethod: {
      type: String,
      enum: [
        "CASH",
        "UPI",
        "BANK_TRANSFER",
        "CARD",
        "CHEQUE",
        "RAZORPAY",
        "OTHER",
      ],
      required: true,
    },

    transactionReference: {
      type: String,
      default: "",
      trim: true,
    },

    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    paymentStatus: {
      type: String,
      enum: ["SUCCESS", "PENDING", "FAILED", "REFUNDED"],
      default: "SUCCESS",
      index: true,
    },

    notes: {
      type: String,
      default: "",
    },

    receivedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

InvoicePaymentSchema.index(
  { businessProfileId: 1, receiptNumber: 1 },
  { unique: true }
);

InvoicePaymentSchema.index({
  invoiceId: 1,
  paymentDate: -1,
});

const InvoicePayment =
  models.InvoicePayment ||
  model("InvoicePayment", InvoicePaymentSchema);

export default InvoicePayment;
