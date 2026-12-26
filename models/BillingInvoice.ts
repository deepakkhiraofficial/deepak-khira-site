

import mongoose, { Schema, models, model } from "mongoose";

const InvoiceItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "BillingProduct",
      default: null,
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

    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    sku: { type: String, default: "" },
    brand: {
      type: String,
      default: "",
      trim: true,
    },
    mrp: { type: Number, default: 0, min: 0 },
    weight: { type: String, default: "" },
    hsnSacCode: { type: String, default: "" },
    productType: {
      type: String,
      enum: ["GOODS", "SERVICE"],
      default: "GOODS",
    },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, default: "PCS" },
    rate: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    gstRate: { type: Number, default: 0 },
    taxableValue: { type: Number, required: true, min: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    taxType: {
      type: String,
      enum: ["EXCLUSIVE", "INCLUSIVE"],
      default: "EXCLUSIVE",
    },
  },
  { _id: false }
);

const BillingInvoiceSchema = new Schema(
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
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "BillingCustomer",
      required: true,
    },

    invoiceNumber: { type: String, required: true, trim: true },
    salesOrderId: {
      type: Schema.Types.ObjectId,
      ref: "BillingSalesOrder",
      default: null,
    },
    invoiceDate: { type: Date, required: true },
    dueDate: { type: Date, default: null },


    invoiceType: {
      type: String,
      enum: ["TAX_INVOICE", "BILL_OF_SUPPLY"],
      default: "TAX_INVOICE",
    },
    status: {
      type: String,
      enum: ["DRAFT", "ISSUED", "CANCELLED"],
      default: "DRAFT",
    },

    sellerSnapshot: { type: Schema.Types.Mixed, required: true },
    customerSnapshot: { type: Schema.Types.Mixed, required: true },

    placeOfSupply: { type: String, default: "" },
    placeOfSupplyStateCode: { type: String, default: "" },
    supplyType: {
      type: String,
      enum: ["INTRA_STATE", "INTER_STATE"],
      required: true,
    },

    items: {
      type: [InvoiceItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "Invoice must contain at least one item.",
      },
    },

    subtotal: { type: Number, default: 0 },
    totalDiscount: { type: Number, default: 0 },
    taxableAmount: { type: Number, default: 0 },
    totalCgst: { type: Number, default: 0 },
    totalSgst: { type: Number, default: 0 },
    totalIgst: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true, min: 0 },

   
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    
    creditedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    debitedAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    
    balanceDue: {
      type: Number,
      default: 0,
      min: 0,
    },
    
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PARTIAL", "PAID"],
      default: "UNPAID",
    },

    notes: { type: String, default: "" },
    terms: { type: String, default: "" },
    cancellationReason: { type: String, default: "" },
  },
  { timestamps: true }
);

BillingInvoiceSchema.index(
  { ownerId: 1, businessProfileId: 1, invoiceNumber: 1 },
  { unique: true }
);

BillingInvoiceSchema.index({
  ownerId: 1,
  customerId: 1,
  invoiceDate: -1,
});

BillingInvoiceSchema.index(
  {
    ownerId: 1,
    businessProfileId: 1,
    salesOrderId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      salesOrderId: { $type: "objectId" },
    },
    name: "unique_invoice_per_sales_order",
  }
);

const BillingInvoice =
  models.BillingInvoice ||
  model("BillingInvoice", BillingInvoiceSchema);

export default BillingInvoice;
