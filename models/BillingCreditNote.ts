
import mongoose, { Schema, models, model } from "mongoose";

const CreditNoteItemSchema = new Schema(
  {
    invoiceItemIndex: {
      type: Number,
      required: true,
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

    brand: {
      type: String,
      trim: true,
      default: "",
    },

    productType: {
      type: String,
      enum: ["GOODS", "SERVICE"],
      default: "GOODS",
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

    restock: {
      type: Boolean,
      default: true,
    },
  },
  { _id: true }
);

const BillingCreditNoteSchema = new Schema(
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

    creditNoteNumber: {
      type: String,
      required: true,
      trim: true,
    },

    creditNoteDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    reason: {
      type: String,
      enum: [
        "SALES_RETURN",
        "DISCOUNT",
        "PRICE_DIFFERENCE",
        "QUALITY_ISSUE",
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
      type: [CreditNoteItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "Credit note must contain at least one item.",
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

BillingCreditNoteSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    creditNoteNumber: 1,
  },
  { unique: true }
);

BillingCreditNoteSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  invoiceId: 1,
  creditNoteDate: -1,
});

const BillingCreditNote =
  models.BillingCreditNote ||
  model("BillingCreditNote", BillingCreditNoteSchema);

export default BillingCreditNote;
