
import mongoose, { Schema, models, model } from "mongoose";

const DebitNoteItemSchema = new Schema(
  {
    invoiceItemIndex: {
      type: Number,
      default: null,
      min: 0,
    },

    productId: {
      type: Schema.Types.ObjectId,
      ref: "BillingProduct",
      default: null,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    productType: {
      type: String,
      enum: ["GOODS", "SERVICE"],
      default: "SERVICE",
    },

    hsnSacCode: {
      type: String,
      trim: true,
      default: "",
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.001,
    },

    unit: {
      type: String,
      trim: true,
      default: "PCS",
    },

    rate: {
      type: Number,
      required: true,
      min: 0,
    },

    discount: {
      type: Number,
      default: 0,
      min: 0,
    },

    gstRate: {
      type: Number,
      default: 0,
      min: 0,
    },

    taxableValue: {
      type: Number,
      required: true,
      min: 0,
    },

    cgstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    sgstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    igstAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    taxType: {
      type: String,
      enum: ["EXCLUSIVE", "INCLUSIVE"],
      default: "EXCLUSIVE",
    },
  },
  { _id: true }
);

const BillingDebitNoteSchema = new Schema(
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

    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "BillingInvoice",
      required: true,
      index: true,
    },

    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },

    debitNoteNumber: {
      type: String,
      required: true,
      trim: true,
    },

    debitNoteDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    reason: {
      type: String,
      enum: [
        "UNDER_BILLING",
        "PRICE_DIFFERENCE",
        "ADDITIONAL_CHARGES",
        "FREIGHT_CHARGES",
        "TAX_ADJUSTMENT",
        "OTHER",
      ],
      required: true,
    },

    reasonDescription: {
      type: String,
      trim: true,
      default: "",
    },

    sellerSnapshot: {
      type: Schema.Types.Mixed,
      default: {},
    },

    customerSnapshot: {
      type: Schema.Types.Mixed,
      default: {},
    },

    placeOfSupply: {
      type: String,
      trim: true,
      default: "",
    },

    stateCode: {
      type: String,
      trim: true,
      default: "",
    },

    supplyType: {
      type: String,
      enum: ["INTRA_STATE", "INTER_STATE"],
      required: true,
    },

    items: {
      type: [DebitNoteItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "Debit note must contain at least one item.",
      },
    },

    subtotal: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },

    taxableAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    totalCgst: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalSgst: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalIgst: {
      type: Number,
      default: 0,
      min: 0,
    },

    roundOff: {
      type: Number,
      default: 0,
    },

    grandTotal: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: ["DRAFT", "ISSUED", "CANCELLED"],
      default: "DRAFT",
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

BillingDebitNoteSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    debitNoteNumber: 1,
  },
  { unique: true }
);

BillingDebitNoteSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  invoiceId: 1,
  debitNoteDate: -1,
});

const BillingDebitNote =
  models.BillingDebitNote ||
  model("BillingDebitNote", BillingDebitNoteSchema);

export default BillingDebitNote;
