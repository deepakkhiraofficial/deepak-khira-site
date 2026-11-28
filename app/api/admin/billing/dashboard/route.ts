
import { NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingInvoice from "@/models/BillingInvoice";
import BillingCustomer from "@/models/BillingCustomer";
import BillingProduct from "@/models/BillingProduct";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MONTHS_TO_SHOW = 6;

export async function GET() {
  try {
    // Authentication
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

    // Last six months: start of month, including current month.
    const now = new Date();
    const startDate = new Date(
      now.getFullYear(),
      now.getMonth() - (MONTHS_TO_SHOW - 1),
      1
    );

    // Run independent database queries in parallel.
    const [
      invoiceSummary,
      monthlySales,
      recentInvoices,
      totalCustomers,
      totalProducts,
    ] = await Promise.all([
      // Invoice totals
      BillingInvoice.aggregate([
        { $match: ownerFilter },
        {
          $group: {
            _id: null,

            totalInvoices: { $sum: 1 },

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

      // Monthly sales for last six months
      BillingInvoice.aggregate([
        {
          $match: {
            ...ownerFilter,
            status: "ISSUED",
            invoiceDate: { $gte: startDate },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$invoiceDate" },
              month: { $month: "$invoiceDate" },
            },
            sales: { $sum: { $ifNull: ["$grandTotal", 0] } },
            invoices: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]),

      // Latest five invoices
      BillingInvoice.find(ownerFilter)
        .sort({ createdAt: -1 })
        .limit(5)
        .select(
          "invoiceNumber invoiceDate dueDate status paymentStatus grandTotal amountPaid balanceDue customerSnapshot createdAt"
        )
        .lean(),

      // Active customers
      BillingCustomer.countDocuments({
        ...ownerFilter,
        isActive: true,
      }),

      // Active billing products
      BillingProduct.countDocuments({
        ...ownerFilter,
        isActive: true,
      }),
    ]);

    const summary = invoiceSummary[0] || {};

    // Fill missing months with zero sales.
    const monthlyMap = new Map<
      string,
      { sales: number; invoices: number }
    >();

    for (const item of monthlySales) {
      const key = `${item._id.year}-${String(item._id.month).padStart(2, "0")}`;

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

    return NextResponse.json(
      {
        success: true,
        message: "Billing dashboard loaded successfully",

        data: {
          summary: {
            totalSales: Number(summary.totalSales || 0),
            gstCollected: Number(summary.gstCollected || 0),
            totalInvoices: Number(summary.totalInvoices || 0),
            issuedInvoices: Number(summary.issuedInvoices || 0),
            draftInvoices: Number(summary.draftInvoices || 0),
            cancelledInvoices: Number(summary.cancelledInvoices || 0),
            totalCustomers,
            totalProducts,
            totalPaid: Number(summary.totalPaid || 0),
            outstanding: Number(summary.outstanding || 0),
            paidInvoices: Number(summary.paidInvoices || 0),
            partialInvoices: Number(summary.partialInvoices || 0),
            unpaidInvoices: Number(summary.unpaidInvoices || 0),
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
