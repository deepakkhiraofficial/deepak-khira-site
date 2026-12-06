
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import jwt from "jsonwebtoken";

import connectDB from "@/lib/mongodb";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JwtPayload = {
  id: string;
  role: "user" | "admin";
  iat?: number;
  exp?: number;
};

export async function GET() {
  const requestStartedAt = performance.now();

  const logTime = (step: string) => {
    const elapsed = performance.now() - requestStartedAt;

    console.log(
      `[AUTH TIMING] ${step}: ${elapsed.toFixed(2)}ms`
    );
  };

  try {
    // ========================================================
    // READ COOKIES
    // ========================================================

    const cookieStore = await cookies();

    logTime("Cookies read");

    // ========================================================
    // CHECK USER TOKEN
    // ========================================================

    let token = cookieStore.get("auth-token")?.value;
    let tokenType: "user" | "admin" | null = null;

    // ========================================================
    // CHECK ADMIN TOKEN
    // ========================================================

    if (!token) {
      token = cookieStore.get("admin-token")?.value;
      tokenType = token ? "admin" : null;
    } else {
      tokenType = "user";
    }

    if (!token || !tokenType) {
      logTime("No authentication token");

      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
        },
        { status: 200 }
      );
    }

    // ========================================================
    // JWT SECRET
    // ========================================================

    const JWT_SECRET = process.env.JWT_SECRET;

    if (!JWT_SECRET) {
      console.error(
        "[AUTH] JWT_SECRET is not configured."
      );

      logTime("JWT configuration failed");

      return NextResponse.json(
        {
          success: false,
          authenticated: false,
          message: "Authentication service is not configured.",
        },
        { status: 500 }
      );
    }

    // ========================================================
    // VERIFY JWT TOKEN
    // ========================================================

    const jwtStartedAt = performance.now();

    const decoded = jwt.verify(
      token,
      JWT_SECRET
    ) as JwtPayload;

    console.log(
      `[AUTH TIMING] JWT verification: ${(
        performance.now() - jwtStartedAt
      ).toFixed(2)}ms`
    );

    logTime("JWT verified");

    // ========================================================
    // VALIDATE JWT PAYLOAD
    // ========================================================

    if (
      !decoded.id ||
      !["user", "admin"].includes(decoded.role)
    ) {
      logTime("Invalid JWT payload");

      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
        },
        { status: 200 }
      );
    }

    // ========================================================
    // DATABASE CONNECTION
    // ========================================================

    const dbConnectStartedAt = performance.now();

    await connectDB();

    console.log(
      `[AUTH TIMING] MongoDB connection: ${(
        performance.now() - dbConnectStartedAt
      ).toFixed(2)}ms`
    );

    logTime("MongoDB connected");

    // ========================================================
    // FETCH USER
    // ========================================================

    const userQueryStartedAt = performance.now();

    const user = await User.findById(decoded.id)
      .select("_id name email role")
      .lean();

    console.log(
      `[AUTH TIMING] User query: ${(
        performance.now() - userQueryStartedAt
      ).toFixed(2)}ms`
    );

    logTime("User query completed");

    // ========================================================
    // USER NOT FOUND
    // ========================================================

    if (!user) {
      logTime("User not found");

      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
        },
        { status: 200 }
      );
    }

    // ========================================================
    // ROLE CONSISTENCY CHECK
    // ========================================================

    if (user.role !== decoded.role) {
      logTime("Role mismatch");

      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          user: null,
        },
        { status: 200 }
      );
    }

    // ========================================================
    // AUTHENTICATED RESPONSE
    // ========================================================

    const response = NextResponse.json(
      {
        success: true,
        authenticated: true,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 200 }
    );

    logTime("Request completed successfully");

    return response;

  } catch (error: unknown) {
    // ========================================================
    // ERROR HANDLING
    // ========================================================

    console.error(
      "[AUTH ME ERROR]:",
      error instanceof Error
        ? error.message
        : error
    );

    logTime("Request failed");

    return NextResponse.json(
      {
        success: true,
        authenticated: false,
        user: null,
      },
      { status: 200 }
    );
  }
}
