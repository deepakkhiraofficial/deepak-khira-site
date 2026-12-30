import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import BillingInvoice from "@/models/BillingInvoice";
import BillingCreditNote from "@/models/BillingCreditNote";
import SalesmanVisit from "@/models/SalesmanVisit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIME_ZONE_OFFSET = "+05:30";
const MAX_SALESMEN = 500;

type DateRange = { start: Date; end: Date };
type PlainRecord = Record<string, unknown>;

type SalesmanMetric = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isArchived: boolean;
  assignedBrands: string[];
  sales: number;
  returns: number;
  netSales: number;
  invoiceCount: number;
  productsSold: number;
  totalQuantity: number;
  totalVisits: number;
  completedVisits: number;
  inProgressVisits: number;
  cancelledVisits: number;
  gpsCaptured: number;
  orderReceived: number;
  paymentCollected: number;
  followUp: number;
  completionRate: number;
};

function respond(
  success: boolean,
  message: string,
  data: unknown = null,
  status = 200
) {
  return NextResponse.json(
    { success, message, data },
    {
      status,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    }
  );
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeBrand(value: unknown): string {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-IN")
    : "";
}

function parseDate(value: string, endOfDay = false): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}${TIME_ZONE_OFFSET}`
  );
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateKeyInIndia(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value || "";
  const month = parts.find((part) => part.type === "month")?.value || "";
  return `${year}-${month}`;
}

function customerName(snapshot: unknown): string {
  if (!snapshot || typeof snapshot !== "object") return "Customer";
  const record = snapshot as PlainRecord;
  return String(
    record.customerName || record.name || record.contactPerson || "Customer"
  );
}

function toNumber(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdminPermission("admin.distributor.salesmen.view");

    if (
      !admin?.id ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    await connectDB();

    const profile = await BusinessProfile.findOne({
      ownerId: new mongoose.Types.ObjectId(admin.id),
      isActive: true,
    })
      .sort({ isDefault: -1, createdAt: 1 })
      .select("_id legalName tradeName")
      .lean();

    if (!profile) {
      return respond(false, "No active Business Profile found.", null, 404);
    }

    const params = request.nextUrl.searchParams;
    const fromValue = (params.get("from") || "").trim();
    const toValue = (params.get("to") || "").trim();
    const selectedSalesmanId = (params.get("salesmanId") || "").trim();

    let dateRange: DateRange | null = null;
    if (fromValue || toValue) {
      const start = fromValue ? parseDate(fromValue) : null;
      const end = toValue ? parseDate(toValue, true) : null;
      if ((fromValue && !start) || (toValue && !end)) {
        return respond(false, "Invalid date range.", null, 400);
      }
      if (start && end && start > end) {
        return respond(false, "Start date cannot be after end date.", null, 400);
      }
      dateRange = {
        start: start || new Date("2000-01-01T00:00:00.000Z"),
        end: end || new Date("2101-01-01T00:00:00.000Z"),
      };
    }

    if (selectedSalesmanId && !mongoose.Types.ObjectId.isValid(selectedSalesmanId)) {
      return respond(false, "Invalid salesman selection.", null, 400);
    }

    const baseScope = {
      ownerId: new mongoose.Types.ObjectId(admin.id),
      businessProfileId: profile._id,
    };

    const allSalesmen = await User.find({
      ...baseScope,
      role: "salesman",
      isArchived: { $ne: true },
    })
      .select("_id name email isActive isArchived assignedBrands")
      .sort({ name: 1 })
      .limit(MAX_SALESMEN)
      .lean();

    const brandOwners = new Map<string, string[]>();
    for (const salesman of allSalesmen) {
      if (salesman.isActive === false) continue;
      for (const rawBrand of salesman.assignedBrands || []) {
        const brand = normalizeBrand(rawBrand);
        if (!brand) continue;
        const owners = brandOwners.get(brand) || [];
        owners.push(String(salesman._id));
        brandOwners.set(brand, owners);
      }
    }

    const salesmen = selectedSalesmanId
      ? allSalesmen.filter((salesman) => String(salesman._id) === selectedSalesmanId)
      : allSalesmen;

    const brandConflicts = Array.from(brandOwners.entries())
      .filter(([, owners]) => owners.length > 1)
      .map(([brand, owners]) => ({ brand, salesmanIds: owners }));
    const conflictedBrands = new Set(brandConflicts.map((item) => item.brand));

    const invoiceDateFilter = dateRange
      ? { invoiceDate: { $gte: dateRange.start, $lte: dateRange.end } }
      : {};
    const visitDateFilter = dateRange
      ? { visitDate: { $gte: dateRange.start, $lte: dateRange.end } }
      : {};

    const [invoices, visits] = await Promise.all([
      BillingInvoice.find({ ...baseScope, status: "ISSUED", ...invoiceDateFilter })
        .select("_id invoiceNumber invoiceDate customerSnapshot items")
        .sort({ invoiceDate: -1 })
        .lean(),
      SalesmanVisit.find({ ...baseScope, ...visitDateFilter })
        .select("_id salesmanId visitDate checkInAt checkOutAt status outcome location")
        .sort({ visitDate: -1 })
        .lean(),
    ]);

    const invoiceIds = invoices.map((invoice) => invoice._id);
    const creditNotes = invoiceIds.length
      ? await BillingCreditNote.find({
          ...baseScope,
          invoiceId: { $in: invoiceIds },
          status: "ISSUED",
        })
          .select("invoiceId items.invoiceItemIndex items.totalAmount")
          .lean()
      : [];

    const returnsByInvoiceItem = new Map<string, number>();
    for (const note of creditNotes) {
      const invoiceId = String(note.invoiceId);
      for (const item of note.items || []) {
        const index = Number(item.invoiceItemIndex);
        const amount = toNumber(item.totalAmount);
        if (!Number.isInteger(index) || index < 0 || amount < 0) continue;
        const key = `${invoiceId}:${index}`;
        returnsByInvoiceItem.set(
          key,
          roundMoney((returnsByInvoiceItem.get(key) || 0) + amount)
        );
      }
    }

    const metricMap = new Map<string, SalesmanMetric>();
    for (const salesman of salesmen) {
      const id = String(salesman._id);
      metricMap.set(id, {
        id,
        name: String(salesman.name || "Salesman"),
        email: String(salesman.email || ""),
        isActive: salesman.isActive !== false,
        isArchived: salesman.isArchived === true,
        assignedBrands: Array.from(
          new Set((salesman.assignedBrands || []).map((brand: string) => String(brand).trim()).filter(Boolean))
        ),
        sales: 0,
        returns: 0,
        netSales: 0,
        invoiceCount: 0,
        productsSold: 0,
        totalQuantity: 0,
        totalVisits: 0,
        completedVisits: 0,
        inProgressVisits: 0,
        cancelledVisits: 0,
        gpsCaptured: 0,
        orderReceived: 0,
        paymentCollected: 0,
        followUp: 0,
        completionRate: 0,
      });
    }

    const productSets = new Map<string, Set<string>>();
    const invoiceSets = new Map<string, Set<string>>();
    const brandTotals = new Map<string, {
      brand: string;
      salesmanId: string;
      salesmanName: string;
      sales: number;
      returns: number;
      netSales: number;
      quantity: number;
      invoiceIds: Set<string>;
    }>();
    const monthlyTotals = new Map<string, number>();
    const recentSales: Array<{
      invoiceId: string;
      invoiceNumber: string;
      invoiceDate: Date;
      customer: string;
      salesmanId: string;
      salesmanName: string;
      brand: string;
      productName: string;
      quantity: number;
      grossSales: number;
      returns: number;
      netSales: number;
    }> = [];

    for (const invoice of invoices) {
      const invoiceId = String(invoice._id);
      for (let itemIndex = 0; itemIndex < (invoice.items || []).length; itemIndex++) {
        const item = invoice.items[itemIndex];
        const brandKey = normalizeBrand(item.brand);
        if (!brandKey || conflictedBrands.has(brandKey)) continue;
        const salesmanId = brandOwners.get(brandKey)?.[0];
        if (!salesmanId) continue;
        const metric = metricMap.get(salesmanId);
        if (!metric) continue;

        const quantity = toNumber(item.quantity);
        const gross = toNumber(item.totalAmount);
        if (quantity <= 0 || gross < 0) continue;

        const returned = Math.min(
          gross,
          returnsByInvoiceItem.get(`${invoiceId}:${itemIndex}`) || 0
        );
        const net = roundMoney(gross - returned);
        metric.sales += gross;
        metric.returns += returned;
        metric.netSales += net;
        metric.totalQuantity += quantity;

        const productKey = String(item.productId || item.name || "unknown");
        const products = productSets.get(salesmanId) || new Set<string>();
        products.add(`${brandKey}:${productKey}`);
        productSets.set(salesmanId, products);

        const assignedInvoices = invoiceSets.get(salesmanId) || new Set<string>();
        assignedInvoices.add(invoiceId);
        invoiceSets.set(salesmanId, assignedInvoices);

        const assignedBrand = metric.assignedBrands.find(
          (candidate) => normalizeBrand(candidate) === brandKey
        ) || String(item.brand || "");
        const brandRow = brandTotals.get(brandKey) || {
          brand: assignedBrand,
          salesmanId,
          salesmanName: metric.name,
          sales: 0,
          returns: 0,
          netSales: 0,
          quantity: 0,
          invoiceIds: new Set<string>(),
        };
        brandRow.sales += gross;
        brandRow.returns += returned;
        brandRow.netSales += net;
        brandRow.quantity += quantity;
        brandRow.invoiceIds.add(invoiceId);
        brandTotals.set(brandKey, brandRow);

        const monthKey = dateKeyInIndia(new Date(invoice.invoiceDate));
        monthlyTotals.set(monthKey, (monthlyTotals.get(monthKey) || 0) + net);

        recentSales.push({
          invoiceId,
          invoiceNumber: String(invoice.invoiceNumber || ""),
          invoiceDate: new Date(invoice.invoiceDate),
          customer: customerName(invoice.customerSnapshot),
          salesmanId,
          salesmanName: metric.name,
          brand: assignedBrand,
          productName: String(item.name || "Product"),
          quantity,
          grossSales: roundMoney(gross),
          returns: roundMoney(returned),
          netSales: net,
        });
      }
    }

    for (const [id, metric] of metricMap.entries()) {
      metric.sales = roundMoney(metric.sales);
      metric.returns = roundMoney(metric.returns);
      metric.netSales = roundMoney(metric.netSales);
      metric.totalQuantity = roundMoney(metric.totalQuantity);
      metric.invoiceCount = invoiceSets.get(id)?.size || 0;
      metric.productsSold = productSets.get(id)?.size || 0;
    }

    for (const visit of visits) {
      const salesmanId = String(visit.salesmanId);
      const metric = metricMap.get(salesmanId);
      if (!metric) continue;
      metric.totalVisits += 1;
      if (visit.status === "COMPLETED") metric.completedVisits += 1;
      else if (visit.status === "IN_PROGRESS") metric.inProgressVisits += 1;
      else if (visit.status === "CANCELLED") metric.cancelledVisits += 1;
      if (
        Number.isFinite(Number(visit.location?.latitude)) &&
        Number.isFinite(Number(visit.location?.longitude))
      ) metric.gpsCaptured += 1;
      if (visit.outcome === "ORDER_RECEIVED") metric.orderReceived += 1;
      if (visit.outcome === "PAYMENT_COLLECTED") metric.paymentCollected += 1;
      if (visit.outcome === "FOLLOW_UP") metric.followUp += 1;
    }

    const salesmanRows = Array.from(metricMap.values())
      .map((metric) => ({
        ...metric,
        completionRate: metric.totalVisits
          ? roundMoney((metric.completedVisits / metric.totalVisits) * 100)
          : 0,
      }))
      .sort((a, b) => b.netSales - a.netSales || b.completedVisits - a.completedVisits);

    const summary = salesmanRows.reduce(
      (total, row) => ({
        sales: roundMoney(total.sales + row.sales),
        returns: roundMoney(total.returns + row.returns),
        netSales: roundMoney(total.netSales + row.netSales),
        invoices: total.invoices + row.invoiceCount,
        quantity: roundMoney(total.quantity + row.totalQuantity),
        visits: total.visits + row.totalVisits,
        completedVisits: total.completedVisits + row.completedVisits,
        gpsCaptured: total.gpsCaptured + row.gpsCaptured,
        activeSalesmen: total.activeSalesmen + (row.isActive ? 1 : 0),
      }),
      {
        sales: 0, returns: 0, netSales: 0, invoices: 0, quantity: 0,
        visits: 0, completedVisits: 0, gpsCaptured: 0, activeSalesmen: 0,
      }
    );

    const brandWiseSales = Array.from(brandTotals.values())
      .map((row) => ({
        brand: row.brand,
        salesmanId: row.salesmanId,
        salesmanName: row.salesmanName,
        sales: roundMoney(row.sales),
        returns: roundMoney(row.returns),
        netSales: roundMoney(row.netSales),
        quantity: roundMoney(row.quantity),
        invoiceCount: row.invoiceIds.size,
      }))
      .sort((a, b) => b.netSales - a.netSales);

    const monthlyTrend = Array.from(monthlyTotals.entries())
      .map(([month, netSales]) => ({ month, netSales: roundMoney(netSales) }))
      .sort((a, b) => a.month.localeCompare(b.month));

    recentSales.sort((a, b) => b.invoiceDate.getTime() - a.invoiceDate.getTime());

    return respond(true, "Salesman performance fetched successfully.", {
      businessProfile: {
        id: String(profile._id),
        legalName: String(profile.legalName || ""),
        tradeName: String(profile.tradeName || ""),
      },
      range: {
        from: fromValue || null,
        to: toValue || null,
      },
      attribution: "ASSIGNED_BRAND",
      summary,
      salesmen: salesmanRows,
      brandWiseSales,
      monthlyTrend,
      recentSales: recentSales.slice(0, 100),
      brandConflicts: brandConflicts.map((conflict) => ({
        brand: conflict.brand,
        salesmanCount: conflict.salesmanIds.length,
      })),
      warnings: brandConflicts.length
        ? ["Some brands are assigned to multiple active salesmen. Sales for those brands were excluded to prevent double counting."]
        : [],
    });
  } catch (error) {
    console.error("[ADMIN SALESMAN PERFORMANCE GET]", error);
    return respond(false, "Unable to fetch salesman performance.", null, 500);
  }
}
