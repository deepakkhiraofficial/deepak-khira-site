import { NextResponse } from "next/server";
import mongoose from "mongoose";

import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import { requireSalesman } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonResponse(
  body: Record<string, unknown>,
  status: number
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

function clearSalesmanCookie(response: NextResponse) {
  response.cookies.set({
    name: "salesman-token",
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 0,
    path: "/",
  });

  return response;
}

export async function GET() {
  try {
    // 1. Verify Salesman JWT
    const authenticatedSalesman = await requireSalesman();

    if (!authenticatedSalesman) {
      return jsonResponse(
        {
          success: false,
          message: "Unauthorized. Salesman login required.",
        },
        401
      );
    }

    // 2. Connect to billing database
    await connectDB();

    // 3. Verify active Salesman and assignment
    const salesman = await User.findOne({
      _id: authenticatedSalesman.id,
      role: "salesman",
    }).select(
      "_id name email role isActive isArchived ownerId businessProfileId"
    );

   // 4. Verify account and archive status

if (!salesman) {
  return clearSalesmanCookie(
    jsonResponse(
      {
        success: false,
        message: "Salesman account is unavailable.",
      },
      403
    )
  );
}

if (salesman.isArchived === true) {
  return clearSalesmanCookie(
    jsonResponse(
      {
        success: false,
        message: "Your account has been archived. Contact admin.",
      },
      403
    )
  );
}

if (salesman.isActive === false) {
  return clearSalesmanCookie(
    jsonResponse(
      {
        success: false,
        message: "Your account is inactive. Contact admin.",
      },
      403
    )
  );
}

    // 4. Validate assignment IDs
    if (
      !salesman.ownerId ||
      !salesman.businessProfileId ||
      !mongoose.isValidObjectId(salesman.ownerId) ||
      !mongoose.isValidObjectId(salesman.businessProfileId)
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Salesman is not assigned to a valid Business Profile.",
        },
        403
      );
    }

    // 5. Verify Admin account
    const admin = await User.findOne({
        _id: salesman.ownerId,
        role: "admin",
        isActive: { $ne: false },
      }).select("_id");

    if (!admin) {
      return jsonResponse(
        {
          success: false,
          message: "Assigned Admin account is inactive or unavailable.",
        },
        403
      );
    }

    // 6. Verify Business Profile belongs to the same Admin
    const businessProfile = await BusinessProfile.findOne({
      _id: salesman.businessProfileId,
      ownerId: admin._id,
      isActive: true,
    })
      .select("_id legalName tradeName")
      .lean();

    if (!businessProfile) {
      return jsonResponse(
        {
          success: false,
          message: "Assigned Business Profile is invalid or inactive.",
        },
        403
      );
    }

    // 7. Return safe session information
    return jsonResponse(
      {
        success: true,
        message: "Salesman session and Business Profile verified.",
        user: {
          id: salesman._id.toString(),
          name: salesman.name,
          email: salesman.email,
          role: "salesman",
          isActive: salesman.isActive,
          businessProfile: {
            id: businessProfile._id.toString(),
            legalName: businessProfile.legalName,
            tradeName: businessProfile.tradeName,
          },
        },
      },
      200
    );
  } catch (error: unknown) {
    console.error(
      "SALESMAN SESSION API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to verify salesman session.",
      },
      500
    );
  }
}
