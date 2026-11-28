
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

import BillingSupplier from "@/models/BillingSupplier";
import BillingSupplierLedger from "@/models/BillingSupplierLedger";

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();

    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Unauthorized access." },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid supplier ID." },
        { status: 400 }
      );
    }

    const supplier = await BillingSupplier.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!supplier) {
      return NextResponse.json(
        { success: false, message: "Supplier not found." },
        { status: 404 }
      );
    }

    const page = Math.max(
      1,
      Number(request.nextUrl.searchParams.get("page")) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number(request.nextUrl.searchParams.get("limit")) || 20
      )
    );

    const filter = {
      ownerId: new mongoose.Types.ObjectId(admin.id),
      businessProfileId: supplier.businessProfileId,
      supplierId: supplier._id,
    };

    // Check whether opening balance already exists in the ledger.
    const openingLedgerEntry = await BillingSupplierLedger.findOne({
      ...filter,
      transactionType: "OPENING_BALANCE",
    }).lean();

    // Avoid counting opening balance twice.
    const openingBalanceContribution = openingLedgerEntry
      ? 0
      : Number(supplier.openingBalance || 0) *
        (supplier.balanceType === "ADVANCE" ? -1 : 1);

    // Calculate totals using every ledger transaction.
    const [totals] = await BillingSupplierLedger.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalDebit: { $sum: "$debitAmount" },
          totalCredit: { $sum: "$creditAmount" },
          totalTransactions: { $sum: 1 },
        },
      },
    ]);

    const totalDebit = roundMoney(Number(totals?.totalDebit || 0));
    const totalCredit = roundMoney(Number(totals?.totalCredit || 0));

    const outstandingBalance = roundMoney(
      openingBalanceContribution + totalCredit - totalDebit
    );

    const balanceStatus =
      outstandingBalance > 0
        ? "PAYABLE"
        : outstandingBalance < 0
        ? "ADVANCE"
        : "SETTLED";

    // Fetch paginated transaction history.
    const [entries, total] = await Promise.all([
      BillingSupplierLedger.find(filter)
        .sort({ transactionDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingSupplierLedger.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      message: "Supplier ledger fetched successfully.",
      data: {
        supplier: {
          _id: supplier._id,
          supplierName: supplier.supplierName,
          companyName: supplier.companyName,
          gstin: supplier.gstin,
          phone: supplier.phone,
        },

        summary: {
          openingBalance: Number(supplier.openingBalance || 0),
          openingBalanceType: supplier.balanceType,
          totalDebit,
          totalCredit,
          outstandingBalance: Math.abs(outstandingBalance),
          balanceStatus,
          totalTransactions: Number(totals?.totalTransactions || 0),
        },

        entries,

        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error("SUPPLIER LEDGER GET ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch supplier ledger.",
      },
      { status: 500 }
    );
  }
}
