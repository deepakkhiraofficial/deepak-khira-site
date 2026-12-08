
import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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
    // 1. Validate content type
    const contentType = req.headers.get("content-type") || "";

    if (!contentType.toLowerCase().includes("application/json")) {
      return jsonResponse(
        { success: false, message: "Content-Type must be application/json." },
        415
      );
    }

    // 2. Parse request
    let body: unknown;

    try {
      body = await req.json();
    } catch {
      return jsonResponse(
        { success: false, message: "Invalid JSON request body." },
        400
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return jsonResponse(
        { success: false, message: "Invalid request data." },
        400
      );
    }

    const data = body as Record<string, unknown>;

    const name =
      typeof data.name === "string" ? data.name.trim() : "";

    const email =
      typeof data.email === "string"
        ? data.email.trim().toLowerCase()
        : "";

    const password =
      typeof data.password === "string" ? data.password : "";

    // 3. Validate name
    if (name.length < 2 || name.length > 100) {
      return jsonResponse(
        { success: false, message: "Name must be between 2 and 100 characters." },
        400
      );
    }

    // 4. Validate email
    if (
      email.length > 254 ||
      !EMAIL_REGEX.test(email)
    ) {
      return jsonResponse(
        { success: false, message: "Please enter a valid email address." },
        400
      );
    }

    // 5. Validate password
    if (password.length < 6) {
      return jsonResponse(
        { success: false, message: "Password must be at least 6 characters." },
        400
      );
    }

    const passwordBytes = new TextEncoder().encode(password).length;

    if (passwordBytes > 72) {
      return jsonResponse(
        { success: false, message: "Password must not exceed 72 UTF-8 bytes." },
        400
      );
    }

    // 6. Connect database
    await connectDB();

    // 7. Check duplicate email
    const existingUser = await User.findOne({ email }).select("_id");

    if (existingUser) {
      return jsonResponse(
        { success: false, message: "This email is already registered." },
        409
      );
    }

    // 8. Hash password
    const hashedPassword = await bcrypt.hash(password, BCRYPT_COST);

    // 9. Create customer account
    // Never accept role, ownerId or businessProfileId from public signup.
    const newUser = await User.create({
      name,
      email,
      password: hashedPassword,
      role: "user",
      isActive: true,
    });

    // 10. Return safe response
    return jsonResponse(
      {
        success: true,
        message: "Account created successfully. Please login.",
        user: {
          id: newUser._id.toString(),
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
        },
      },
      201
    );
  } catch (error: unknown) {
    // Handle duplicate email race condition
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return jsonResponse(
        { success: false, message: "This email is already registered." },
        409
      );
    }

    console.error(
      "CUSTOMER SIGNUP ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to create account. Please try again later.",
      },
      500
    );
  }
}
