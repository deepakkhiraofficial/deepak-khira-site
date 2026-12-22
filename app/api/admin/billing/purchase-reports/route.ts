
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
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
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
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

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  // Reject impossible calendar dates such as 2026-02-31.
  if (date.toISOString().slice(0, 10) !== value) {
    return null;
  }

  return date;
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function GET(request: NextRequest) {
  try {
    await connectDB();

    // 1. Admin authentication
    const admin = await getAuthUser("admin-token");

    if (
      !admin ||
      admin.role !== "admin" ||
      !mongoose.Types.ObjectId.isValid(admin.id)
    ) {
      return respond(
        false,
        "Unauthorized admin access.",
        null,
        401
      );
    }

    const ownerId = new mongoose.Types.ObjectId(admin.id);
    const params = request.nextUrl.searchParams;

    // 2. Request filters
    const from = params.get("from");
    const to = params.get("to");
    const rawBusinessProfileId = params.get("businessProfileId");
    const rawSupplierId = params.get("supplierId");

    // 3. Business Profile ID is mandatory
    if (
      !rawBusinessProfileId ||
      !mongoose.Types.ObjectId.isValid(rawBusinessProfileId)
    ) {
      return respond(
        false,
        "A valid Business Profile ID is required.",
        null,
        400
      );
    }

    const profileId = new mongoose.Types.ObjectId(
      rawBusinessProfileId
    );

    // 4. Verify profile ownership and active status
    const businessProfile = await BusinessProfile.findOne({
      _id: profileId,
      ownerId,
      isActive: true,
    })
      .select("_id")
      .lean();

    if (!businessProfile) {
      return respond(
        false,
        "Business Profile not found or inactive.",
        null,
        404
      );
    }

    // 5. Date validation
    const startDate = validDate(from);
    const endDate = validDate(to, true);

    if (from && !startDate) {
      return respond(
        false,
        "Invalid start date. Use YYYY-MM-DD.",
        null,
        400
      );
    }

    if (to && !endDate) {
      return respond(
        false,
        "Invalid end date. Use YYYY-MM-DD.",
        null,
        400
      );
    }

    if (startDate && endDate && startDate > endDate) {
      return respond(
        false,
        "Start date cannot be after end date.",
        null,
        400
      );
    }

    // 6. Mandatory owner + business profile isolation
    const filter: Record<string, any> = {
      ownerId,
      businessProfileId: profileId,
      purchaseStatus: "RECEIVED",
    };

    // 7. Optional supplier filter
    if (rawSupplierId) {
      if (!mongoose.Types.ObjectId.isValid(rawSupplierId)) {
        return respond(
          false,
          "Invalid supplier ID.",
          null,
          400
        );
      }

      filter.supplierId = new mongoose.Types.ObjectId(
        rawSupplierId
      );
    }

    // 8. Optional purchase date range
    if (startDate || endDate) {
      filter.purchaseDate = {};

      if (startDate) {
        filter.purchaseDate.$gte = startDate;
      }

      if (endDate) {
        filter.purchaseDate.$lte = endDate;
      }
    }

    // 9. Fetch only selected profile purchases
    const purchases = await BillingPurchase.find(filter)
      .sort({
        purchaseDate: -1,
        createdAt: -1,
      })
      .lean();

    // 10. Summary calculations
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

      // Monthly aggregation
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

      // Supplier aggregation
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

    // 11. Format monthly report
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

    // 12. Format supplier-wise report
    const supplierWise = Array.from(supplierMap.values())
      .sort((a, b) => b.purchaseAmount - a.purchaseAmount)
      .map((item) => ({
        ...item,
        purchaseAmount: roundMoney(item.purchaseAmount),
        gstAmount: roundMoney(item.gstAmount),
        amountPaid: roundMoney(item.amountPaid),
        balanceDue: roundMoney(item.balanceDue),
      }));

    // 13. Final response
    return respond(
      true,
      "Purchase reports fetched successfully.",
      {
        filters: {
          from: from || null,
          to: to || null,
          businessProfileId: profileId.toString(),
          supplierId: rawSupplierId || null,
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
