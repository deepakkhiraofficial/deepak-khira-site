
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getAuthUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import BillingSupplier from "@/models/BillingSupplier";
import BusinessProfile from "@/models/BusinessProfile";

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET: Get single supplier
export async function GET(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid supplier ID" },
        { status: 400 }
      );
    }

    await connectDB();

    const supplier = await BillingSupplier.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    if (!supplier) {
      return NextResponse.json(
        { success: false, message: "Supplier not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Supplier fetched successfully",
      data: supplier,
    });
  } catch (error) {
    console.error("GET SUPPLIER ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch supplier" },
      { status: 500 }
    );
  }
}

// PATCH: Update supplier
export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid supplier ID" },
        { status: 400 }
      );
    }

    await connectDB();

    const supplier = await BillingSupplier.findOne({
      _id: id,
      ownerId: admin.id,
      isActive: true,
    });

    if (!supplier) {
      return NextResponse.json(
        { success: false, message: "Active supplier not found" },
        { status: 404 }
      );
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Request body is empty or invalid JSON",
        },
        { status: 400 }
      );
    }
    
    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body",
        },
        { status: 400 }
      );
    }
    const allowedFields = [
      "businessProfileId",
      "supplierType",
      "supplierName",
      "companyName",
      "gstin",
      "phone",
      "email",
      "billingAddress",
      "shippingAddress",
      "city",
      "state",
      "stateCode",
      "pincode",
      "openingBalance",
      "balanceType",
      "notes",
    ];

    const updates: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        updates[field] = body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { success: false, message: "No valid fields provided" },
        { status: 400 }
      );
    }

    // Validate business profile ownership
    if (updates.businessProfileId !== undefined) {
      if (
        typeof updates.businessProfileId !== "string" ||
        !mongoose.Types.ObjectId.isValid(updates.businessProfileId)
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid business profile ID" },
          { status: 400 }
        );
      }

      const profile = await BusinessProfile.findOne({
        _id: updates.businessProfileId,
        ownerId: admin.id,
      });

      if (!profile) {
        return NextResponse.json(
          { success: false, message: "Business profile not found" },
          { status: 404 }
        );
      }
    }

    if (updates.supplierType !== undefined) {
      if (
        !["REGISTERED", "UNREGISTERED"].includes(
          updates.supplierType as string
        )
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid supplier type" },
          { status: 400 }
        );
      }
    }

    if (updates.supplierName !== undefined) {
      if (
        typeof updates.supplierName !== "string" ||
        !updates.supplierName.trim()
      ) {
        return NextResponse.json(
          { success: false, message: "Supplier name is required" },
          { status: 400 }
        );
      }

      updates.supplierName = updates.supplierName.trim();
    }

    if (updates.companyName !== undefined) {
      updates.companyName =
        typeof updates.companyName === "string"
          ? updates.companyName.trim()
          : "";
    }

    if (updates.gstin !== undefined) {
      if (typeof updates.gstin !== "string") {
        return NextResponse.json(
          { success: false, message: "Invalid GSTIN" },
          { status: 400 }
        );
      }

      updates.gstin = updates.gstin.trim().toUpperCase();
    }

    const finalType =
      (updates.supplierType as string) || supplier.supplierType;

    const finalGstin =
      (updates.gstin as string | undefined) ?? supplier.gstin ?? "";

    if (finalType === "REGISTERED") {
      if (!/^[0-9A-Z]{15}$/.test(finalGstin)) {
        return NextResponse.json(
          {
            success: false,
            message: "A valid 15-character GSTIN is required for registered suppliers",
          },
          { status: 400 }
        );
      }
    }

    if (updates.phone !== undefined) {
      if (
        typeof updates.phone !== "string" ||
        (updates.phone.trim() &&
          !/^[0-9]{10}$/.test(updates.phone.trim()))
      ) {
        return NextResponse.json(
          { success: false, message: "Phone number must contain 10 digits" },
          { status: 400 }
        );
      }

      updates.phone = updates.phone.trim();
    }

    if (updates.email !== undefined) {
      if (typeof updates.email !== "string") {
        return NextResponse.json(
          { success: false, message: "Invalid email" },
          { status: 400 }
        );
      }

      updates.email = updates.email.trim().toLowerCase();
    }

    if (updates.openingBalance !== undefined) {
      const amount = Number(updates.openingBalance);

      if (!Number.isFinite(amount) || amount < 0) {
        return NextResponse.json(
          { success: false, message: "Invalid opening balance" },
          { status: 400 }
        );
      }

      updates.openingBalance = amount;
    }

    if (
      updates.balanceType !== undefined &&
      !["PAYABLE", "ADVANCE"].includes(updates.balanceType as string)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid balance type" },
        { status: 400 }
      );
    }

    await BillingSupplier.updateOne(
      { _id: id, ownerId: admin.id, isActive: true },
      { $set: updates },
      { runValidators: true }
    );

    const updatedSupplier = await BillingSupplier.findOne({
      _id: id,
      ownerId: admin.id,
    }).lean();

    return NextResponse.json({
      success: true,
      message: "Supplier updated successfully",
      data: updatedSupplier,
    });
  } catch (error) {
    console.error("UPDATE SUPPLIER ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update supplier" },
      { status: 500 }
    );
  }
}

// DELETE: Soft delete supplier
export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const admin = await getAuthUser("admin-token");

    if (!admin || admin.role !== "admin") {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid supplier ID" },
        { status: 400 }
      );
    }

    await connectDB();

    const supplier = await BillingSupplier.findOneAndUpdate(
      {
        _id: id,
        ownerId: admin.id,
        isActive: true,
      },
      {
        $set: { isActive: false },
      },
      { new: true }
    );

    if (!supplier) {
      return NextResponse.json(
        { success: false, message: "Active supplier not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Supplier deleted successfully",
      data: { id: supplier._id, isActive: supplier.isActive },
    });
  } catch (error) {
    console.error("DELETE SUPPLIER ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete supplier" },
      { status: 500 }
    );
  }
}
