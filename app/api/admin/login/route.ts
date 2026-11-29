
import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// ============================================================
// ADMIN LOGIN API
// ============================================================

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JWT_EXPIRES_IN = "7d";
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export async function POST(req: Request) {
  try {
    // ========================================================
    // 1. CHECK JWT CONFIGURATION
    // ========================================================

    const JWT_SECRET = process.env.JWT_SECRET;

    if (!JWT_SECRET) {
      console.error("ADMIN LOGIN: JWT_SECRET is not configured.");

      return jsonResponse(
        {
          success: false,
          message: "Authentication service is not configured.",
        },
        500
      );
    }

    // ========================================================
    // 2. CHECK CONTENT TYPE
    // ========================================================

    const contentType = req.headers.get("content-type") || "";

    if (!contentType.toLowerCase().includes("application/json")) {
      return jsonResponse(
        {
          success: false,
          message: "Content-Type must be application/json.",
        },
        415
      );
    }

    // ========================================================
    // 3. PARSE REQUEST BODY
    // ========================================================

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return jsonResponse(
        {
          success: false,
          message: "Invalid request body.",
        },
        400
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid request data.",
        },
        400
      );
    }

    const requestBody = body as Record<string, unknown>;

    // ========================================================
    // 4. EXTRACT INPUTS
    // ========================================================

    const email =
      typeof requestBody.email === "string"
        ? requestBody.email.trim().toLowerCase()
        : "";

    const password =
      typeof requestBody.password === "string"
        ? requestBody.password
        : "";

    // ========================================================
    // 5. VALIDATE EMAIL
    // ========================================================

    if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
      return jsonResponse(
        {
          success: false,
          message: "Please enter a valid email address.",
        },
        400
      );
    }

    // ========================================================
    // 6. VALIDATE PASSWORD INPUT
    // ========================================================

    if (!password) {
      return jsonResponse(
        {
          success: false,
          message: "Email and password are required.",
        },
        400
      );
    }

    if (new TextEncoder().encode(password).length > 72) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid email or password.",
        },
        401
      );
    }

    // ========================================================
    // 7. CONNECT DATABASE
    // ========================================================

    await connectDB();

    // ========================================================
    // 8. FIND ADMIN ONLY
    // ========================================================

    const admin = await User.findOne({
      email,
      role: "admin",
    }).select("+password");

    // ========================================================
    // 9. GENERIC AUTHENTICATION ERROR
    // ========================================================

    if (
      !admin ||
      typeof admin.password !== "string" ||
      !admin.password
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid email or password.",
        },
        401
      );
    }

    // ========================================================
    // 10. VERIFY PASSWORD
    // ========================================================

    const passwordValid = await bcrypt.compare(
      password,
      admin.password
    );

    if (!passwordValid) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid email or password.",
        },
        401
      );
    }

    // ========================================================
// CHECK ADMIN ACCOUNT STATUS
// ========================================================

if (admin.isActive === false) {
  return jsonResponse(
    {
      success: false,
      message: "This admin account has been disabled.",
    },
    403
  );
}


    // ========================================================
    // 11. CREATE ADMIN JWT
    // ========================================================

    const token = jwt.sign(
      {
        id: admin._id.toString(),
        role: "admin",
      },
      JWT_SECRET,
      {
        algorithm: "HS256",
        expiresIn: JWT_EXPIRES_IN,
      }
    );

    // ========================================================
    // 12. CREATE RESPONSE
    // ========================================================

    const response = jsonResponse(
      {
        success: true,
        message: "Admin login successful.",
        user: {
          id: admin._id.toString(),
          name: admin.name,
          email: admin.email,
          role: "admin",
        },
      },
      200
    );

    // ========================================================
    // 13. SET SECURE ADMIN COOKIE
    // ========================================================

    response.cookies.set({
      name: "admin-token",
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: COOKIE_MAX_AGE,
      path: "/",
    });

    return response;
  } catch (error: unknown) {
    console.error(
      "ADMIN LOGIN API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to process admin login. Please try again later.",
      },
      500
    );
  }
}
