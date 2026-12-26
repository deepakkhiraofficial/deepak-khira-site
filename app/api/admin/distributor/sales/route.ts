import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import User from "@/models/User";
import { requireAdminPermission } from "@/lib/auth";

import BillingSalesOrder from "@/models/BillingSalesOrder";
import BillingSalesOrderCounter from "@/models/BillingSalesOrderCounter";
import BillingProduct from "@/models/BillingProduct";  
import BillingCustomer from "@/models/BillingCustomer";
import BusinessProfile from "@/models/BusinessProfile";
import {
  coordinateProductIdentity,
  ProductIdentityCoordinationError,
} from "@/lib/billing/productIdentity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json(
    { success, message, data },
    { status }
  );
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function validDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date;
}

const INDIAN_GST_STATE_CODES: Record<string, string> = {
  "JAMMU AND KASHMIR": "01",
  "HIMACHAL PRADESH": "02",
  "PUNJAB": "03",
  "CHANDIGARH": "04",
  "UTTARAKHAND": "05",
  "HARYANA": "06",
  "DELHI": "07",
  "RAJASTHAN": "08",
  "UTTAR PRADESH": "09",
  "BIHAR": "10",
  "SIKKIM": "11",
  "ARUNACHAL PRADESH": "12",
  "NAGALAND": "13",
  "MANIPUR": "14",
  "MIZORAM": "15",
  "TRIPURA": "16",
  "MEGHALAYA": "17",
  "ASSAM": "18",
  "WEST BENGAL": "19",
  "JHARKHAND": "20",
  "ODISHA": "21",
  "CHHATTISGARH": "22",
  "MADHYA PRADESH": "23",
  "GUJARAT": "24",
  "MAHARASHTRA": "27",
  "KARNATAKA": "29",
  "GOA": "30",
  "KERALA": "32",
  "TAMIL NADU": "33",
  "PUDUCHERRY": "34",
  "ANDAMAN AND NICOBAR ISLANDS": "35",
  "TELANGANA": "36",
  "ANDHRA PRADESH": "37",
  "LADAKH": "38",
};

function resolveIndianStateCode(
  state: string,
  providedCode?: string
): string {
  const code = String(providedCode || "").trim();

  if (/^[0-9]{2}$/.test(code)) {
    return code;
  }

  const normalizedState = String(state || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");

  return INDIAN_GST_STATE_CODES[normalizedState] || "";
}


function calculateItem(
  product: any,
  quantity: number,
  discount: number,
  intraState: boolean
) {
  const rate = Number(product.sellingPrice || 0);      
  const gstRate = Number(product.gstRate || 0);        
  const taxType = product.taxType || "EXCLUSIVE";      

  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error(`Invalid selling price for ${product.name}.`);
  }

  if (
    !Number.isFinite(gstRate) ||
    ![0, 0.1, 0.25, 3, 5, 12, 18, 28].includes(gstRate)
  ) {
    throw new Error(`Invalid GST rate for ${product.name}.`);
  }

  const grossAmount = roundMoney(rate * quantity);     

  if (discount > grossAmount) {
    throw new Error(`Discount exceeds item amount for ${product.name}.`);
  }

  let taxableValue: number;
  let taxAmount: number;

  if (taxType === "INCLUSIVE") {
    const discountedGross = grossAmount - discount;    

    taxableValue =
      gstRate === 0
        ? discountedGross
        : discountedGross / (1 + gstRate / 100);       

    taxAmount = discountedGross - taxableValue;        
  } else {
    taxableValue = grossAmount - discount;
    taxAmount = taxableValue * gstRate / 100;
  }

  taxableValue = roundMoney(taxableValue);
  taxAmount = roundMoney(taxAmount);

  const cgstAmount = intraState
    ? roundMoney(taxAmount / 2)
    : 0;

  const sgstAmount = intraState
    ? roundMoney(taxAmount - cgstAmount)
    : 0;

  const igstAmount = intraState ? 0 : taxAmount;       

  const totalAmount = roundMoney(
    taxableValue + cgstAmount + sgstAmount + igstAmount
  );

  return {
    productId: product._id,
    productOwnerId: product.ownerId,
    productBusinessProfileId: product.businessProfileId,
    name: product.name,
    description: product.description || "",
    sku: product.sku || "",
    brand: String(product.brand || "").trim(),
    hsnSacCode: product.hsnSacCode || "",
    productType: product.productType || "GOODS",       
    quantity,
    unit: product.unit || "PCS",
    rate,
    discount: roundMoney(discount),
    gstRate,
    taxType,
    taxableValue,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalAmount,
  };
}

