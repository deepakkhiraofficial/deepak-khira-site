
import { Schema, models, model } from "mongoose";

const PurchaseReturnItemSchema = new Schema(
  {
    purchaseItemId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    productId: {
      type: Schema.Types.ObjectId,
      ref: "BillingProduct",
      required: true,
    },
    productName: { type: String, required: true, trim: true },
    sku: { type: String, default: "" },
    hsnSacCode: { type: String, required: true },
    unit: { type: String, required: true, default: "PCS" },

    quantity: { type: Number, required: true, min: 0.000001 },
    rate: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxableValue: { type: Number, required: true, min: 0 },

    gstRate: { type: Number, required: true },
    cgstAmount: { type: Number, default: 0, min: 0 },
    sgstAmount: { type: Number, default: 0, min: 0 },
    igstAmount: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },

    taxType: {
      type: String,
      enum: ["EXCLUSIVE", "INCLUSIVE"],
      default: "EXCLUSIVE",
    },
  },
  { _id: true }
);

const BillingPurchaseReturnSchema = new Schema(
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
    purchaseId: {
      type: Schema.Types.ObjectId,
      ref: "BillingPurchase",
      required: true,
      index: true,
    },
    supplierId: {
      type: Schema.Types.ObjectId,
      ref: "BillingSupplier",
      required: true,
      index: true,
    },

    returnNumber: {
      type: String,
      required: true,
      trim: true,
    },
    supplierCreditNoteNumber: {
      type: String,
      default: "",
      trim: true,
    },
    returnDate: {
      type: Date,
      required: true,
      default: Date.now,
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
      type: [PurchaseReturnItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "At least one return item is required.",
      },
    },

    subtotal: { type: Number, default: 0, min: 0 },
    totalDiscount: { type: Number, default: 0, min: 0 },
    taxableValue: { type: Number, default: 0, min: 0 },
    totalCgst: { type: Number, default: 0, min: 0 },
    totalSgst: { type: Number, default: 0, min: 0 },
    totalIgst: { type: Number, default: 0, min: 0 },
    totalTax: { type: Number, default: 0, min: 0 },
    otherCharges: { type: Number, default: 0, min: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true, min: 0 },

    returnStatus: {
      type: String,
      enum: ["COMPLETED", "CANCELLED"],
      default: "COMPLETED",
      index: true,
    },
    notes: { type: String, default: "", trim: true },
    cancellationReason: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

BillingPurchaseReturnSchema.index(
  { ownerId: 1, businessProfileId: 1, returnNumber: 1 },
  { unique: true }
);

BillingPurchaseReturnSchema.index({
  ownerId: 1,
  purchaseId: 1,
  returnDate: -1,
});

const BillingPurchaseReturn =
  models.BillingPurchaseReturn ||
  model("BillingPurchaseReturn", BillingPurchaseReturnSchema);

export default BillingPurchaseReturn;