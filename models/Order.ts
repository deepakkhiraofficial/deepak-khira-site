
import mongoose from "mongoose";

// ============================================================
// ORDER ITEM SCHEMA
// ============================================================

const OrderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },

    image: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

// ============================================================
// REFUND SCHEMA
// Supports full and multiple partial refunds
// ============================================================

const RefundSchema = new mongoose.Schema(
  {
    razorpayRefundId: {
      type: String,
      default: "",
    },

    idempotencyKey: {
      type: String,
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    status: {
      type: String,
      enum: [
        "pending",
        "processed",
        "failed",
      ],
      default: "pending",
      index: true,
    },

    reason: {
      type: String,
      default: "",
      trim: true,
    },

    failureReason: {
      type: String,
      default: "",
    },

    initiatedAt: {
      type: Date,
      default: Date.now,
    },

    processedAt: {
      type: Date,
    },
  },
  { timestamps: false }
);

// ============================================================
// ORDER STATUS HISTORY
// ============================================================

const StatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
    },

    message: {
      type: String,
      default: "",
    },

    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

// ============================================================
// ORDER SCHEMA
// ============================================================

const OrderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    items: {
      type: [OrderItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) =>
          Array.isArray(items) && items.length > 0,
        message: "Order must contain at least one item.",
      },
    },

    shippingAddress: {
      fullName: String,
      address: String,
      city: String,
      region: String,
      postalCode: String,
      country: String,
      phone: String,
    },

    // ========================================================
    // PAYMENT
    // ========================================================

    payment: {
      method: {
        type: String,
        enum: ["COD", "ONLINE"],
        default: "COD",
        index: true,
      },

      status: {
        type: String,
        enum: [
          "pending",
          "authorized",
          "captured",
          "failed",
          "refunded",
          "partially_refunded",
        ],
        default: "pending",
        index: true,
      },

      paid: {
        type: Boolean,
        default: false,
      },

      paidAt: Date,

      transactionId: {
        type: String,
        default: "",
        index: true,
      },

      razorpayOrderId: {
        type: String,
        default: "",
        index: true,
      },

      razorpayPaymentId: {
        type: String,
        default: "",
        index: true,
      },

      razorpaySignature: {
        type: String,
        default: "",
      },

      failureReason: {
        type: String,
        default: "",
      },

      // ======================================================
      // REFUND SUMMARY
      // ======================================================

      refundStatus: {
        type: String,
        enum: [
          "none",
          "pending",
          "processed",
          "failed",
          "partially_refunded",
        ],
        default: "none",
        index: true,
      },

      refundedAmount: {
        type: Number,
        default: 0,
        min: 0,
      },

      refundId: {
        type: String,
        default: "",
      },

      refundInitiatedAt: Date,

      refundProcessedAt: Date,

      refundFailureReason: {
        type: String,
        default: "",
      },

      // ======================================================
      // INDIVIDUAL REFUND RECORDS
      // ======================================================

      refunds: {
        type: [RefundSchema],
        default: [],
      },
    },

    // ========================================================
    // E-COMMERCE INVENTORY TRACKING
    // ========================================================

    inventory: {
      stockStatus: {
        type: String,
        enum: [
          "not_deducted",
          "deducted",
          "restored",
        ],
      },

      stockDeductedAt: Date,

      reservationExpiresAt: {
        type: Date,
        default: undefined,
      },

      stockRestoredAt: Date,

      restorationReason: {
        type: String,
        default: "",
      },
    },

    // ========================================================
    // PRICE SUMMARY
    // ========================================================

    itemsTotal: {
      type: Number,
      required: true,
      min: 0,
    },

    shippingPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    taxPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    // ========================================================
    // ORDER STATUS
    // ========================================================

    status: {
      type: String,
      enum: [
        "placed",
        "confirmed",
        "packed",
        "shipped",
        "delivered",
        "cancelled",
        "returned",
      ],
      default: "placed",
      index: true,
    },

    statusHistory: {
      type: [StatusHistorySchema],
      default: [],
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// ============================================================
// INDEXES
// ============================================================

OrderSchema.index({
  user: 1,
  createdAt: -1,
});

OrderSchema.index({
  status: 1,
  createdAt: -1,
});

OrderSchema.index({
  "payment.status": 1,
  "payment.method": 1,
});

OrderSchema.index({
  "payment.refundStatus": 1,
});

// ============================================================
// MODEL EXPORT
// ============================================================

export default mongoose.models.Order ||
  mongoose.model("Order", OrderSchema);