// GET: List sales orders
export async function GET(request: NextRequest) {      
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.sales.view"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const params = request.nextUrl.searchParams;       
    const search = (params.get("search") || "").trim();
    const businessProfileId = (params.get("businessProfileId") || "").trim();
    const status = (params.get("status") || "").trim();

    const page = Math.max(1, Number(params.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(params.get("limit")) || 20)   
    );

    const filter: any = {
      ownerId: admin.id,
    };

    if (businessProfileId) {
      if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
        return respond(false, "Invalid business profile.", null, 400);
      }

      filter.businessProfileId = businessProfileId;    
    }

    if (status) {
      if (!["DRAFT", "CONFIRMED", "INVOICED", "CANCELLED"].includes(status)) {
        return respond(false, "Invalid sales order status.", null, 400);
      }

      filter.status = status;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { orderNumber: { $regex: escaped, $options: "i" } },
        { "customerSnapshot.customerName": { $regex: escaped, $options: "i" } },
        { "customerSnapshot.businessName": { $regex: escaped, $options: "i" } },
      ];
    }

    const [orders, total] = await Promise.all([        
      BillingSalesOrder.find(filter)
        .sort({ orderDate: -1, createdAt: -1 })        
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingSalesOrder.countDocuments(filter),        
    ]);

    return respond(true, "Sales orders fetched successfully.", {
      orders,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("[SALES ORDERS GET]", error);        

    return respond(
      false,
      "Unable to fetch sales orders.",
      null,
      500
    );
  }
}

