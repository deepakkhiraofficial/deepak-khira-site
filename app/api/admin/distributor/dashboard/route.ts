import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { requireAdminPermission } from "@/lib/auth";

import BusinessProfile from "@/models/BusinessProfile";
import BillingInvoice from "@/models/BillingInvoice";  
import BillingSalesOrder from "@/models/BillingSalesOrder";
import BillingProduct from "@/models/BillingProduct";  
import BillingCustomer from "@/models/BillingCustomer";
import BillingCustomerLedger from "@/models/BillingCustomerLedger";
import BillingStockLedger from "@/models/BillingStockLedger";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;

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

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function safeCustomerSnapshot(snapshot: any) {
  return {
    customerName:
      snapshot?.customerName ||
      snapshot?.businessName ||
      "Customer",
    businessName: snapshot?.businessName || "",        
  };
}

function getIndianYearMonth(date: Date) {
  const parts = new Intl.DateTimeFormat("en-IN", {     
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);

  const year = Number(
    parts.find((part) => part.type === "year")?.value  
  );

  const month = Number(
    parts.find((part) => part.type === "month")?.value 
  );

  return { year, month };
}

function getLastSixMonths() {
  const now = new Date();
  const { year, month } = getIndianYearMonth(now);     

  const firstMonthDate = new Date(
    Date.UTC(year, month - 6, 1)
  );

  const startYear = firstMonthDate.getUTCFullYear();   
  const startMonth = firstMonthDate.getUTCMonth();     

  // Convert IST month boundary to UTC.
  const start = new Date(
    Date.UTC(startYear, startMonth, 1) - IST_OFFSET_MS 
  );

  const months: Array<{
    key: string;
    label: string;
    sales: number;
  }> = [];

  for (let i = 0; i < 6; i++) {
    const date = new Date(
      Date.UTC(startYear, startMonth + i, 1)
    );

    const currentYear = date.getUTCFullYear();
    const currentMonth = date.getUTCMonth() + 1;       

    const key = `${currentYear}-${String(currentMonth).padStart(
      2,
      "0"
    )}`;

    months.push({
      key,
      label: date.toLocaleString("en-IN", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
      sales: 0,
    });
  }

  return { start, months };
}

function isValidObjectId(value: string | null): value is string {
  return Boolean(value && mongoose.Types.ObjectId.isValid(value));
}

export async function GET(request: NextRequest) {      
  try {
    // --------------------------------------------------
    // 1. DATABASE CONNECTION
    // --------------------------------------------------

    await connectDB();

    // --------------------------------------------------
    // 2. ADMIN AUTHENTICATION
    // --------------------------------------------------

    const admin = await requireAdminPermission(
      "admin.distributor.access"
    );

    if (
      !admin?.id ||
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

    // --------------------------------------------------
    // 3. BUSINESS PROFILE VALIDATION
    // --------------------------------------------------

    const businessProfileId =
      request.nextUrl.searchParams.get("businessProfileId");

    if (!isValidObjectId(businessProfileId)) {
      return respond(
        false,
        "A valid business profile is required.",       
        null,
        400
      );
    }

    const ownerObjectId = new mongoose.Types.ObjectId(admin.id);

    const profileObjectId = new mongoose.Types.ObjectId(
      businessProfileId
    );

    const businessProfile = await BusinessProfile.findOne({
      _id: profileObjectId,
      ownerId: ownerObjectId,
      isActive: true,
    })
      .select("_id legalName tradeName registrationType")
      .lean();

    if (!businessProfile) {
      return respond(
        false,
        "Business profile not found or inactive.",     
        null,
        404
      );
    }

    // All distributor queries must use both filters.  
    const baseFilter = {
      ownerId: ownerObjectId,
      businessProfileId: profileObjectId,
    };

    // --------------------------------------------------
    // 4. DATE RANGE
    // --------------------------------------------------

    const { start: sixMonthStart, months } = getLastSixMonths();

    // --------------------------------------------------
    // 5. DASHBOARD QUERIES
    // --------------------------------------------------

    const [
      invoiceSummaryResult,
      monthlySalesResult,
      invoicePaymentStatusResult,
      draftInvoiceCount,
      orderStatusResult,
      stockResult,
      salesmanCount,
      customerCount,
      recentInvoices,
      recentOrders,
      recentStockMovements,
      ledgerSummaryResult,
    ] = await Promise.all([
      // ----------------------------------------------
      // ISSUED INVOICE SUMMARY
      // ----------------------------------------------

      BillingInvoice.aggregate([
        {
          $match: {
            ...baseFilter,
            status: "ISSUED",
          },
        },
        {
          $group: {
            _id: null,

            invoiceCount: { $sum: 1 },

            totalSales: {
              $sum: { $ifNull: ["$grandTotal", 0] },   
            },

            totalCollected: {
              $sum: { $ifNull: ["$amountPaid", 0] },   
            },

            totalOutstanding: {
              $sum: { $ifNull: ["$balanceDue", 0] },   
            },

            totalCgst: {
              $sum: { $ifNull: ["$totalCgst", 0] },    
            },

            totalSgst: {
              $sum: { $ifNull: ["$totalSgst", 0] },    
            },

            totalIgst: {
              $sum: { $ifNull: ["$totalIgst", 0] },    
            },
          },
        },
      ]),

      // ----------------------------------------------
      // SIX MONTH SALES TREND
      // ----------------------------------------------

      BillingInvoice.aggregate([
        {
          $match: {
            ...baseFilter,
            status: "ISSUED",
            invoiceDate: {
              $gte: sixMonthStart,
            },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$invoiceDate",
                timezone: TIME_ZONE,
              },
            },

            sales: {
              $sum: { $ifNull: ["$grandTotal", 0] },   
            },

            invoiceCount: { $sum: 1 },
          },
        },
        {
          $sort: { _id: 1 },
        },
      ]),

      // ----------------------------------------------
      // PAYMENT STATUS COUNTS
      // ----------------------------------------------

      BillingInvoice.aggregate([
        {
          $match: {
            ...baseFilter,
            status: "ISSUED",
          },
        },
        {
          $group: {
            _id: "$paymentStatus",
            count: { $sum: 1 },
          },
        },
      ]),

      // ----------------------------------------------
      // DRAFT INVOICE COUNT
      // ----------------------------------------------

      BillingInvoice.countDocuments({
        ...baseFilter,
        status: "DRAFT",
      }),

      // ----------------------------------------------
      // SALES ORDER STATUS
      // ----------------------------------------------

      BillingSalesOrder.aggregate([
        {
          $match: baseFilter,
        },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),

      // ----------------------------------------------
      // INVENTORY SUMMARY
      // ----------------------------------------------

      BillingProduct.aggregate([
        {
          $match: {
            ...baseFilter,
            isActive: true,
            productType: "GOODS",
          },
        },
        {
          $group: {
            _id: null,

            productCount: { $sum: 1 },

            totalStockUnits: {
              $sum: { $ifNull: ["$currentStock", 0] }, 
            },

            lowStockCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      {
                        $eq: [
                          "$lowStockAlertEnabled",     
                          true,
                        ],
                      },
                      {
                        $lte: [
                          "$currentStock",
                          "$minimumStockLevel",        
                        ],
                      },
                      {
                        $gt: ["$currentStock", 0],     
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            outOfStockCount: {
              $sum: {
                $cond: [
                  {
                    $lte: [
                      "$currentStock",
                      0,
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),

      // ----------------------------------------------
      // ACTIVE SALESMEN
      // ----------------------------------------------

      User.countDocuments({
        ...baseFilter,
        role: "salesman",
        isActive: true,
      }),

      // ----------------------------------------------
      // CUSTOMERS
      // ----------------------------------------------

      BillingCustomer.countDocuments(baseFilter),      

      // ----------------------------------------------
      // RECENT ISSUED INVOICES
      // Exclude customer contact and address details. 
      // ----------------------------------------------

      BillingInvoice.find({
        ...baseFilter,
        status: "ISSUED",
      })
        .select(
          "invoiceNumber invoiceDate grandTotal amountPaid balanceDue paymentStatus customerSnapshot"
        )
        .sort({
          invoiceDate: -1,
          _id: -1,
        })
        .limit(5)
        .lean(),

      // ----------------------------------------------
      // RECENT SALES ORDERS
      // ----------------------------------------------

      BillingSalesOrder.find(baseFilter)
        .select(
          "orderNumber orderDate status grandTotal customerSnapshot"
        )
        .sort({
          orderDate: -1,
          _id: -1,
        })
        .limit(5)
        .lean(),

      // ----------------------------------------------
      // RECENT STOCK MOVEMENTS
      // ----------------------------------------------

      BillingStockLedger.find(baseFilter)
        .select(
          "productId movementType referenceNumber quantityIn quantityOut balanceAfter unit movementDate notes"
        )
        .populate("productId", "name sku")
        .sort({
          movementDate: -1,
          _id: -1,
        })
        .limit(5)
        .lean(),

      // ----------------------------------------------
      // CUSTOMER LEDGER SUMMARY
      // Informational only; not invoice outstanding.  
      // ----------------------------------------------

      BillingCustomerLedger.aggregate([
        {
          $match: baseFilter,
        },
        {
          $group: {
            _id: null,

            totalDebit: {
              $sum: { $ifNull: ["$debitAmount", 0] },  
            },

            totalCredit: {
              $sum: { $ifNull: ["$creditAmount", 0] }, 
            },

            entryCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    // --------------------------------------------------
    // 6. NORMALIZE AGGREGATION RESULTS
    // --------------------------------------------------

    const invoiceSummary = invoiceSummaryResult[0] || {};
    const stockSummary = stockResult[0] || {};
    const ledgerSummary = ledgerSummaryResult[0] || {};

    // --------------------------------------------------
    // 7. SALES ORDER COUNTS
    // --------------------------------------------------

    const orderCounts = {
      DRAFT: 0,
      CONFIRMED: 0,
      INVOICED: 0,
      CANCELLED: 0,
    };

    for (const item of orderStatusResult) {
      const status = item._id as keyof typeof orderCounts;

      if (Object.prototype.hasOwnProperty.call(orderCounts, status)) {
        orderCounts[status] = Number(item.count || 0); 
      }
    }

    // --------------------------------------------------
    // 8. INVOICE PAYMENT STATUS COUNTS
    // --------------------------------------------------

    const paymentCounts = {
      PAID: 0,
      PARTIAL: 0,
      UNPAID: 0,
    };

    for (const item of invoicePaymentStatusResult) {   
      const status = item._id as keyof typeof paymentCounts;

      if (Object.prototype.hasOwnProperty.call(paymentCounts, status)) {
        paymentCounts[status] = Number(item.count || 0);
      }
    }

    // --------------------------------------------------
    // 9. MONTHLY SALES
    // --------------------------------------------------

    const monthlySalesMap = new Map<
      string,
      { sales: number; invoiceCount: number }
    >(
      monthlySalesResult.map((item) => [
        item._id,
        {
          sales: Number(item.sales || 0),
          invoiceCount: Number(item.invoiceCount || 0),
        },
      ])
    );

    const monthlySales = months.map((month) => {       
      const result = monthlySalesMap.get(month.key);   

      return {
        ...month,
        sales: roundMoney(result?.sales || 0),
        invoiceCount: result?.invoiceCount || 0,       
      };
    });

    // --------------------------------------------------
    // 10. FINANCIAL CALCULATIONS
    // --------------------------------------------------

    const totalSales = roundMoney(
      Number(invoiceSummary.totalSales || 0)
    );

    const totalCollected = roundMoney(
      Number(invoiceSummary.totalCollected || 0)       
    );

    const totalOutstanding = roundMoney(
      Number(invoiceSummary.totalOutstanding || 0)     
    );

    const cgst = roundMoney(
      Number(invoiceSummary.totalCgst || 0)
    );

    const sgst = roundMoney(
      Number(invoiceSummary.totalSgst || 0)
    );

    const igst = roundMoney(
      Number(invoiceSummary.totalIgst || 0)
    );

    const totalGst = roundMoney(cgst + sgst + igst);   

    // Positive means sales exceed collected + outstanding.
    // Negative means collected + outstanding exceed sales.
    const reconciliationDifference = roundMoney(       
      totalSales - totalCollected - totalOutstanding   
    );

    // --------------------------------------------------
    // 11. SAFE RECENT ACTIVITY
    // --------------------------------------------------

    const sanitizedInvoices = recentInvoices.map(      
      (invoice: any) => ({
        _id: invoice._id.toString(),
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate,
        grandTotal: invoice.grandTotal,
        amountPaid: invoice.amountPaid,
        balanceDue: invoice.balanceDue,
        paymentStatus: invoice.paymentStatus,
        customerSnapshot: safeCustomerSnapshot(        
          invoice.customerSnapshot
        ),
      })
    );

    const sanitizedOrders = recentOrders.map(
      (order: any) => ({
        _id: order._id.toString(),
        orderNumber: order.orderNumber,
        orderDate: order.orderDate,
        grandTotal: order.grandTotal,
        status: order.status,
        customerSnapshot: safeCustomerSnapshot(        
          order.customerSnapshot
        ),
      })
    );

    const sanitizedStockMovements = recentStockMovements.map(
      (movement: any) => ({
        _id: movement._id.toString(),

        productId: movement.productId
          ? {
              _id: movement.productId._id.toString(),  
              name: movement.productId.name,
              sku: movement.productId.sku || "",       
            }
          : null,

        movementType: movement.movementType,
        referenceNumber: movement.referenceNumber || "",
        quantityIn: Number(movement.quantityIn || 0),  
        quantityOut: Number(movement.quantityOut || 0),
        balanceAfter: Number(movement.balanceAfter || 0),
        unit: movement.unit || "PCS",
        movementDate: movement.movementDate,
        notes: movement.notes || "",
      })
    );

    // --------------------------------------------------
    // 12. FINAL RESPONSE
    // --------------------------------------------------

    const data = {
      businessProfile: {
        id: businessProfile._id.toString(),
        legalName: businessProfile.legalName,
        tradeName: businessProfile.tradeName,
        registrationType: businessProfile.registrationType,
      },

      sales: {
        invoiceCount: Number(invoiceSummary.invoiceCount || 0),

        totalSales,
        totalCollected,
        totalOutstanding,

        totalGst,
        cgst,
        sgst,
        igst,
      },

      reconciliation: {
        sales: totalSales,
        collected: totalCollected,
        outstanding: totalOutstanding,

        difference: reconciliationDifference,

        isReconciled:
          Math.abs(reconciliationDifference) <= 0.01,  
      },

      invoices: {
        draft: draftInvoiceCount,

        issued: Number(invoiceSummary.invoiceCount || 0),

        paymentStatus: paymentCounts,
      },

      salesOrders: {
        total:
          orderCounts.DRAFT +
          orderCounts.CONFIRMED +
          orderCounts.INVOICED +
          orderCounts.CANCELLED,

        ...orderCounts,
      },

      inventory: {
        productCount: Number(stockSummary.productCount || 0),

        totalStockUnits: roundMoney(
          Number(stockSummary.totalStockUnits || 0)    
        ),

        lowStockCount: Number(
          stockSummary.lowStockCount || 0
        ),

        outOfStockCount: Number(
          stockSummary.outOfStockCount || 0
        ),
      },

      business: {
        salesmanCount: Number(salesmanCount || 0),     
        customerCount: Number(customerCount || 0),     
      },

      ledger: {
        totalDebit: roundMoney(
          Number(ledgerSummary.totalDebit || 0)        
        ),

        totalCredit: roundMoney(
          Number(ledgerSummary.totalCredit || 0)       
        ),

        entryCount: Number(
          ledgerSummary.entryCount || 0
        ),

        // This is informational and not the invoice balance due.
        netDebit: roundMoney(
          Number(ledgerSummary.totalDebit || 0) -      
          Number(ledgerSummary.totalCredit || 0)       
        ),
      },

      monthlySales,

      recentInvoices: sanitizedInvoices,

      recentOrders: sanitizedOrders,

      recentStockMovements: sanitizedStockMovements,   

      generatedAt: new Date().toISOString(),
    };

    return respond(
      true,
      "Distributor dashboard data fetched successfully.",
      data
    );
  } catch (error) {
    console.error(
      "[DISTRIBUTOR DASHBOARD API ERROR]",
      error
    );

    return respond(
      false,
      "Unable to load distributor dashboard.",
      null,
      500
    );
  }
}
