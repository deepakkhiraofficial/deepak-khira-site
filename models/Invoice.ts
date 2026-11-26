
import { Schema, models, model } from "mongoose";

const InvoiceItemSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },

    productName: {
      type: String,
      required: true,
      trim: true,
    },

    sku: {
      type: String,
      default: "",
    },

    hsnCode: {
      type: String,
      required: true,
      trim: true,
    },

    unit: {
      type: String,
      default: "PCS",
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.001,
    },

    rate: {
      type: Number,
      required: true,
      min: 0,
    },

    priceIncludesGST: {
      type: Boolean,
      default: false,
    },

    grossAmount: {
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
      min: 0,
      max: 100,
    },

    cgstRate: {
      type: Number,
      default: 0,
    },

    sgstRate: {
      type: Number,
      default: 0,
    },

    igstRate: {
      type: Number,
      default: 0,
    },

    cgstAmount: {
      type: Number,
      default: 0,
    },

    sgstAmount: {
      type: Number,
      default: 0,
    },

    igstAmount: {
      type: Number,
      default: 0,
    },

    totalTax: {
      type: Number,
      default: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true }
);

const InvoiceSchema = new Schema(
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
      ref: "Customer",
      default: null,
    },

    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },

    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },

    invoiceType: {
      type: String,
      enum: [
        "TAX_INVOICE",
        "BILL_OF_SUPPLY",
        "CREDIT_NOTE",
        "DEBIT_NOTE",
      ],
      default: "TAX_INVOICE",
    },

    invoiceStatus: {
      type: String,
      enum: ["DRAFT", "ISSUED", "CANCELLED"],
      default: "DRAFT",
      index: true,
    },

    saleChannel: {
      type: String,
      enum: ["ONLINE", "MANUAL", "RETAIL", "WHOLESALE"],
      default: "MANUAL",
    },

    financialYear: {
      type: String,
      required: true,
    },

    invoiceDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    dueDate: {
      type: Date,
      default: null,
    },

    // Supplier snapshot
    supplier: {
      legalName: { type: String, required: true },
      tradeName: { type: String, default: "" },
      gstin: { type: String, required: true },
      address: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      stateCode: { type: String, required: true },
      pincode: { type: String, required: true },
    },

    // Buyer snapshot
    customer: {
      name: { type: String, required: true },
      gstin: { type: String, default: "" },
      phone: { type: String, default: "" },
      email: { type: String, default: "" },
      address: { type: String, default: "" },
      city: { type: String, default: "" },
      state: { type: String, default: "" },
      stateCode: { type: String, default: "" },
      pincode: { type: String, default: "" },
      registrationType: { type: String, default: "UNREGISTERED" },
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

    reverseCharge: {
      type: Boolean,
      default: false,
    },

    items: {
      type: [InvoiceItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "Invoice must contain at least one item",
      },
    },

    // Invoice totals
    subtotal: {
      type: Number,
      required: true,
      default: 0,
    },

    totalDiscount: {
      type: Number,
      default: 0,
    },

    taxableValue: {
      type: Number,
      required: true,
      default: 0,
    },

    totalCgst: {
      type: Number,
      default: 0,
    },

    totalSgst: {
      type: Number,
      default: 0,
    },

    totalIgst: {
      type: Number,
      default: 0,
    },

    totalTax: {
      type: Number,
      default: 0,
    },

    shippingCharges: {
      type: Number,
      default: 0,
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

    amountInWords: {
      type: String,
      default: "",
    },

    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PARTIAL", "PAID"],
      default: "UNPAID",
      index: true,
    },

    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    balanceAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    notes: {
      type: String,
      default: "",
    },

    termsAndConditions: {
      type: String,
      default: "",
    },

    issuedAt: {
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
    },

    // E-invoice details, when applicable
    eInvoice: {
      irn: { type: String, default: "" },
      acknowledgementNumber: { type: String, default: "" },
      acknowledgementDate: { type: Date, default: null },
      signedQrCode: { type: String, default: "" },
    },

    // Credit/debit note reference
    originalInvoiceId: {
      type: Schema.Types.ObjectId,
      ref: "Invoice",
      default: null,
    },

    originalInvoiceNumber: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

// One invoice number per business profile.
InvoiceSchema.index(
  { businessProfileId: 1, invoiceNumber: 1 },
  { unique: true }
);

InvoiceSchema.index({
  ownerId: 1,
  invoiceDate: -1,
});

InvoiceSchema.index({
  ownerId: 1,
  saleChannel: 1,
  invoiceStatus: 1,
});

InvoiceSchema.index({
  ownerId: 1,
  financialYear: 1,
});

const Invoice =
  models.Invoice || model("Invoice", InvoiceSchema);

export default Invoice;
