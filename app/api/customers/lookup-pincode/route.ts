
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface PostalOffice {
  Name: string;
  District: string;
  State: string;
  Region: string;
  BranchType: string;
  Pincode: string;
}

interface PostalResponse {
  Status: string;
  Message: string;
  PostOffice: PostalOffice[] | null;
}

export async function GET(request: NextRequest) {
  try {
    // Authentication
    const user = await requireAdmin();

    if (!user?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const pincode = request.nextUrl.searchParams.get("pincode")?.trim();

    if (!pincode || !/^[0-9]{6}$/.test(pincode)) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid 6-digit pincode",
        },
        { status: 400 }
      );
    }

    const response = await fetch(
      `https://api.postalpincode.in/pincode/${pincode}`,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      throw new Error("Postal API unavailable");
    }

    const data = (await response.json()) as PostalResponse[];

    const result = data?.[0];

    if (
      result?.Status !== "Success" ||
      !Array.isArray(result.PostOffice) ||
      result.PostOffice.length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Pincode not found",
        },
        { status: 404 }
      );
    }

    const offices = result.PostOffice;

    const unique = (values: string[]) =>
      [...new Set(values.filter(Boolean))];

    return NextResponse.json({
      success: true,
      pincode,
      offices: offices.map((office) => ({
        name: office.Name,
        district: office.District,
        state: office.State,
        region: office.Region,
        branchType: office.BranchType,
        pincode: office.Pincode,
      })),
      districts: unique(offices.map((o) => o.District)),
      states: unique(offices.map((o) => o.State)),
    });
  } catch (error) {
    console.error("PINCODE_LOOKUP_ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error &&
          error.name === "TimeoutError"
            ? "Pincode service timed out"
            : "Unable to fetch pincode details",
      },
      { status: 502 }
    );
  }
}
