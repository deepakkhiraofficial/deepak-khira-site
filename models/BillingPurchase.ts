
import mongoose, { Schema, models, model } from "mongoose";

const PurchaseItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "BillingProduct",
      required: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      default: "",
      trim: true,
    },
    hsnSacCode: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      required: true,
      default: "PCS",
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.000001,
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
    taxableValue: {
      type: Number,
      required: true,
      min: 0,
    },
    gstRate: {
      type: Number,
      required: true,
      enum: [0, 0.1, 0.25, 3, 5, 12, 18, 28],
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
    totalTax: {
      type: Number,
      default: 0,
      min: 0,
    },
    lineTotal: {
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

const BillingPurchaseSchema = new Schema(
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

    supplierId: {
      type: Schema.Types.ObjectId,
      ref: "BillingSupplier",
      required: true,
      index: true,
    },

    purchaseNumber: {
      type: String,
      required: true,
      trim: true,
    },

    supplierInvoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },

    purchaseDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    dueDate: {
      type: Date,
      default: null,
    },

    supplier: {
      supplierName: { type: String, required: true },
      companyName: { type: String, default: "" },
      gstin: { type: String, default: "" },
      phone: { type: String, default: "" },
      email: { type: String, default: "" },
      billingAddress: { type: String, default: "" },
      city: { type: String, default: "" },
      state: { type: String, default: "" },
      stateCode: { type: String, default: "" },
      pincode: { type: String, default: "" },
      supplierType: {
        type: String,
        enum: ["REGISTERED", "UNREGISTERED"],
        default: "UNREGISTERED",
      },
    },

    placeOfSupply: {
      state: { type: String, required: true },
      stateCode: { type: String, required: true },
    },

    supplyType: {
      type: String,
      enum: ["INTRA_STATE", "INTER_STATE"],
      required: true,
    },

    items: {
      type: [PurchaseItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "At least one purchase item is required.",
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

    taxableValue: {
      type: Number,
      default: 0,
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

    totalTax: {
      type: Number,
      default: 0,
      min: 0,
    },

    otherCharges: {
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

    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    returnedTotal: {
        type: Number,
        default: 0,
        min: 0,
      },
      returnVersion: {
        type: Number,
        default: 0,
        min: 0,
      },

    balanceDue: {
      type: Number,
      default: 0,
      min: 0,
    },

    purchaseStatus: {
      type: String,
      enum: ["DRAFT", "RECEIVED", "CANCELLED"],
      default: "DRAFT",
      index: true,
    },

    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PARTIAL", "PAID"],
      default: "UNPAID",
      index: true,
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },

    cancellationReason: {
      type: String,
      default: "",
      trim: true,
    },

    receivedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

BillingPurchaseSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    purchaseNumber: 1,
  },
  { unique: true }
);

BillingPurchaseSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    supplierId: 1,
    supplierInvoiceNumber: 1,
  },
  { unique: true }
);

BillingPurchaseSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  purchaseDate: -1,
});

BillingPurchaseSchema.index({
  ownerId: 1,
  supplierId: 1,
  purchaseDate: -1,
});

const BillingPurchase =
  models.BillingPurchase ||
  model("BillingPurchase", BillingPurchaseSchema);

export default BillingPurchase;
