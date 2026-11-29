
import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ============================================================
// ADMIN SIGNUP API
// Only an authenticated existing admin can create another admin.
// ============================================================

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_REQUEST_SIZE = 16 * 1024;
const BCRYPT_COST = 12;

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
    // 1. CHECK AUTHENTICATION
    // ========================================================

    const authenticatedAdmin = await requireAdmin();

    if (!authenticatedAdmin) {
      return jsonResponse(
        {
          success: false,
          message: "Unauthorized. Admin access required.",
        },
        401
      );
    }

    // ========================================================
    // 2. CHECK REQUEST SIZE
    // ========================================================

    const contentLength = Number(
      req.headers.get("content-length") || 0
    );

    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_REQUEST_SIZE
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Request body is too large.",
        },
        413
      );
    }

    // ========================================================
    // 3. CHECK CONTENT TYPE
    // ========================================================

    const contentType =
      req.headers.get("content-type") || "";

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
    // 4. PARSE REQUEST BODY
    // ========================================================

    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return jsonResponse(
        {
          success: false,
          message: "Invalid JSON request body.",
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
    // 5. EXTRACT ALLOWED FIELDS
    // role IS INTENTIONALLY NOT ACCEPTED FROM CLIENT
    // ========================================================

    const name =
      typeof requestBody.name === "string"
        ? requestBody.name.trim()
        : "";

    const email =
      typeof requestBody.email === "string"
        ? requestBody.email.trim().toLowerCase()
        : "";

    const password =
      typeof requestBody.password === "string"
        ? requestBody.password
        : "";

    // ========================================================
    // 6. VALIDATE NAME
    // ========================================================

    if (!name) {
      return jsonResponse(
        {
          success: false,
          message: "Admin name is required.",
        },
        400
      );
    }

    if (name.length < 2 || name.length > 100) {
      return jsonResponse(
        {
          success: false,
          message: "Name must be between 2 and 100 characters.",
        },
        400
      );
    }

    // ========================================================
    // 7. VALIDATE EMAIL
    // ========================================================

    if (!email) {
      return jsonResponse(
        {
          success: false,
          message: "Email is required.",
        },
        400
      );
    }

    if (email.length > 254 || !EMAIL_REGEX.test(email)) {
      return jsonResponse(
        {
          success: false,
          message: "Please enter a valid email address.",
        },
        400
      );
    }

    // ========================================================
    // 8. VALIDATE PASSWORD
    // bcrypt supports a maximum of 72 UTF-8 bytes.
    // ========================================================

    if (!password) {
      return jsonResponse(
        {
          success: false,
          message: "Password is required.",
        },
        400
      );
    }

    const passwordBytes = new TextEncoder().encode(password).length;

    if (password.length < 12) {
      return jsonResponse(
        {
          success: false,
          message: "Admin password must contain at least 12 characters.",
        },
        400
      );
    }

    if (passwordBytes > 72) {
      return jsonResponse(
        {
          success: false,
          message: "Password must not exceed 72 UTF-8 bytes.",
        },
        400
      );
    }

    if (
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      return jsonResponse(
        {
          success: false,
          message:
            "Password must include uppercase, lowercase, number and special character.",
        },
        400
      );
    }

    // ========================================================
    // 9. DATABASE CONNECTION
    // ========================================================

    await connectDB();

    // ========================================================
    // 10. VERIFY CREATOR STILL EXISTS AS AN ADMIN
    // ========================================================

    const creator = await User.findOne({
      _id: authenticatedAdmin.id,
      role: "admin",
    }).select("_id");

    if (!creator) {
      return jsonResponse(
        {
          success: false,
          message: "Admin account is no longer authorized.",
        },
        403
      );
    }

    // ========================================================
    // 11. CHECK DUPLICATE EMAIL
    // ========================================================

    const existingUser = await User.findOne({ email })
      .select("_id");

    if (existingUser) {
      return jsonResponse(
        {
          success: false,
          message: "This email is already registered.",
        },
        409
      );
    }

    // ========================================================
    // 12. HASH PASSWORD
    // ========================================================

    const hashedPassword = await bcrypt.hash(
      password,
      BCRYPT_COST
    );

    // ========================================================
    // 13. CREATE ADMIN
    // ROLE IS ALWAYS ASSIGNED BY SERVER
    // ========================================================

    const newAdmin = await User.create({
      name,
      email,
      password: hashedPassword,
      role: "admin",
    });

    // ========================================================
    // 14. SUCCESS RESPONSE
    // Do not issue a new token or replace creator's cookie.
    // ========================================================

    return jsonResponse(
      {
        success: true,
        message: "Admin account created successfully.",
        admin: {
          id: newAdmin._id.toString(),
          name: newAdmin.name,
          email: newAdmin.email,
          role: newAdmin.role,
          createdAt: newAdmin.createdAt,
        },
      },
      201
    );
  } catch (error: unknown) {
    // ========================================================
    // 15. HANDLE DUPLICATE EMAIL RACE CONDITION
    // ========================================================

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return jsonResponse(
        {
          success: false,
          message: "This email is already registered.",
        },
        409
      );
    }

    // ========================================================
    // 16. INTERNAL ERROR
    // Never expose database or internal error details.
    // ========================================================

    console.error(
      "ADMIN SIGNUP API ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to create admin account. Please try again later.",
      },
      500
    );
  }
}
