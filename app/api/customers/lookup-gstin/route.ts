
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export async function POST(request: NextRequest) {
  try {
    const user = await requireAdmin();

    if (!user?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("gstin" in body) ||
      typeof body.gstin !== "string"
    ) {
      return NextResponse.json(
        { success: false, message: "GSTIN is required" },
        { status: 400 }
      );
    }

    const gstin = body.gstin.trim().toUpperCase();

    if (!GSTIN_REGEX.test(gstin)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid GSTIN format",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        gstin,
        stateCode: gstin.substring(0, 2),
        pan: gstin.substring(2, 12),
        formatValid: true,
        governmentVerified: false,
        verificationUrl:
          "https://services.gst.gov.in/services/quicklinks/searchtxp",
      },
      message:
        "GSTIN format is valid. Please verify taxpayer details on the official GST portal.",
    });
  } catch (error) {
    console.error("GSTIN_LOOKUP_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "GSTIN validation failed",
      },
      { status: 500 }
    );
  }
}
