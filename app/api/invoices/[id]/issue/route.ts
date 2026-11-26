

import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";

import connectDB from "@/lib/db";
import { requireUser } from "@/lib/auth";

import Invoice from "@/models/Invoice";
import Product from "@/models/Product";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const { id } = await context.params;

    if (!Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid invoice ID" },
        { status: 400 }
      );
    }

    // Find invoice owned by logged-in user
    const invoice = await Invoice.findOne({
      _id: id,
      ownerId: user.id,
    }).lean();

    if (!invoice) {
      return NextResponse.json(
        { success: false, message: "Invoice not found" },
        { status: 404 }
      );
    }

    if (invoice.invoiceStatus !== "DRAFT") {
      return NextResponse.json(
        {
          success: false,
          message: "Only DRAFT invoices can be issued",
        },
        { status: 409 }
      );
    }

    // Validate supplier snapshot
    if (
      !invoice.supplier?.legalName ||
      !/^[0-9]{2}[A-Z0-9]{13}$/.test(
        invoice.supplier?.gstin ?? ""
      ) ||
      !/^[0-9]{2}$/.test(
        invoice.supplier?.stateCode ?? ""
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Supplier GST details are incomplete or invalid",
        },
        { status: 400 }
      );
    }

    // Validate customer snapshot
    if (!invoice.customer?.name?.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: "Customer name is required",
        },
        { status: 400 }
      );
    }

    // Validate place of supply
    if (
      !invoice.placeOfSupply?.state ||
      !/^[0-9]{2}$/.test(
        invoice.placeOfSupply?.stateCode ?? ""
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid place of supply is required",
        },
        { status: 400 }
      );
    }

    // Validate invoice items
    if (!invoice.items?.length) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice must contain at least one item",
        },
        { status: 400 }
      );
    }

    // Recheck products against current verified catalog data
    const productIds = invoice.items
      .map((item: any) => item.productId?.toString())
      .filter(Boolean);

    if (productIds.length !== invoice.items.length) {
      return NextResponse.json(
        {
          success: false,
          message: "Every invoice item must reference a product",
        },
        { status: 400 }
      );
    }

    const uniqueProductIds = [...new Set(productIds)];

    const products = await Product.find({
      _id: { $in: uniqueProductIds },
      status: "active",
    }).lean();

    if (products.length !== uniqueProductIds.length) {
      return NextResponse.json(
        {
          success: false,
          message: "One or more invoice products are unavailable",
        },
        { status: 400 }
      );
    }

    const productMap = new Map(
      products.map((product: any) => [
        String(product._id),
        product,
      ])
    );

    for (const item of invoice.items as any[]) {
      const product: any = productMap.get(
        String(item.productId)
      );

      if (
        !product ||
        product.gstVerified !== true ||
        !product.hsnCode ||
        typeof product.gstRate !== "number"
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `GST classification is not verified for ${item.productName}`,
          },
          { status: 400 }
        );
      }

      // Prevent issuing with stale product tax details
      if (
        String(product.hsnCode).trim() !==
          String(item.hsnCode).trim() ||
        product.gstRate !== item.gstRate
      ) {
        return NextResponse.json(
          {
            success: false,
            message: `Product HSN/GST details have changed. Update draft invoice for ${item.productName}`,
          },
          { status: 409 }
        );
      }
    }

    // Basic total validation
    const numericTotals = [
      invoice.taxableValue,
      invoice.totalTax,
      invoice.grandTotal,
      invoice.totalCgst,
      invoice.totalSgst,
      invoice.totalIgst,
    ];

    if (
      numericTotals.some(
        (value: number) =>
          typeof value !== "number" ||
          !Number.isFinite(value) ||
          value < 0
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice totals are invalid",
        },
        { status: 400 }
      );
    }

    // Atomic transition: prevents issuing twice
    const issuedInvoice = await Invoice.findOneAndUpdate(
      {
        _id: id,
        ownerId: user.id,
        invoiceStatus: "DRAFT",
      },
      {
        $set: {
          invoiceStatus: "ISSUED",
          issuedAt: new Date(),
        },
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!issuedInvoice) {
      return NextResponse.json(
        {
          success: false,
          message: "Invoice was already issued or changed",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "GST invoice issued successfully",
        invoice: issuedInvoice,
      },
      { status: 200 }
    );

  } catch (error) {
    console.error("ISSUE INVOICE ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to issue invoice",
      },
      { status: 500 }
    );
  }
}
