
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import { getAuthUser } from "@/lib/auth";
import BillingSupplier from "@/models/BillingSupplier";
import BusinessProfile from "@/models/BusinessProfile";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const admin = await getAuthUser("admin-token");

    if (!admin?.id || !mongoose.Types.ObjectId.isValid(admin.id)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const { searchParams } = new URL(request.url);

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(searchParams.get("limit")) || 20)
    );

    const search = searchParams.get("search")?.trim() || "";
    const businessProfileId = searchParams.get("businessProfileId");

    const filter: Record<string, unknown> = {
      ownerId: new mongoose.Types.ObjectId(admin.id),
      isActive: true,
    };

    if (
      businessProfileId &&
      mongoose.Types.ObjectId.isValid(businessProfileId)
    ) {
      filter.businessProfileId = new mongoose.Types.ObjectId(
        businessProfileId
      );
    }

    if (search) {
      filter.$or = [
        { supplierName: { $regex: search, $options: "i" } },
        { companyName: { $regex: search, $options: "i" } },
        { gstin: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
      ];
    }

    const [suppliers, total] = await Promise.all([
      BillingSupplier.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      BillingSupplier.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      message: "Suppliers fetched successfully",
      data: {
        suppliers,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("GET SUPPLIERS ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch suppliers" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await getAuthUser("admin-token");

    if (!admin?.id || !mongoose.Types.ObjectId.isValid(admin.id)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const body = await request.json();

    const {
      businessProfileId,
      supplierType,
      supplierName,
      companyName,
      gstin,
      phone,
      email,
      billingAddress,
      shippingAddress,
      city,
      state,
      stateCode,
      pincode,
      openingBalance,
      balanceType,
      notes,
    } = body;

    if (!businessProfileId || !mongoose.Types.ObjectId.isValid(businessProfileId)) {
      return NextResponse.json(
        { success: false, message: "Valid business profile is required" },
        { status: 400 }
      );
    }

    if (!supplierName?.trim()) {
      return NextResponse.json(
        { success: false, message: "Supplier name is required" },
        { status: 400 }
      );
    }

    if (!["REGISTERED", "UNREGISTERED"].includes(supplierType || "UNREGISTERED")) {
      return NextResponse.json(
        { success: false, message: "Invalid supplier type" },
        { status: 400 }
      );
    }

    const profile = await BusinessProfile.findOne({
      _id: businessProfileId,
      ownerId: admin.id,
    }).lean();

    if (!profile) {
      return NextResponse.json(
        { success: false, message: "Business profile not found" },
        { status: 404 }
      );
    }

    const normalizedGstin = gstin?.trim().toUpperCase() || "";

    if (supplierType === "REGISTERED" && !normalizedGstin) {
      return NextResponse.json(
        { success: false, message: "GSTIN is required for registered suppliers" },
        { status: 400 }
      );
    }

    if (
      normalizedGstin &&
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(normalizedGstin)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid GSTIN format" },
        { status: 400 }
      );
    }

    const balance = Number(openingBalance ?? 0);

    if (!Number.isFinite(balance) || balance < 0) {
      return NextResponse.json(
        { success: false, message: "Invalid opening balance" },
        { status: 400 }
      );
    }

    const supplier = await BillingSupplier.create({
      ownerId: admin.id,
      businessProfileId,
      supplierType: supplierType || "UNREGISTERED",
      supplierName: supplierName.trim(),
      companyName,
      gstin: normalizedGstin || undefined,
      phone,
      email,
      billingAddress,
      shippingAddress,
      city,
      state,
      stateCode,
      pincode,
      openingBalance: balance,
      balanceType: balanceType || "PAYABLE",
      notes,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Supplier created successfully",
        data: supplier,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("CREATE SUPPLIER ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create supplier" },
      { status: 500 }
    );
  }
}
