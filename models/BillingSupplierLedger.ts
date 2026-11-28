
import mongoose, { Schema, Model } from "mongoose";

export type SupplierLedgerTransactionType =
  | "OPENING_BALANCE"
  | "PURCHASE"
  | "PAYMENT"
  | "PURCHASE_RETURN"
  | "ADJUSTMENT";

export type SupplierLedgerEntrySide = "DEBIT" | "CREDIT";

export interface IBillingSupplierLedger {
  ownerId: mongoose.Types.ObjectId;
  businessProfileId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;

  transactionType: SupplierLedgerTransactionType;
  entrySide: SupplierLedgerEntrySide;

  referenceModel?: string;
  referenceId?: mongoose.Types.ObjectId;
  referenceNumber?: string;

  debitAmount: number;
  creditAmount: number;
  balanceAfter: number;

  transactionDate: Date;
  paymentMode?: string;
  notes?: string;
}

const BillingSupplierLedgerSchema =
  new Schema<IBillingSupplierLedger>(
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
      },
      supplierId: {
        type: Schema.Types.ObjectId,
        ref: "BillingSupplier",
        required: true,
      },
      transactionType: {
        type: String,
        enum: [
          "OPENING_BALANCE",
          "PURCHASE",
          "PAYMENT",
          "PURCHASE_RETURN",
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
        trim: true,
      },
      referenceId: {
        type: Schema.Types.ObjectId,
      },
      referenceNumber: {
        type: String,
        trim: true,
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
        default: Date.now,
        required: true,
      },
      paymentMode: {
        type: String,
        trim: true,
      },
      notes: {
        type: String,
        trim: true,
      },
    },
    { timestamps: true }
  );

BillingSupplierLedgerSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  supplierId: 1,
  transactionDate: -1,
});

BillingSupplierLedgerSchema.index(
  {
    supplierId: 1,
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

const BillingSupplierLedger: Model<IBillingSupplierLedger> =
  mongoose.models.BillingSupplierLedger ||
  mongoose.model<IBillingSupplierLedger>(
    "BillingSupplierLedger",
    BillingSupplierLedgerSchema
  );

export default BillingSupplierLedger;
