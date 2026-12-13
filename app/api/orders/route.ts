
import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Order from "@/models/Order";
import Product from "@/models/Product";
import User from "@/models/User";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

type AuthPayload = {
  id: string;
  role: "user" | "admin";
};

type CartItem = {
  productId: string;
  quantity: number;
};

class InsufficientStockError extends Error {
  constructor(productName: string) {
    super(
      `${productName} is out of stock or has insufficient stock.`
    );
    this.name = "InsufficientStockError";
  }
}

function getUserFromRequest(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";

  const match = cookieHeader
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("auth-token="));

  if (!match) return null;

  const token = match.slice("auth-token=".length);

  if (!token || !process.env.JWT_SECRET) return null;

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    ) as AuthPayload;

    if (!decoded.id || decoded.role !== "user") {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

// ============================================================
// GET MY ORDERS
// ============================================================

export async function GET(req: Request) {
  try {
    await connectDB();

    const user = getUserFromRequest(req);

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Please login to view your orders.",
        },
        { status: 401 }
      );
    }

    const orders = await Order.find({
      user: user.id,
    })
      .sort({ createdAt: -1 })
      .select("-__v")
      .lean();

    return NextResponse.json(
      {
        success: true,
        orders,
        count: orders.length,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET ORDERS ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch orders.",
      },
      { status: 500 }
    );
  }
}

// ============================================================
// CREATE ORDER - ATOMIC INVENTORY DEDUCTION
// ============================================================

