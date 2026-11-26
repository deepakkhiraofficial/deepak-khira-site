
import { NextRequest, NextResponse } from "next/server";

import connectDB from "@/lib/db";
import { requireUser } from "@/lib/auth";
import BusinessProfile from "@/models/BusinessProfile";

// --------------------------------------------------
// GSTIN VALIDATION
// --------------------------------------------------

const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

// --------------------------------------------------
// POST: CREATE BUSINESS PROFILE
// --------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    let body: any;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid or empty JSON body",
        },
        { status: 400 }
      );
    }

    const {
      legalName,
      tradeName = "",
      gstin,
      pan = "",
      businessType = "PROPRIETORSHIP",
      phone = "",
      email = "",
      address,
      city,
      district = "",
      state,
      stateCode,
      pincode,
      country = "India",
      bankDetails = {},
      invoiceSettings = {},
    } = body;

    // Required fields
    if (
      typeof legalName !== "string" ||
      !legalName.trim() ||
      typeof gstin !== "string" ||
      typeof address !== "string" ||
      !address.trim() ||
      typeof city !== "string" ||
      !city.trim() ||
      typeof state !== "string" ||
      !state.trim() ||
      typeof stateCode !== "string" ||
      typeof pincode !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Legal name, GSTIN, address, city, state, state code and pincode are required.",
        },
        { status: 400 }
      );
    }

    const normalizedGSTIN = gstin.trim().toUpperCase();
    const normalizedStateCode = stateCode.trim();

    // GSTIN format
    if (!GSTIN_REGEX.test(normalizedGSTIN)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid GSTIN format",
        },
        { status: 400 }
      );
    }

    // GSTIN state code must match business state code
    if (
      normalizedGSTIN.slice(0, 2) !==
      normalizedStateCode
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "GSTIN state code does not match business state code.",
        },
        { status: 400 }
      );
    }

    if (!/^[0-9]{2}$/.test(normalizedStateCode)) {
      return NextResponse.json(
        {
          success: false,
          message: "State code must contain 2 digits",
        },
        { status: 400 }
      );
    }

    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid 6-digit pincode",
        },
        { status: 400 }
      );
    }

    const allowedBusinessTypes = [
      "PROPRIETORSHIP",
      "PARTNERSHIP",
      "COMPANY",
      "OTHER",
    ];

    if (!allowedBusinessTypes.includes(businessType)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid business type",
        },
        { status: 400 }
      );
    }

    // Check duplicate GSTIN for this owner
    const existingProfile = await BusinessProfile.findOne({
      ownerId: user.id,
      gstin: normalizedGSTIN,
    });

    if (existingProfile) {
      return NextResponse.json(
        {
          success: false,
          message: "This GSTIN is already registered.",
        },
        { status: 409 }
      );
    }

    // First active profile becomes default.
    const existingDefault = await BusinessProfile.exists({
      ownerId: user.id,
      isActive: true,
      isDefault: true,
    });

    const profile = await BusinessProfile.create({
      ownerId: user.id,

      legalName: legalName.trim(),
      tradeName: tradeName.trim(),
      gstin: normalizedGSTIN,
      pan: pan.trim().toUpperCase(),

      businessType,

      phone: phone.trim(),
      email: email.trim().toLowerCase(),

      address: address.trim(),
      city: city.trim(),
      district: district.trim(),
      state: state.trim(),
      stateCode: normalizedStateCode,
      pincode: pincode.trim(),
      country: country.trim(),

      bankDetails: {
        bankName: bankDetails.bankName ?? "",
        accountHolder: bankDetails.accountHolder ?? "",
        accountNumber: bankDetails.accountNumber ?? "",
        ifsc: bankDetails.ifsc ?? "",
        branch: bankDetails.branch ?? "",
      },

      invoiceSettings: {
        prefix: invoiceSettings.prefix ?? "INV",
        terms: invoiceSettings.terms ?? "",
        footer:
          invoiceSettings.footer ??
          "Thank you for your business!",
        showBankDetails:
          invoiceSettings.showBankDetails ?? true,
      },

      isDefault: !existingDefault,
      isActive: true,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Business Profile created successfully.",
        businessProfile: profile,
      },
      { status: 201 }
    );

  } catch (error: any) {
    console.error("CREATE BUSINESS PROFILE ERROR:", error);

    if (error?.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          message: "This GSTIN is already registered.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to create Business Profile.",
      },
      { status: 500 }
    );
  }
}

// --------------------------------------------------
// GET: LIST BUSINESS PROFILES
// --------------------------------------------------

export async function GET() {
  try {
    const user = await requireUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    await connectDB();

    const profiles = await BusinessProfile.find({
      ownerId: user.id,
    })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({
      success: true,
      count: profiles.length,
      businessProfiles: profiles,
    });

  } catch (error) {
    console.error("GET BUSINESS PROFILES ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch Business Profiles.",
      },
      { status: 500 }
    );
  }
}
