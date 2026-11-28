
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingPurchase from "@/models/BillingPurchase";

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

function validDate(value: string | null, endOfDay = false) {
  if (!value) return null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`
  );

  if (Number.isNaN(date.getTime())) return null;

  return date;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function GET(request: NextRequest) {
  try {
    await connectDB();

    const admin = await getAuthUser("admin-token");

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(false, "Unauthorized admin access.", null, 401);
    }

    const params = request.nextUrl.searchParams;

    const from = params.get("from");
    const to = params.get("to");
    const businessProfileId = params.get("businessProfileId");
    const supplierId = params.get("supplierId");

    const startDate = validDate(from);
    const endDate = validDate(to, true);

    if (from && !startDate) {
      return respond(false, "Invalid start date. Use YYYY-MM-DD.", null, 400);
    }

    if (to && !endDate) {
      return respond(false, "Invalid end date. Use YYYY-MM-DD.", null, 400);
    }

    if (startDate && endDate && startDate > endDate) {
      return respond(false, "Start date cannot be after end date.", null, 400);
    }

    const filter: Record<string, any> = {
      ownerId: admin.id,
      purchaseStatus: "RECEIVED",
    };

    if (businessProfileId) {
      if (!mongoose.Types.ObjectId.isValid(businessProfileId)) {
        return respond(false, "Invalid business profile ID.", null, 400);
      }

      filter.businessProfileId = businessProfileId;
    }

    if (supplierId) {
      if (!mongoose.Types.ObjectId.isValid(supplierId)) {
        return respond(false, "Invalid supplier ID.", null, 400);
      }

      filter.supplierId = supplierId;
    }

    if (startDate || endDate) {
      filter.purchaseDate = {};

      if (startDate) filter.purchaseDate.$gte = startDate;
      if (endDate) filter.purchaseDate.$lte = endDate;
    }

    const purchases = await BillingPurchase.find(filter)
      .sort({ purchaseDate: -1, createdAt: -1 })
      .lean();

    let totalPurchase = 0;
    let totalTaxableValue = 0;
    let totalDiscount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;
    let totalGst = 0;
    let totalPaid = 0;
    let totalOutstanding = 0;

    const monthlyMap = new Map<string, any>();
    const supplierMap = new Map<string, any>();

    for (const purchase of purchases as any[]) {
      const grandTotal = Number(purchase.grandTotal || 0);
      const taxableValue = Number(purchase.taxableValue || 0);
      const discount = Number(purchase.totalDiscount || 0);
      const cgst = Number(purchase.totalCgst || 0);
      const sgst = Number(purchase.totalSgst || 0);
      const igst = Number(purchase.totalIgst || 0);
      const gst = Number(purchase.totalTax || 0);
      const paid = Number(purchase.amountPaid || 0);
      const balance = Number(purchase.balanceDue || 0);

      totalPurchase += grandTotal;
      totalTaxableValue += taxableValue;
      totalDiscount += discount;
      totalCgst += cgst;
      totalSgst += sgst;
      totalIgst += igst;
      totalGst += gst;
      totalPaid += paid;
      totalOutstanding += balance;

      const purchaseDate = new Date(purchase.purchaseDate);
      const monthKey = `${purchaseDate.getFullYear()}-${String(
        purchaseDate.getMonth() + 1
      ).padStart(2, "0")}`;

      const monthLabel = purchaseDate.toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      });

      const month = monthlyMap.get(monthKey) || {
        month: monthKey,
        label: monthLabel,
        bills: 0,
        purchaseAmount: 0,
        taxableValue: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalGst: 0,
      };

      month.bills += 1;
      month.purchaseAmount += grandTotal;
      month.taxableValue += taxableValue;
      month.cgst += cgst;
      month.sgst += sgst;
      month.igst += igst;
      month.totalGst += gst;

      monthlyMap.set(monthKey, month);

      const supplierKey = String(purchase.supplierId);

      const supplierName =
        purchase.supplier?.supplierName ||
        purchase.supplier?.companyName ||
        "Unknown Supplier";

      const supplier = supplierMap.get(supplierKey) || {
        supplierId: supplierKey,
        supplierName,
        gstin: purchase.supplier?.gstin || "",
        bills: 0,
        purchaseAmount: 0,
        gstAmount: 0,
        amountPaid: 0,
        balanceDue: 0,
      };

      supplier.bills += 1;
      supplier.purchaseAmount += grandTotal;
      supplier.gstAmount += gst;
      supplier.amountPaid += paid;
      supplier.balanceDue += balance;

      supplierMap.set(supplierKey, supplier);
    }

    const monthly = Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((item) => ({
        ...item,
        purchaseAmount: roundMoney(item.purchaseAmount),
        taxableValue: roundMoney(item.taxableValue),
        cgst: roundMoney(item.cgst),
        sgst: roundMoney(item.sgst),
        igst: roundMoney(item.igst),
        totalGst: roundMoney(item.totalGst),
      }));

    const supplierWise = Array.from(supplierMap.values())
      .sort((a, b) => b.purchaseAmount - a.purchaseAmount)
      .map((item) => ({
        ...item,
        purchaseAmount: roundMoney(item.purchaseAmount),
        gstAmount: roundMoney(item.gstAmount),
        amountPaid: roundMoney(item.amountPaid),
        balanceDue: roundMoney(item.balanceDue),
      }));

    return respond(
      true,
      "Purchase reports fetched successfully.",
      {
        filters: {
          from: from || null,
          to: to || null,
          businessProfileId: businessProfileId || null,
          supplierId: supplierId || null,
        },

        summary: {
          totalBills: purchases.length,
          totalPurchase: roundMoney(totalPurchase),
          totalDiscount: roundMoney(totalDiscount),
          taxableValue: roundMoney(totalTaxableValue),
          cgst: roundMoney(totalCgst),
          sgst: roundMoney(totalSgst),
          igst: roundMoney(totalIgst),
          totalGst: roundMoney(totalGst),
          amountPaid: roundMoney(totalPaid),
          outstanding: roundMoney(totalOutstanding),
        },

        monthly,
        supplierWise,
      }
    );
  } catch (error) {
    console.error("[PURCHASE REPORT GET]", error);

    return respond(
      false,
      "Unable to generate purchase reports.",
      null,
      500
    );
  }
}
