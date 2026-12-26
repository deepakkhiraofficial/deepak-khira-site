
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCreditNote from "@/models/BillingCreditNote";
import { requireSalesman } from "@/lib/auth";
import BillingProduct from "@/models/BillingProduct";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Period =
  | "today"
  | "last7days"
  | "thismonth"
  | "thisyear"
  | "overall";

type SalesLine = {
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate: Date;
  customerName: string;
  customerBusinessName: string;
  customerPhone: string;
  productId: string;
  productName: string;
  sku: string;
  brand: string;
  quantity: number;
  unit: string;
  grossSales: number;
  returns: number;
  netSales: number;
};

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getIndiaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";

  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
  };
}

function getIndiaDateString(date: Date) {
  const { year, month, day } = getIndiaDateParts(date);

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getIndiaDateBoundary(dateString: string) {
  return new Date(`${dateString}T00:00:00.000+05:30`);
}

function shiftDate(dateString: string, days: number) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));

  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function getDateFilter(period: Period) {
  if (period === "overall") {
    return null;
  }

  const today = getIndiaDateString(new Date());

  if (period === "today") {
    return {
      start: getIndiaDateBoundary(today),
      end: getIndiaDateBoundary(shiftDate(today, 1)),
    };
  }

  if (period === "last7days") {
    return {
      start: getIndiaDateBoundary(shiftDate(today, -6)),
      end: getIndiaDateBoundary(shiftDate(today, 1)),
    };
  }

  const { year, month } = getIndiaDateParts(new Date());

  if (period === "thismonth") {
    const start = `${year}-${String(month).padStart(2, "0")}-01`;
    const nextMonth =
      month === 12
        ? `${year + 1}-01-01`
        : `${year}-${String(month + 1).padStart(2, "0")}-01`;

    return {
      start: getIndiaDateBoundary(start),
      end: getIndiaDateBoundary(nextMonth),
    };
  }

  return {
    start: getIndiaDateBoundary(`${year}-01-01`),
    end: getIndiaDateBoundary(`${year + 1}-01-01`),
  };
}

function getCustomerDetails(snapshot: any) {
  const customer = snapshot || {};

  return {
    customerName: String(
      customer.customerName ||
        customer.name ||
        customer.contactPerson ||
        "Customer"
    ),
    customerBusinessName: String(
      customer.businessName ||
        customer.shopName ||
        customer.companyName ||
        ""
    ),
    customerPhone: String(
      customer.phone || customer.mobile || customer.contact || ""
    ),
  };
}

function getProductKey(item: any) {
  if (item.productId) {
    return String(item.productId);
  }

  return String(item.name || "").trim().toLowerCase();
}

