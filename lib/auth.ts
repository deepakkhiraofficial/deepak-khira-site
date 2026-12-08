
import { cookies } from "next/headers";
import jwt, { type JwtPayload } from "jsonwebtoken";

import connectDB from "@/lib/mongodb";
import User from "@/models/User";

// ============================================================
// AUTH TYPES
// ============================================================

export type AuthRole = "user" | "admin" | "salesman";

export type AuthUser = {
  id: string;
  role: AuthRole;
};

type AuthCookieName =
  | "auth-token"
  | "admin-token"
  | "salesman-token";

type VerifiedAuthPayload = JwtPayload & {
  id: string;
  role: AuthRole;
  iat: number;
  exp: number;
};

// ============================================================
// CONSTANTS
// ============================================================

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const COOKIE_ROLE_MAP: Record<AuthCookieName, AuthRole> = {
  "auth-token": "user",
  "admin-token": "admin",
  "salesman-token": "salesman",
};

// ============================================================
// VERIFY JWT TOKEN
// ============================================================

function verifyAuthToken(
  token: string,
  expectedRole: AuthRole
): AuthUser | null {
  const JWT_SECRET = process.env.JWT_SECRET;

  if (!JWT_SECRET) {
    console.error("AUTH: JWT_SECRET is not configured.");
    return null;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"],
    });

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      Array.isArray(decoded)
    ) {
      return null;
    }

    const payload = decoded as VerifiedAuthPayload;

    if (
      typeof payload.id !== "string" ||
      !OBJECT_ID_REGEX.test(payload.id)
    ) {
      return null;
    }

    if (
      payload.role !== "user" &&
      payload.role !== "admin" &&
      payload.role !== "salesman"
    ) {
      return null;
    }

    if (payload.role !== expectedRole) {
      return null;
    }

    if (
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      typeof payload.iat !== "number" ||
      !Number.isFinite(payload.iat)
    ) {
      return null;
    }

    if (
      payload.iat > Math.floor(Date.now() / 1000) ||
      payload.exp <= payload.iat
    ) {
      return null;
    }

    return {
      id: payload.id,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

// ============================================================
// GET AUTHENTICATED USER
// JWT + DATABASE + ACTIVE STATUS
// ============================================================

export async function getAuthUser(
  cookieName: AuthCookieName = "auth-token"
): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(cookieName)?.value;

    if (!token) {
      return null;
    }

    const expectedRole = COOKIE_ROLE_MAP[cookieName];

    // 1. Verify JWT
    const auth = verifyAuthToken(token, expectedRole);

    if (!auth) {
      return null;
    }

    // 2. Connect database
    await connectDB();

    // 3. Verify current database account status and role
    const activeUser = await User.findOne({
      _id: auth.id,
      role: expectedRole,
      isActive: true,
    })
      .select("_id role")
      .lean();

    // 4. Reject inactive, missing or role-changed accounts
    if (!activeUser) {
      return null;
    }

    return {
      id: String(activeUser._id),
      role: expectedRole,
    };
  } catch (error) {
    console.error(
      "AUTH: Unable to authenticate user.",
      error instanceof Error ? error.message : "Unknown error"
    );

    return null;
  }
}

// ============================================================
// REQUIRE USER
// ============================================================

export async function requireUser(): Promise<AuthUser | null> {
  return getAuthUser("auth-token");
}

// ============================================================
// REQUIRE ADMIN
// ============================================================

export async function requireAdmin(): Promise<AuthUser | null> {
  return getAuthUser("admin-token");
}

// ============================================================
// REQUIRE SALESMAN
// ============================================================

export async function requireSalesman(): Promise<AuthUser | null> {
  return getAuthUser("salesman-token");
}
