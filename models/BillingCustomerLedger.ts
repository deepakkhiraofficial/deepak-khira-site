
import mongoose, { Schema, models, model } from "mongoose";

const BillingCustomerLedgerSchema = new Schema(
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

    transactionType: {
      type: String,
      enum: [
        "OPENING_BALANCE",
        "SALE",
        "PAYMENT",
        "CREDIT_NOTE",
        "DEBIT_NOTE",
        "ADJUSTMENT",
      ],
      required: true,
    },

    entrySide: {
      type: String,
      enum: ["DEBIT", "CREDIT"],
      required: true,
    },

    referenceModel: {
      type: String,
      enum: [
        "BillingInvoice",
        "BillingCustomerPayment",
        "BillingCreditNote",
        "BillingDebitNote",
        "MANUAL",
      ],
      default: "MANUAL",
    },

    referenceId: {
      type: Schema.Types.ObjectId,
      default: null,
    },

    referenceNumber: {
      type: String,
      trim: true,
      default: "",
    },

    debitAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    creditAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    balanceAfter: {
      type: Number,
      required: true,
    },

    transactionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    paymentMode: {
      type: String,
      trim: true,
      default: "",
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

// Customer ledger history
BillingCustomerLedgerSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  customerId: 1,
  transactionDate: -1,
});

// Prevent duplicate ledger entries for the same transaction.
BillingCustomerLedgerSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    customerId: 1,
    referenceModel: 1,
    referenceId: 1,
    transactionType: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      referenceId: { $type: "objectId" },
    },
  }
);

const BillingCustomerLedger =
  models.BillingCustomerLedger ||
  model("BillingCustomerLedger", BillingCustomerLedgerSchema);

export default BillingCustomerLedger;