export async function POST(req: Request) {
  let session: mongoose.ClientSession | null = null;

  try {
    await connectDB();

    // --------------------------------------------------------
    // AUTHENTICATION
    // --------------------------------------------------------

    const authUser = getUserFromRequest(req);

    if (!authUser) {
      return NextResponse.json(
        {
          success: false,
          message: "Please login before placing an order.",
        },
        { status: 401 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(authUser.id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid user.",
        },
        { status: 401 }
      );
    }

    const user = await User.findById(authUser.id)
      .select("_id name email")
      .lean();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "User account not found.",
        },
        { status: 401 }
      );
    }

    // --------------------------------------------------------
    // REQUEST BODY
    // --------------------------------------------------------

    const body = await req.json();

    const items: CartItem[] = Array.isArray(body.items)
      ? body.items
      : [];

    const shippingAddress = body.shippingAddress || {};

    const paymentMethod =
      body.paymentMethod === "ONLINE" ? "ONLINE" : "COD";

    if (!items.length) {
      return NextResponse.json(
        {
          success: false,
          message: "Your cart is empty.",
        },
        { status: 400 }
      );
    }

    if (items.length > 50) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many products in one order.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------------
    // ADDRESS VALIDATION
    // --------------------------------------------------------

    const fullName = String(
      shippingAddress.fullName || ""
    ).trim();

    const address = String(
      shippingAddress.address || ""
    ).trim();

    const city = String(
      shippingAddress.city || ""
    ).trim();

    const region = String(
      shippingAddress.region || ""
    ).trim();

    const postalCode = String(
      shippingAddress.postalCode || ""
    ).trim();

    const country = String(
      shippingAddress.country || "India"
    ).trim();

    const phone = String(
      shippingAddress.phone || ""
    ).replace(/\D/g, "");

    if (fullName.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid full name is required.",
        },
        { status: 400 }
      );
    }

    if (address.length < 10 || address.length > 250) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid delivery address.",
        },
        { status: 400 }
      );
    }

    if (city.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid city is required.",
        },
        { status: 400 }
      );
    }

    if (region.length < 2) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid state is required.",
        },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(postalCode)) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid 6-digit PIN code is required.",
        },
        { status: 400 }
      );
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid 10-digit mobile number is required.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------------
    // VALIDATE AND AGGREGATE DUPLICATE CART ITEMS
    // --------------------------------------------------------

    const quantityMap = new Map<string, number>();

    for (const item of items) {
      const productId = String(item?.productId || "");
      const quantity = Number(item?.quantity);

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid product ID.",
          },
          { status: 400 }
        );
      }

      if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 100
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid product quantity.",
          },
          { status: 400 }
        );
      }

      const normalizedId = productId.toLowerCase();

      const totalQuantity =
        (quantityMap.get(normalizedId) || 0) + quantity;

      if (totalQuantity > 100) {
        return NextResponse.json(
          {
            success: false,
            message: "Maximum quantity per product is 100.",
          },
          { status: 400 }
        );
      }

      quantityMap.set(normalizedId, totalQuantity);
    }

    const productIds = Array.from(quantityMap.keys());

    // --------------------------------------------------------
    // FETCH ACTIVE PRODUCTS
    // DATABASE PRICE IS ALWAYS USED
    // --------------------------------------------------------

    const products = await Product.find({
      _id: {
        $in: productIds,
      },
      status: "active",
    })
      .select("_id name price stock images inStock")
      .lean();

    if (products.length !== productIds.length) {
      return NextResponse.json(
        {
          success: false,
          message: "One or more products are no longer available.",
        },
        { status: 400 }
      );
    }

    const productMap = new Map(
      products.map((product: any) => [
        product._id.toString().toLowerCase(),
        product,
      ])
    );

    // --------------------------------------------------------
    // BUILD ORDER ITEMS
    // --------------------------------------------------------

    const orderItems: {
      product: mongoose.Types.ObjectId;
      name: string;
      price: number;
      quantity: number;
      image: string;
    }[] = [];

    let itemsTotal = 0;

    for (const [productId, quantity] of quantityMap) {
      const product: any = productMap.get(productId);

      if (!product) {
        return NextResponse.json(
          {
            success: false,
            message: "Product not found.",
          },
          { status: 404 }
        );
      }

      const price = Number(product.price);

      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json(
          {
            success: false,
            message: `Invalid price for ${product.name}.`,
          },
          { status: 400 }
        );
      }

      const itemTotal = price * quantity;

      if (!Number.isFinite(itemTotal)) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid order amount.",
          },
          { status: 400 }
        );
      }

      itemsTotal += itemTotal;

      orderItems.push({
        product: product._id,
        name: product.name,
        price,
        quantity,
        image: product.images?.[0] || "",
      });
    }

    // --------------------------------------------------------
    // PRICE CALCULATION
    // Existing shipping and tax logic preserved
    // --------------------------------------------------------

    const shippingPrice = itemsTotal > 0 ? 50 : 0;
    const taxPrice = 0;

    const totalPrice =
      itemsTotal + shippingPrice + taxPrice;

    if (!Number.isFinite(totalPrice)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid order total.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------------
    // ATOMIC ORDER CREATION + STOCK DEDUCTION
    // --------------------------------------------------------

    session = await mongoose.startSession();

    let createdOrder: any = null;

    const transactionTime = new Date();

    await session.withTransaction(async () => {
      const order = new Order({
        user: user._id,

        items: orderItems,

        shippingAddress: {
          fullName,
          address,
          city,
          region,
          postalCode,
          country,
          phone,
        },

        payment: {
          method: paymentMethod,
          status: "pending",
          paid: false,
          transactionId: "",
          razorpayOrderId: "",
          razorpayPaymentId: "",
          razorpaySignature: "",
          failureReason: "",
        },

        inventory: {
          stockStatus: "deducted",
          stockDeductedAt: transactionTime,
          stockRestoredAt: undefined,
          restorationReason: "",
        },

        itemsTotal,
        shippingPrice,
        taxPrice,
        totalPrice,

        status: "placed",

        statusHistory: [
          {
            status: "placed",
            message: "Order placed successfully.",
            changedBy: user._id,
            createdAt: transactionTime,
          },
        ],

        notes: "",
      });

      // Save order inside transaction.
      await order.save({ session });

      // Deduct every product's stock atomically.
      for (const item of orderItems) {
        const updatedProduct = await Product.findOneAndUpdate(
          {
            _id: item.product,
            status: "active",
            stock: {
              $gte: item.quantity,
            },
          },
          {
            $inc: {
              stock: -item.quantity,
            },
          },
          {
            new: true,
            session,
            runValidators: true,
          }
        );

        if (!updatedProduct) {
          throw new InsufficientStockError(item.name);
        }

        // Query updates do not execute the Product pre-save hook.
        updatedProduct.inStock = updatedProduct.stock > 0;

        await updatedProduct.save({ session });
      }

      createdOrder = order;
    });

    if (!createdOrder) {
      throw new Error("Order transaction did not complete.");
    }

    // --------------------------------------------------------
    // SUCCESS RESPONSE
    // --------------------------------------------------------

    return NextResponse.json(
      {
        success: true,
        message: "Order placed successfully.",

        order: {
          id: createdOrder._id.toString(),
          status: createdOrder.status,
          totalPrice: createdOrder.totalPrice,
          paymentMethod: createdOrder.payment.method,
          inventoryStatus: createdOrder.inventory.stockStatus,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE ORDER ERROR:", error);

    if (error instanceof InsufficientStockError) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to place order. Please try again.",
      },
      { status: 500 }
    );
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}
