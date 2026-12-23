
import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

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
    // 1. Validate JWT configuration
    const JWT_SECRET = process.env.JWT_SECRET;

    if (!JWT_SECRET) {
      return jsonResponse(
        {
          success: false,
          message: "Authentication service is not configured.",
        },
        500
      );
    }

    // 2. Validate content type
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

    // 3. Parse request body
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

    const email =
      typeof requestBody.email === "string"
        ? requestBody.email.trim().toLowerCase()
        : "";

    const password =
      typeof requestBody.password === "string"
        ? requestBody.password
        : "";

    // 4. Validate email
    if (
      !email ||
      email.length > 254 ||
      !EMAIL_REGEX.test(email)
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Please enter a valid email address.",
        },
        400
      );
    }

    // 5. Validate password
    if (
      !password ||
      new TextEncoder().encode(password).length > 72
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid email or password.",
        },
        401
      );
    }

    // 6. Connect database
    await connectDB();

    // 7. Find salesman only
    const salesman = await User.findOne({
      email,
      role: "salesman",
    }).select("+password");

    if (
      !salesman ||
      typeof salesman.password !== "string" ||
      !salesman.password
    ) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid email or password.",
        },
        401
      );
    }

    // 8. Check account status
    // 8. Check account status and archive status

if (salesman.isArchived === true) {
  return jsonResponse(
    {
      success: false,
      message: "Your account has been archived. Contact admin.",
    },
    403
  );
}

if (salesman.isActive === false) {
  return jsonResponse(
    {
      success: false,
      message: "Your account has been disabled. Contact admin.",
    },
    403
  );
}

    // 9. Verify password
    const passwordValid = await bcrypt.compare(
      password,
      salesman.password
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

    // 10. Create salesman JWT
    const token = jwt.sign(
      {
        id: salesman._id.toString(),
        role: "salesman",
      },
      JWT_SECRET,
      {
        algorithm: "HS256",
        expiresIn: JWT_EXPIRES_IN,
      }
    );

    // 11. Prepare response
    const response = jsonResponse(
      {
        success: true,
        message: "Salesman login successful.",
        user: {
          id: salesman._id.toString(),
          name: salesman.name,
          email: salesman.email,
          role: "salesman",
        },
      },
      200
    );

    // 12. Set separate HTTP-only cookie
    response.cookies.set({
      name: "salesman-token",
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
      "SALESMAN LOGIN API ERROR:",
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
