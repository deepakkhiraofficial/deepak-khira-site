
import { NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingInvoice from "@/models/BillingInvoice";
import BillingCustomer from "@/models/BillingCustomer";
import BillingProduct from "@/models/BillingProduct";

import BillingPurchase from "@/models/BillingPurchase";
import BillingPurchaseReturn from "@/models/BillingPurchaseReturn";
import BillingSupplier from "@/models/BillingSupplier";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MONTHS_TO_SHOW = 6;

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function GET() {
  try {
    // 1. ADMIN AUTHENTICATION
    const admin = await getAuthUser("admin-token");

    if (!admin?.id || !mongoose.Types.ObjectId.isValid(admin.id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized. Please login again.",
        },
        { status: 401 }
      );
    }

    await connectDB();

    const ownerId = new mongoose.Types.ObjectId(admin.id);
    const ownerFilter = { ownerId };

    const now = new Date();

    const startDate = new Date(
      now.getFullYear(),
      now.getMonth() - (MONTHS_TO_SHOW - 1),
      1
    );

    // 2. RUN ALL DASHBOARD QUERIES
    const [
      invoiceSummary,
      monthlySales,
      recentInvoices,
      totalCustomers,
      totalProducts,
      purchaseSummary,
      purchaseReturnSummary,
      suppliers,
      supplierLedgerSummary,
    ] = await Promise.all([
      // ------------------------------------------
      // 1. SALES INVOICE SUMMARY
      // ------------------------------------------
      BillingInvoice.aggregate([
        {
          $match: ownerFilter,
        },
        {
          $group: {
            _id: null,

            totalInvoices: {
              $sum: 1,
            },

            draftInvoices: {
              $sum: {
                $cond: [{ $eq: ["$status", "DRAFT"] }, 1, 0],
              },
            },

            issuedInvoices: {
              $sum: {
                $cond: [{ $eq: ["$status", "ISSUED"] }, 1, 0],
              },
            },

            cancelledInvoices: {
              $sum: {
                $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0],
              },
            },

            totalSales: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "ISSUED"] },
                  { $ifNull: ["$grandTotal", 0] },
                  0,
                ],
              },
            },

            gstCollected: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "ISSUED"] },
                  {
                    $add: [
                      { $ifNull: ["$totalCgst", 0] },
                      { $ifNull: ["$totalSgst", 0] },
                      { $ifNull: ["$totalIgst", 0] },
                    ],
                  },
                  0,
                ],
              },
            },

            totalPaid: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "ISSUED"] },
                  { $ifNull: ["$amountPaid", 0] },
                  0,
                ],
              },
            },

            outstanding: {
              $sum: {
                $cond: [
                  { $eq: ["$status", "ISSUED"] },
                  { $ifNull: ["$balanceDue", 0] },
                  0,
                ],
              },
            },

            paidInvoices: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$status", "ISSUED"] },
                      { $eq: ["$paymentStatus", "PAID"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            partialInvoices: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$status", "ISSUED"] },
                      { $eq: ["$paymentStatus", "PARTIAL"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            unpaidInvoices: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$status", "ISSUED"] },
                      { $eq: ["$paymentStatus", "UNPAID"] },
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

      // ------------------------------------------
      // 2. MONTHLY SALES
      // ------------------------------------------
      BillingInvoice.aggregate([
        {
          $match: {
            ...ownerFilter,
            status: "ISSUED",
            invoiceDate: {
              $gte: startDate,
            },
          },
        },
        {
          $group: {
            _id: {
              year: {
                $year: "$invoiceDate",
              },
              month: {
                $month: "$invoiceDate",
              },
            },
            sales: {
              $sum: {
                $ifNull: ["$grandTotal", 0],
              },
            },
            invoices: {
              $sum: 1,
            },
          },
        },
        {
          $sort: {
            "_id.year": 1,
            "_id.month": 1,
          },
        },
      ]),

      // ------------------------------------------
      // 3. RECENT INVOICES
      // ------------------------------------------
      BillingInvoice.find(ownerFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          "invoiceNumber invoiceDate dueDate status paymentStatus grandTotal amountPaid balanceDue customerSnapshot createdAt"
        )
        .lean(),

      // ------------------------------------------
      // 4. ACTIVE CUSTOMERS
      // ------------------------------------------
      BillingCustomer.countDocuments({
        ...ownerFilter,
        isActive: true,
      }),

      // ------------------------------------------
      // 5. ACTIVE BILLING PRODUCTS
      // ------------------------------------------
      BillingProduct.countDocuments({
        ...ownerFilter,
        isActive: true,
      }),

      // ------------------------------------------
      // 6. RECEIVED PURCHASE SUMMARY
      // IMPORTANT: Model field is purchaseStatus
      // ------------------------------------------
      BillingPurchase.aggregate([
        {
          $match: {
            ...ownerFilter,
            purchaseStatus: "RECEIVED",
          },
        },
        {
          $group: {
            _id: null,

            totalPurchases: {
              $sum: { $ifNull: ["$grandTotal", 0] },
            },

            totalPurchaseTaxable: {
              $sum: { $ifNull: ["$taxableValue", 0] },
            },

            purchaseCgst: {
              $sum: { $ifNull: ["$totalCgst", 0] },
            },

            purchaseSgst: {
              $sum: { $ifNull: ["$totalSgst", 0] },
            },

            purchaseIgst: {
              $sum: { $ifNull: ["$totalIgst", 0] },
            },

            purchaseGst: {
              $sum: { $ifNull: ["$totalTax", 0] },
            },

            totalPurchaseBills: {
              $sum: 1,
            },
          },
        },
      ]),

      // ------------------------------------------
      // 7. COMPLETED PURCHASE RETURNS
      // ------------------------------------------
      BillingPurchaseReturn.aggregate([
        {
          $match: {
            ...ownerFilter,
            returnStatus: "COMPLETED",
          },
        },
        {
          $group: {
            _id: null,

            totalPurchaseReturns: {
              $sum: { $ifNull: ["$grandTotal", 0] },
            },

            totalPurchaseReturnTax: {
              $sum: { $ifNull: ["$totalTax", 0] },
            },

            totalPurchaseReturnCount: {
              $sum: 1,
            },
          },
        },
      ]),

      // ------------------------------------------
      // 8. SUPPLIERS
      // ------------------------------------------
      BillingSupplier.find(ownerFilter)
        .select("_id openingBalance balanceType")
        .lean(),

      // ------------------------------------------
      // 9. SUPPLIER LEDGER SUMMARY
      // ------------------------------------------
      BillingSupplierLedger.aggregate([
        {
          $match: ownerFilter,
        },
        {
          $group: {
            _id: "$supplierId",

            totalDebit: {
              $sum: { $ifNull: ["$debitAmount", 0] },
            },

            totalCredit: {
              $sum: { $ifNull: ["$creditAmount", 0] },
            },

            openingEntryCount: {
              $sum: {
                $cond: [
                  {
                    $eq: ["$transactionType", "OPENING_BALANCE"],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    // ------------------------------------------
    // 3. SALES SUMMARY
    // ------------------------------------------
    const sales = invoiceSummary[0] || {};

    // ------------------------------------------
    // 4. PURCHASE SUMMARY
    // ------------------------------------------
    const purchase = purchaseSummary[0] || {};
    const purchaseReturns = purchaseReturnSummary[0] || {};

    const purchaseGst = roundMoney(
      Number(purchase.purchaseGst || 0)
    );

    // ------------------------------------------
    // 5. SUPPLIER OUTSTANDING
    // ------------------------------------------
    const ledgerMap = new Map<string, any>();

    for (const entry of supplierLedgerSummary) {
      ledgerMap.set(String(entry._id), entry);
    }

    let supplierOutstanding = 0;

    for (const supplier of suppliers) {
      const supplierId = String(supplier._id);
      const ledger = ledgerMap.get(supplierId);

      const totalDebit = Number(ledger?.totalDebit || 0);
      const totalCredit = Number(ledger?.totalCredit || 0);

      let openingContribution = 0;

      // Avoid counting opening balance twice.
      if (!ledger?.openingEntryCount) {
        const openingBalance = Number(supplier.openingBalance || 0);

        openingContribution =
          supplier.balanceType === "ADVANCE"
            ? -openingBalance
            : openingBalance;
      }

      // PAYABLE positive, ADVANCE negative.
      const supplierBalance =
        openingContribution + totalCredit - totalDebit;

      supplierOutstanding += supplierBalance;
    }

    supplierOutstanding = roundMoney(supplierOutstanding);

    // ------------------------------------------
    // 6. MONTHLY SALES CHART
    // ------------------------------------------
    const monthlyMap = new Map<
      string,
      { sales: number; invoices: number }
    >();

    for (const item of monthlySales) {
      const key = `${item._id.year}-${String(
        item._id.month
      ).padStart(2, "0")}`;

      monthlyMap.set(key, {
        sales: Number(item.sales || 0),
        invoices: Number(item.invoices || 0),
      });
    }

    const chartData = Array.from(
      { length: MONTHS_TO_SHOW },
      (_, index) => {
        const date = new Date(
          now.getFullYear(),
          now.getMonth() - (MONTHS_TO_SHOW - 1) + index,
          1
        );

        const key = `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}`;

        const monthData = monthlyMap.get(key);

        return {
          month: date.toLocaleDateString("en-IN", {
            month: "short",
            year: "2-digit",
          }),
          sales: monthData?.sales || 0,
          invoices: monthData?.invoices || 0,
        };
      }
    );

    // ------------------------------------------
    // 7. RECENT INVOICES
    // ------------------------------------------
    const recentInvoiceData = recentInvoices.map((invoice: any) => {
      const customer = invoice.customerSnapshot || {};

      return {
        _id: String(invoice._id),
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate,
        status: invoice.status,
        paymentStatus: invoice.paymentStatus,
        grandTotal: Number(invoice.grandTotal || 0),
        amountPaid: Number(invoice.amountPaid || 0),
        balanceDue: Number(invoice.balanceDue || 0),

        customerName:
          customer.customerName ||
          customer.businessName ||
          customer.name ||
          "Walk-in Customer",
      };
    });

    // ------------------------------------------
    // 8. FINAL RESPONSE
    // ------------------------------------------
    return NextResponse.json(
      {
        success: true,
        message: "Billing dashboard loaded successfully",

        data: {
          summary: {
            // SALES
            totalSales: Number(sales.totalSales || 0),
            gstCollected: Number(sales.gstCollected || 0),
            totalInvoices: Number(sales.totalInvoices || 0),
            issuedInvoices: Number(sales.issuedInvoices || 0),
            draftInvoices: Number(sales.draftInvoices || 0),
            cancelledInvoices: Number(sales.cancelledInvoices || 0),

            totalCustomers,
            totalProducts,

            totalPaid: Number(sales.totalPaid || 0),
            outstanding: Number(sales.outstanding || 0),

            paidInvoices: Number(sales.paidInvoices || 0),
            partialInvoices: Number(sales.partialInvoices || 0),
            unpaidInvoices: Number(sales.unpaidInvoices || 0),

            // PURCHASES
            totalPurchases: Number(purchase.totalPurchases || 0),

            totalPurchaseTaxable: Number(
              purchase.totalPurchaseTaxable || 0
            ),

            purchaseCgst: Number(purchase.purchaseCgst || 0),
            purchaseSgst: Number(purchase.purchaseSgst || 0),
            purchaseIgst: Number(purchase.purchaseIgst || 0),

            purchaseGst,

            totalPurchaseBills: Number(
              purchase.totalPurchaseBills || 0
            ),

            // PURCHASE RETURNS
            totalPurchaseReturns: Number(
              purchaseReturns.totalPurchaseReturns || 0
            ),

            totalPurchaseReturnTax: Number(
              purchaseReturns.totalPurchaseReturnTax || 0
            ),

            totalPurchaseReturnCount: Number(
              purchaseReturns.totalPurchaseReturnCount || 0
            ),

            // SUPPLIERS
            supplierOutstanding,
            totalSuppliers: suppliers.length,
          },

          monthlySales: chartData,

          recentInvoices: recentInvoiceData,

          generatedAt: new Date().toISOString(),
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[BILLING DASHBOARD API ERROR]", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load billing dashboard.",
      },
      { status: 500 }
    );
  }
}