// POST: Create draft sales order
export async function POST(request: NextRequest) {     
  try {
    const admin = await requireAdminPermission(
      "admin.distributor.sales.manage"
    );

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const adminRecord = await User.findById(admin.id)
      .select("adminType")
      .lean();
    
    if (!adminRecord) {
      return respond(false, "Admin account not found.", null, 404);
    }
    
    const isPrimaryAdmin = adminRecord.adminType === "PRIMARY";
    
    const body = await request.json();

    const businessProfileId = String(body.businessProfileId || "");
    const customerId = String(body.customerId || "");  
    const orderDateInput = String(body.orderDate || "");
    const expectedDeliveryDateInput = String(
      body.expectedDeliveryDate || ""
    );

    if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return respond(false, "Select a valid business profile.", null, 400);
    }

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return respond(false, "Select a valid customer.", null, 400);
    }

    const orderDate = orderDateInput
      ? validDate(orderDateInput)
      : new Date();

    if (!orderDate) {
      return respond(false, "Enter a valid order date.", null, 400);
    }

    const expectedDeliveryDate = expectedDeliveryDateInput
      ? validDate(expectedDeliveryDateInput)
      : null;

    if (expectedDeliveryDateInput && !expectedDeliveryDate) {
      return respond(
        false,
        "Enter a valid expected delivery date.",       
        null,
        400
      );
    }

    if (
      expectedDeliveryDate &&
      expectedDeliveryDate.getTime() < orderDate.getTime()
    ) {
      return respond(
        false,
        "Expected delivery date cannot be before order date.",
        null,
        400
      );
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return respond(false, "Add at least one sales order item.", null, 400);
    }

    if (body.items.length > 100) {
      return respond(
        false,
        "Maximum 100 sales order items are allowed.",  
        null,
        400
      );
    }

    const [business, customer] = await Promise.all([   
      BusinessProfile.findOne({
        _id: businessProfileId,
        ownerId: admin.id,
        isActive: true,
      }).lean(),

      BillingCustomer.findOne({
        _id: customerId,
        ownerId: admin.id,
        businessProfileId,
        isActive: true,
      }).lean(),
    ]);

    if (!business) {
      return respond(false, "Active business profile not found.", null, 404);
    }

    if (!customer) {
      return respond(
        false,
        "Active customer not found for this business.",
        null,
        404
      );
    }

    const sellerStateCode = String(business.stateCode || "").trim();
    const customerStateCode = resolveIndianStateCode(
      customer.billingAddress?.state || "",
      customer.billingAddress?.stateCode || ""
    );

    if (
      !/^[0-9]{2}$/.test(sellerStateCode) ||
      !/^[0-9]{2}$/.test(customerStateCode)
    ) {
      return respond(
        false,
        "Seller and customer state codes are required for GST calculation.",
        null,
        400
      );
    }

    const intraState = sellerStateCode === customerStateCode;
    const supplyType = intraState ? "INTRA_STATE" : "INTER_STATE";

    // Validate and normalize all requested product lines before opening the transaction.
    const requestedItems: Array<{
      productId: string;
      quantity: number;
      discount: number;
    }> = [];

    for (const input of body.items) {
      const productId = String(input.productId || "");
      const quantity = Number(input.quantity);
      const discount = Number(input.discount || 0);

      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return respond(false, "Invalid product selected.", null, 400);
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        return respond(
          false,
          "Product quantity must be greater than zero.",
          null,
          400
        );
      }

      if (!Number.isFinite(discount) || discount < 0) {
        return respond(false, "Invalid item discount.", null, 400);
      }

      requestedItems.push({ productId, quantity, discount });
    }

    const uniqueProductIds = [...new Set(
      requestedItems.map((item) => item.productId)
    )].sort();

    const year = orderDate.getFullYear();

    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return respond(false, "Invalid sales order year.", null, 400);
    }

    const customerSnapshot = {
      customerName: customer.customerName,
      businessName: customer.businessName,
      customerType: customer.customerType,
      gstin: customer.gstin,
      phone: customer.phone,
      email: customer.email,
      billingAddress: customer.billingAddress,
      shippingAddress: customer.shippingAddress,
    };

    const session = await mongoose.startSession();
    let createdSalesOrder: any = null;

    try {
      await session.withTransaction(async () => {
        if (!session) {
          throw new Error("SALES_ORDER_SESSION_NOT_INITIALIZED");
        }

        // Touch all referenced products in the same transaction as draft creation.
        // This serializes identity PATCH operations against pending sales orders.
// Fetch products using server-side ownership authorization.
// PRIMARY Admin can access products across all owners.
// NORMAL Admin can access only their own products.
const productFilter: Record<string, any> = {
  _id: { $in: uniqueProductIds },
  isActive: true,
};

if (!isPrimaryAdmin) {
  productFilter.ownerId = admin.id;
}

const products = await BillingProduct.find(productFilter)
  .session(session)
  .lean();

if (products.length !== uniqueProductIds.length) {
  throw new Error("SALES_ORDER_PRODUCTS_UNAVAILABLE");
}

// Group products by their ORIGINAL owner and business profile.
// Never replace these identities with the current admin's identity.
const productGroups = new Map<
  string,
  {
    ownerId: string;
    businessProfileId: string;
    productIds: string[];
  }
>();

for (const product of products as any[]) {
  const productOwnerId = String(product.ownerId || "");
  const productBusinessProfileId = String(
    product.businessProfileId || ""
  );

  if (
    !mongoose.Types.ObjectId.isValid(productOwnerId) ||
    !mongoose.Types.ObjectId.isValid(productBusinessProfileId)
  ) {
    throw new ProductIdentityCoordinationError(
      `Invalid source ownership for product: ${product._id}`
    );
  }

  const groupKey = `${productOwnerId}:${productBusinessProfileId}`;

  const existingGroup = productGroups.get(groupKey);

  if (existingGroup) {
    existingGroup.productIds.push(String(product._id));
  } else {
    productGroups.set(groupKey, {
      ownerId: productOwnerId,
      businessProfileId: productBusinessProfileId,
      productIds: [String(product._id)],
    });
  }
}

// Coordinate each source owner's products independently.
// The existing strict helper remains unchanged.
for (const group of productGroups.values()) {
  await coordinateProductIdentity({
    productIds: group.productIds,
    ownerId: group.ownerId,
    businessProfileId: group.businessProfileId,
    session,
  });
}

        if (products.length !== uniqueProductIds.length) {
          throw new Error("SALES_ORDER_PRODUCTS_UNAVAILABLE");
        }

        const productMap = new Map(
          products.map((product: any) => [String(product._id), product])
        );

        const calculatedItems = requestedItems.map((input) => {
          const product = productMap.get(input.productId);

          if (!product) {
            throw new Error("SALES_ORDER_PRODUCTS_UNAVAILABLE");
          }

          return calculateItem(
            product,
            input.quantity,
            input.discount,
            intraState
          );
        });

        const subtotal = roundMoney(
          calculatedItems.reduce(
            (sum, item) => sum + item.rate * item.quantity,
            0
          )
        );

        const totalDiscount = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.discount, 0)
        );

        const taxableAmount = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.taxableValue, 0)
        );

        const totalCgst = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.cgstAmount, 0)
        );

        const totalSgst = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.sgstAmount, 0)
        );

        const totalIgst = roundMoney(
          calculatedItems.reduce((sum, item) => sum + item.igstAmount, 0)
        );

        const exactTotal = roundMoney(
          taxableAmount + totalCgst + totalSgst + totalIgst
        );

        const grandTotal = Math.round(exactTotal);
        const roundOff = roundMoney(grandTotal - exactTotal);

        // Number allocation and DRAFT creation are atomic with product coordination.
        const counter = await BillingSalesOrderCounter.findOneAndUpdate(
          {
            ownerId: admin.id,
            businessProfileId,
            year,
          },
          {
            $inc: { sequence: 1 },
            $setOnInsert: {
              ownerId: admin.id,
              businessProfileId,
              year,
            },
          },
          {
            upsert: true,
            returnDocument: "after",
            runValidators: true,
            session,
          }
        );

        if (!counter) {
          throw new Error("Unable to generate sales order number.");
        }

        const orderNumber =
          `SO-${year}-${String(counter.sequence).padStart(4, "0")}`;

        const [salesOrder] = await BillingSalesOrder.create(
          [
            {
              ownerId: admin.id,
              businessProfileId,
              customerId,
              orderNumber,
              orderDate,
              expectedDeliveryDate,
              customerSnapshot,
              placeOfSupply: customer.billingAddress?.state || "",
              placeOfSupplyStateCode: customerStateCode,
              supplyType,
              items: calculatedItems,
              subtotal,
              totalDiscount,
              taxableAmount,
              totalCgst,
              totalSgst,
              totalIgst,
              roundOff,
              grandTotal,
              status: "DRAFT",
              notes: String(body.notes || "").trim(),
              terms: String(
                body.terms || business.invoiceSettings?.terms || ""
              ).trim(),
            },
          ],
          { session }
        );

        createdSalesOrder = salesOrder;
      });
    } finally {
      await session.endSession();
    }

    if (!createdSalesOrder) {
      throw new Error("Unable to create draft sales order.");
    }

    return respond(
      true,
      "Draft sales order created successfully.",
      createdSalesOrder,
      201
    );
  } catch (error: any) {
    if (error?.message === "SALES_ORDER_PRODUCTS_UNAVAILABLE") {
      return respond(
        false,
        "One or more selected products are unavailable.",
        null,
        404
      );
    }

    if (error instanceof ProductIdentityCoordinationError) {
      return respond(false, error.message, null, 409);
    }

    if (error?.code === 11000) {
      return respond(
        false,
        "Duplicate sales order number. Please retry.",
        null,
        409
      );
    }

    if (error?.name === "ValidationError") {
      return respond(false, error.message, null, 400); 
    }

    console.error("[SALES ORDERS POST]", error);       

    return respond(
      false,
      "Unable to create sales order. Please try again.",
      null,
      500
    );
  }
}
