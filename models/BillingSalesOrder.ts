
import mongoose, { Schema, models, model } from "mongoose";

// ============================================================
// SALES ORDER ITEM SNAPSHOT
// ============================================================

const SalesOrderItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "BillingProduct",
      required: true,
    },

    productOwnerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    
    productBusinessProfileId: {
      type: Schema.Types.ObjectId,
      ref: "BusinessProfile",
      default: null,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
    },

    sku: {
      type: String,
      default: "",
      trim: true,
    },
    brand: {
      type: String,
      default: "",
      trim: true,
    },

    hsnSacCode: {
      type: String,
      default: "",
      trim: true,
    },

    productType: {
      type: String,
      enum: ["GOODS", "SERVICE"],
      default: "GOODS",
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.001,
    },

    unit: {
      type: String,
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
      enum: [0, 0.1, 0.25, 3, 5, 12, 18, 28],
    },

    taxType: {
      type: String,
      enum: ["EXCLUSIVE", "INCLUSIVE"],
      default: "EXCLUSIVE",
    },

    taxableValue: {
      type: Number,
      default: 0,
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
  },
  { _id: false }
);

// ============================================================
// SALES ORDER
// ============================================================

const BillingSalesOrderSchema = new Schema(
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

    // Order identification
    orderNumber: {
      type: String,
      required: true,
      trim: true,
    },

    orderDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    expectedDeliveryDate: {
      type: Date,
      default: null,
    },

    // Customer details snapshot
    customerSnapshot: {
      type: Schema.Types.Mixed,
      required: true,
    },

    // GST details
    placeOfSupply: {
      type: String,
      default: "",
    },

    placeOfSupplyStateCode: {
      type: String,
      required: true,
      match: /^[0-9]{2}$/,
    },

    supplyType: {
      type: String,
      enum: ["INTRA_STATE", "INTER_STATE"],
      required: true,
    },

    // Order items
    items: {
      type: [SalesOrderItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "Sales order must contain at least one item.",
      },
    },

    // Financial summary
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

    roundOff: {
      type: Number,
      default: 0,
    },

    grandTotal: {
      type: Number,
      required: true,
      min: 0,
    },

    // Order lifecycle
    status: {
      type: String,
      enum: [
        "DRAFT",
        "CONFIRMED",
        "INVOICED",
        "CANCELLED",
      ],
      default: "DRAFT",
      required: true,
      index: true,
    },

    confirmedAt: {
      type: Date,
      default: null,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancellationReason: {
      type: String,
      default: "",
      trim: true,
    },

    // Generated invoice reference
    invoiceId: {
      type: Schema.Types.ObjectId,
      ref: "BillingInvoice",
      default: null,
    },

    invoiceNumber: {
      type: String,
      default: "",
      trim: true,
    },

    invoicedAt: {
      type: Date,
      default: null,
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },

    terms: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ============================================================
// INDEXES
// ============================================================

// Unique order number within a business.
BillingSalesOrderSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    orderNumber: 1,
  },
  { unique: true }
);

// Customer order history.
BillingSalesOrderSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  customerId: 1,
  orderDate: -1,
});

// Status-based order listing.
BillingSalesOrderSchema.index({
  ownerId: 1,
  businessProfileId: 1,
  status: 1,
  orderDate: -1,
});

// Prevent multiple orders from referencing the same invoice.
BillingSalesOrderSchema.index(
  { invoiceId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      invoiceId: { $type: "objectId" },
    },
  }
);

// ============================================================
// MODEL
// ============================================================

const BillingSalesOrder =
  models.BillingSalesOrder ||
  model("BillingSalesOrder", BillingSalesOrderSchema);

export default BillingSalesOrder;
