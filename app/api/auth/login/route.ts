
import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// ============================================================
// USER LOGIN API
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
      console.error("USER LOGIN: JWT_SECRET is not configured.");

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
    // 8. FIND USER ONLY
    // Admin accounts cannot use User Login.
    // ========================================================

    const user = await User.findOne({
      email,
      role: "user",
    }).select("+password");

    // ========================================================
    // 9. GENERIC AUTHENTICATION ERROR
    // ========================================================

    if (!user || typeof user.password !== "string" || !user.password) {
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
      user.password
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
// CHECK USER ACCOUNT STATUS
// ========================================================

if (user.isActive === false) {
  return jsonResponse(
    {
      success: false,
      message: "Your account has been disabled. Please contact support.",
    },
    403
  );
}

    // ========================================================
    // 11. CREATE USER JWT
    // ========================================================

    const token = jwt.sign(
      {
        id: user._id.toString(),
        role: "user",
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
        message: "Login successful.",
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: "user",
        },
      },
      200
    );

    // ========================================================
    // 13. SET SECURE USER COOKIE
    // ========================================================

    response.cookies.set({
      name: "auth-token",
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
      "USER LOGIN API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to process login. Please try again later.",
      },
      500
    );
  }
}