export async function GET(request: NextRequest) {
  try {
    const authenticatedSalesman = await requireSalesman();

    if (!authenticatedSalesman) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 }
      );
    }

    await connectDB();

    const salesman = await User.findOne({
      _id: authenticatedSalesman.id,
      role: "salesman",
      isActive: true,
      isArchived: { $ne: true },
    }).select("_id ownerId businessProfileId assignedBrands").lean();

    if (
      !salesman ||
      !salesman.ownerId ||
      !salesman.businessProfileId ||
      !mongoose.isValidObjectId(salesman.ownerId) ||
      !mongoose.isValidObjectId(salesman.businessProfileId)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid salesman assignment." },
        { status: 403 }
      );
    }

    const admin = await User.findOne({
      _id: salesman.ownerId,
      role: "admin",
      isActive: { $ne: false },
    }).select("_id").lean();

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Assigned admin is unavailable." },
        { status: 403 }
      );
    }

    const businessProfile = await BusinessProfile.findOne({
      _id: salesman.businessProfileId,
      ownerId: admin._id,
      isActive: true,
    }).select("_id").lean();

    if (!businessProfile) {
      return NextResponse.json(
        { success: false, message: "Business profile is unavailable." },
        { status: 403 }
      );
    }

    const assignedBrands = Array.from(
      new Set(
        (salesman.assignedBrands || [])
          .map((brand: string) => String(brand).trim())
          .filter(Boolean)
          .map((brand: string) => brand.toLocaleLowerCase("en-IN"))
      )
    );

    if (assignedBrands.length === 0) {
      return NextResponse.json(
        {
          success: true,
          message: "No brands are assigned to this salesman.",
          period: "overall",
          assignedBrands: [],
          summary: {
            grossSales: 0,
            totalReturns: 0,
            netSales: 0,
            productsSold: 0,
            totalQuantity: 0,
            invoiceCount: 0,
          },
          brandWiseSales: [],
          salesHistory: [],
        },
        {
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const requestedPeriod = (
      request.nextUrl.searchParams.get("period") || "overall"
    ).toLowerCase() as Period;

    const allowedPeriods: Period[] = [
      "today",
      "last7days",
      "thismonth",
      "thisyear",
      "overall",
    ];

    if (!allowedPeriods.includes(requestedPeriod)) {
      return NextResponse.json(
        { success: false, message: "Invalid date filter." },
        { status: 400 }
      );
    }

    const dateFilter = getDateFilter(requestedPeriod);

    const invoiceFilter: Record<string, any> = {
      ownerId: admin._id,
      businessProfileId: businessProfile._id,
      status: "ISSUED",
    };

    if (dateFilter) {
      invoiceFilter.invoiceDate = {
        $gte: dateFilter.start,
        $lt: dateFilter.end,
      };
    }

    const invoices = await BillingInvoice.find(invoiceFilter)
      .select(
        "_id invoiceNumber invoiceDate customerSnapshot items"
      )
      .sort({ invoiceDate: -1 })
      .lean();

    const invoiceIds = invoices.map((invoice: any) => invoice._id);

    // Fetch only issued credit notes linked to the selected invoices.
    // Credit-note dates are intentionally not filtered here:
    // returns against these invoices must reduce their net sales.
    const creditNotes = invoiceIds.length
      ? await BillingCreditNote.find({
          ownerId: admin._id,
          businessProfileId: businessProfile._id,
          invoiceId: { $in: invoiceIds },
          status: "ISSUED",
        })
          .select("invoiceId items.invoiceItemIndex items.totalAmount")
          .lean()
      : [];

    // Map returned amounts to their exact original invoice item.
    const returnsByInvoiceItem = new Map<string, number>();

    for (const note of creditNotes as any[]) {
      const invoiceId = String(note.invoiceId);

      for (const item of note.items || []) {
        const itemIndex = Number(item.invoiceItemIndex);
        const amount = Number(item.totalAmount || 0);

        if (
          !Number.isInteger(itemIndex) ||
          itemIndex < 0 ||
          !Number.isFinite(amount) ||
          amount < 0
        ) {
          continue;
        }

        const key = `${invoiceId}:${itemIndex}`;

        returnsByInvoiceItem.set(
          key,
          roundMoney(
            (returnsByInvoiceItem.get(key) || 0) + amount
          )
        );
      }
    }

    const brandDisplayNames = new Map<string, string>();

    for (const brand of salesman.assignedBrands || []) {
      const original = String(brand).trim();

      if (original) {
        brandDisplayNames.set(
          original.toLocaleLowerCase("en-IN"),
          original
        );
      }
    }

    // Resolve missing legacy invoice-item brands using original products.
const productScopes = new Map<
string,
{
  ownerId: string;
  businessProfileId: string;
}
>();

const productIds = new Set<string>();

for (const invoice of invoices as any[]) {
for (const item of invoice.items || []) {
  if (!item.productId) continue;

  const productId = String(item.productId);

  const productOwnerId = String(
    item.productOwnerId || invoice.ownerId
  );

  const productBusinessProfileId = String(
    item.productBusinessProfileId || invoice.businessProfileId
  );

  if (
    !mongoose.isValidObjectId(productId) ||
    !mongoose.isValidObjectId(productOwnerId) ||
    !mongoose.isValidObjectId(productBusinessProfileId)
  ) {
    continue;
  }

  productIds.add(productId);

  const scopeKey = `${productOwnerId}:${productBusinessProfileId}`;

  productScopes.set(scopeKey, {
    ownerId: productOwnerId,
    businessProfileId: productBusinessProfileId,
  });
}
}

const productBrandByKey = new Map<string, string>();

if (productIds.size > 0 && productScopes.size > 0) {
const products = await BillingProduct.find({
  _id: {
    $in: Array.from(productIds).map(
      (id) => new mongoose.Types.ObjectId(id)
    ),
  },
  $or: Array.from(productScopes.values()).map((scope) => ({
    ownerId: new mongoose.Types.ObjectId(scope.ownerId),
    businessProfileId: new mongoose.Types.ObjectId(
      scope.businessProfileId
    ),
  })),
})
  .select("_id ownerId businessProfileId brand")
  .lean();

for (const product of products as any[]) {
  const key = [
    String(product._id),
    String(product.ownerId),
    String(product.businessProfileId),
  ].join(":");

  productBrandByKey.set(
    key,
    String(product.brand || "").trim()
  );
}
} 
    const salesHistory: SalesLine[] = [];

    for (const invoice of invoices as any[]) {
      const invoiceId = String(invoice._id);
      const customer = getCustomerDetails(invoice.customerSnapshot);

      for (let index = 0; index < (invoice.items || []).length; index++) {
        const item = invoice.items[index];
        const productOwnerId = String(
            item.productOwnerId || invoice.ownerId
          );
          
          const productBusinessProfileId = String(
            item.productBusinessProfileId || invoice.businessProfileId
          );
          
          const productKey = [
            String(item.productId || ""),
            productOwnerId,
            productBusinessProfileId,
          ].join(":");
          
          const resolvedBrand =
            String(item.brand || "").trim() ||
            productBrandByKey.get(productKey) ||
            "";
          
          const normalizedBrand = resolvedBrand
            .trim()
            .toLocaleLowerCase("en-IN");

        if (!brandDisplayNames.has(normalizedBrand)) {
          continue;
        }

        const quantity = Number(item.quantity || 0);
        const grossSales = Number(item.totalAmount || 0);

        if (
          !Number.isFinite(quantity) ||
          quantity <= 0 ||
          !Number.isFinite(grossSales) ||
          grossSales < 0
        ) {
          continue;
        }

        const returnedAmount =
          returnsByInvoiceItem.get(`${invoiceId}:${index}`) || 0;

        const returns = roundMoney(
          Math.min(grossSales, returnedAmount)
        );

        salesHistory.push({
          invoiceId,
          invoiceNumber: String(invoice.invoiceNumber || ""),
          invoiceDate: invoice.invoiceDate,
          ...customer,
          productId: item.productId ? String(item.productId) : "",
          productName: String(item.name || ""),
          sku: String(item.sku || ""),
          brand:
             brandDisplayNames.get(normalizedBrand) ||
                resolvedBrand,
          quantity,
          unit: String(item.unit || "PCS"),
          grossSales: roundMoney(grossSales),
          returns,
          netSales: roundMoney(grossSales - returns),
        });
      }
    }

    const brandSummary = new Map<
      string,
      {
        brand: string;
        grossSales: number;
        totalReturns: number;
        netSales: number;
        totalQuantity: number;
        products: Set<string>;
        invoices: Set<string>;
      }
    >();

    const allProducts = new Set<string>();
    const allInvoices = new Set<string>();

    let grossSales = 0;
    let totalReturns = 0;
    let totalQuantity = 0;

    for (const line of salesHistory) {
      grossSales += line.grossSales;
      totalReturns += line.returns;
      totalQuantity += line.quantity;

      allProducts.add(
        `${line.brand.toLocaleLowerCase("en-IN")}:${getProductKey({
          productId: line.productId,
          name: line.productName,
        })}`
      );

      allInvoices.add(line.invoiceId);

      const brandKey = line.brand.toLocaleLowerCase("en-IN");

      if (!brandSummary.has(brandKey)) {
        brandSummary.set(brandKey, {
          brand: line.brand,
          grossSales: 0,
          totalReturns: 0,
          netSales: 0,
          totalQuantity: 0,
          products: new Set<string>(),
          invoices: new Set<string>(),
        });
      }

      const summary = brandSummary.get(brandKey)!;

      summary.grossSales += line.grossSales;
      summary.totalReturns += line.returns;
      summary.netSales += line.netSales;
      summary.totalQuantity += line.quantity;

      summary.products.add(
        getProductKey({
          productId: line.productId,
          name: line.productName,
        })
      );

      summary.invoices.add(line.invoiceId);
    }

    const brandWiseSales = Array.from(brandSummary.values())
      .map((brand) => ({
        brand: brand.brand,
        productsSold: brand.products.size,
        totalQuantity: roundMoney(brand.totalQuantity),
        invoiceCount: brand.invoices.size,
        grossSales: roundMoney(brand.grossSales),
        totalReturns: roundMoney(brand.totalReturns),
        netSales: roundMoney(brand.netSales),
      }))
      .sort((a, b) => b.netSales - a.netSales);

    const finalGrossSales = roundMoney(grossSales);
    const finalReturns = roundMoney(totalReturns);

    return NextResponse.json(
      {
        success: true,
        message: "Sales performance fetched successfully.",
        period: requestedPeriod,
        assignedBrands: Array.from(brandDisplayNames.values()),
        summary: {
          grossSales: finalGrossSales,
          totalReturns: finalReturns,
          netSales: roundMoney(finalGrossSales - finalReturns),
          productsSold: allProducts.size,
          totalQuantity: roundMoney(totalQuantity),
          invoiceCount: allInvoices.size,
        },
        brandWiseSales,
        salesHistory,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          Pragma: "no-cache",
        },
      }
    );
  } catch (error) {
    console.error("[SALESMAN SALES PERFORMANCE GET]", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch sales performance.",
      },
      { status: 500 }
    );
  }
}
