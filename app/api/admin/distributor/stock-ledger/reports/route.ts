import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingProduct from "@/models/BillingProduct";  
import BillingStockLedger from "@/models/BillingStockLedger";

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
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}

function parseISTDate(value: string, endOfDay = false): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null; 

  const date = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`
  );

  if (
    Number.isNaN(date.getTime()) ||
    date.toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    }) !== value
  ) {
    return null;
  }

  return date;
}

function roundQuantity(value: number) {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export async function GET(request: NextRequest) {      
  try {
    // 1. Admin authentication and permission check
    const admin = await requireAdminPermission(
      "admin.distributor.stock-ledger.view"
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
    const businessProfileId = params.get("businessProfileId");

    if (
      !businessProfileId ||
      !mongoose.Types.ObjectId.isValid(businessProfileId)
    ) {
      return respond(
        false,
        "A valid business profile is required.",       
        null,
        400
      );
    }

    const ownerId = new mongoose.Types.ObjectId(admin.id);
    const profileId = new mongoose.Types.ObjectId(businessProfileId);

    // 2. Verify selected business profile
    const profile = await BusinessProfile.findOne({    
      _id: profileId,
      ownerId,
      isActive: true,
    })
      .select("_id legalName tradeName registrationType")
      .lean();

    if (!profile) {
      return respond(false, "Business profile not found or inactive.", null, 404);
    }

    // 3. Optional IST date filters
    const from = params.get("from");
    const to = params.get("to");

    const movementDate: Record<string, Date> = {};     

    if (from) {
      const start = parseISTDate(from);

      if (!start) {
        return respond(false, "Invalid from date. Use YYYY-MM-DD.", null, 400);
      }

      movementDate.$gte = start;
    }

    if (to) {
      const end = parseISTDate(to, true);

      if (!end) {
        return respond(false, "Invalid to date. Use YYYY-MM-DD.", null, 400);
      }

      movementDate.$lte = end;
    }

    if (
      movementDate.$gte &&
      movementDate.$lte &&
      movementDate.$gte > movementDate.$lte
    ) {
      return respond(false, "From date cannot be after to date.", null, 400);
    }

    const filter: Record<string, unknown> = {
      ownerId,
      businessProfileId: profileId,
    };

    if (Object.keys(movementDate).length) {
      filter.movementDate = movementDate;
    }

    // 4. Run report aggregations
    const [
      movementSummary,
      dailySummary,
      productSummary,
      adjustmentRecords,
      totalRecords,
    ] = await Promise.all([
      // Movement-wise totals
      BillingStockLedger.aggregate([
        { $match: filter },
        {
          $group: {
            _id: "$movementType",
            totalIn: { $sum: "$quantityIn" },
            totalOut: { $sum: "$quantityOut" },        
            recordCount: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Date-wise movement totals (Indian calendar)   
      BillingStockLedger.aggregate([
        { $match: filter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$movementDate",
                timezone: "Asia/Kolkata",
              },
            },
            totalIn: { $sum: "$quantityIn" },
            totalOut: { $sum: "$quantityOut" },        
            recordCount: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // Product-wise movement totals
      BillingStockLedger.aggregate([
        { $match: filter },
        {
          $group: {
            _id: "$productId",
            purchaseIn: {
              $sum: {
                $cond: [
                  { $eq: ["$movementType", "PURCHASE"] },
                  "$quantityIn",
                  0,
                ],
              },
            },
            salesOut: {
              $sum: {
                $cond: [
                  { $eq: ["$movementType", "SALE"] },  
                  "$quantityOut",
                  0,
                ],
              },
            },
            purchaseReturnOut: {
              $sum: {
                $cond: [
                  { $eq: ["$movementType", "PURCHASE_RETURN"] },
                  "$quantityOut",
                  0,
                ],
              },
            },
            salesReturnIn: {
              $sum: {
                $cond: [
                  { $eq: ["$movementType", "SALE_RETURN"] },
                  "$quantityIn",
                  0,
                ],
              },
            },
            adjustmentIn: {
              $sum: {
                $cond: [
                  { $eq: ["$movementType", "ADJUSTMENT_IN"] },
                  "$quantityIn",
                  0,
                ],
              },
            },
            adjustmentOut: {
              $sum: {
                $cond: [
                  { $eq: ["$movementType", "ADJUSTMENT_OUT"] },
                  "$quantityOut",
                  0,
                ],
              },
            },
            openingIn: {
              $sum: {
                $cond: [
                  { $eq: ["$movementType", "OPENING"] },
                  "$quantityIn",
                  0,
                ],
              },
            },
            totalIn: { $sum: "$quantityIn" },
            totalOut: { $sum: "$quantityOut" },        
            recordCount: { $sum: 1 },
          },
        },
        { $sort: { totalOut: -1, totalIn: -1 } },      
      ]),

      // Manual stock-out records with their reasons   
      BillingStockLedger.find({
        ...filter,
        movementType: "ADJUSTMENT_OUT",
      })
        .select(
          "productId referenceNumber quantityOut balanceAfter unit movementDate notes"
        )
        .populate({
          path: "productId",
          select: "name sku brand",
        })
        .sort({ movementDate: -1, _id: -1 })
        .limit(200)
        .lean(),

      BillingStockLedger.countDocuments(filter),       
    ]);

    // 5. Fetch current product details within the same profile
    const productIds = productSummary.map((item: any) => item._id);

    const products = productIds.length
      ? await BillingProduct.find({
          _id: { $in: productIds },
          ownerId,
          businessProfileId: profileId,
          productType: "GOODS",
        })
          .select("_id name sku brand unit currentStock")
          .lean()
      : [];

    const productMap = new Map(
      products.map((product: any) => [product._id.toString(), product])
    );

    const productsReport = productSummary.map((item: any) => {
      const product = productMap.get(item._id.toString()) as any;

      return {
        productId: item._id.toString(),
        productName: product?.name || "Unknown product",
        sku: product?.sku || "",
        brand: product?.brand || "",
        unit: product?.unit || "PCS",
        currentStock: Number(product?.currentStock || 0),

        openingIn: roundQuantity(item.openingIn),      
        purchaseIn: roundQuantity(item.purchaseIn),    
        salesOut: roundQuantity(item.salesOut),        
        purchaseReturnOut: roundQuantity(item.purchaseReturnOut),
        salesReturnIn: roundQuantity(item.salesReturnIn),
        adjustmentIn: roundQuantity(item.adjustmentIn),
        adjustmentOut: roundQuantity(item.adjustmentOut),

        totalIn: roundQuantity(item.totalIn),
        totalOut: roundQuantity(item.totalOut),        
        recordCount: item.recordCount,
      };
    });

    // 6. Build overall totals
    const totals = movementSummary.reduce(
      (result: any, item: any) => {
        result.totalIn += Number(item.totalIn || 0);   
        result.totalOut += Number(item.totalOut || 0); 
        result.recordCount += Number(item.recordCount || 0);

        result.byMovement[item._id] = {
          totalIn: roundQuantity(item.totalIn),        
          totalOut: roundQuantity(item.totalOut),      
          recordCount: item.recordCount,
        };

        return result;
      },
      {
        totalIn: 0,
        totalOut: 0,
        recordCount: 0,
        byMovement: {} as Record<string, unknown>,     
      }
    );

    totals.totalIn = roundQuantity(totals.totalIn);    
    totals.totalOut = roundQuantity(totals.totalOut);  

    // 7. Adjustment-out reason report
    const manualStockOut = adjustmentRecords.map((record: any) => {
      const product = record.productId;

      return {
        referenceNumber: record.referenceNumber || "", 
        productName: product?.name || "Unknown product",
        sku: product?.sku || "",
        brand: product?.brand || "",
        quantity: roundQuantity(record.quantityOut),   
        unit: record.unit || "PCS",
        reason: record.notes || "",
        movementDate: record.movementDate,
        balanceAfter: roundQuantity(record.balanceAfter),
      };
    });

    // Only classify entries whose saved reason explicitly mentions damage.
    const damagedKeywords = /\bdamag(?:e|ed|ing)?\b|\bdemage\b|\bbroken\b/i;

    const damagedStock = manualStockOut.filter((record) =>
      damagedKeywords.test(record.reason)
    );

    const daily = dailySummary.map((item: any) => ({   
      date: item._id,
      totalIn: roundQuantity(item.totalIn),
      totalOut: roundQuantity(item.totalOut),
      recordCount: item.recordCount,
    }));

    return respond(
      true,
      "Stock ledger reports fetched successfully.",    
      {
        businessProfile: {
          id: profile._id.toString(),
          legalName: profile.legalName,
          tradeName: profile.tradeName,
          registrationType: profile.registrationType,  
        },

        filters: {
          from: from || null,
          to: to || null,
        },

        totals: {
          totalIn: totals.totalIn,
          totalOut: totals.totalOut,
          recordCount: totals.recordCount,
          byMovement: totals.byMovement,
        },

        dailySummary: daily,
        productSummary: productsReport,

        adjustmentOutReport: {
          records: manualStockOut,
          totalRecords: adjustmentRecords.length,      
          returnedRecords: manualStockOut.length,      
          note: "Shows the latest 200 manual stock-out records.",
        },

        damagedStockReport: {
          records: damagedStock,
          totalRecords: damagedStock.length,
          note: "Only reasons explicitly mentioning damage, demage or broken are included. Review reasons manually for completeness.",
        },

        totalMatchingRecords: totalRecords,
      }
    );
  } catch (error) {
    console.error("[STOCK LEDGER REPORTS API ERROR]", error);

    return respond(
      false,
      "Unable to generate stock ledger reports.",      
      null,
      500
    );
  }
}
