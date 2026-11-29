
import { cookies } from "next/headers";
import jwt, { type JwtPayload } from "jsonwebtoken";

// ============================================================
// AUTH TYPES
// ============================================================

export type AuthUser = {
  id: string;
  role: "user" | "admin";
};

type AuthCookieName = "auth-token" | "admin-token";

type VerifiedAuthPayload = JwtPayload & {
  id: string;
  role: "user" | "admin";
  iat: number;
  exp: number;
};

// ============================================================
// CONSTANTS
// ============================================================

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

const COOKIE_ROLE_MAP: Record<AuthCookieName, AuthUser["role"]> = {
  "auth-token": "user",
  "admin-token": "admin",
};

// ============================================================
// VERIFY JWT TOKEN
// ============================================================

function verifyAuthToken(
  token: string,
  expectedRole: AuthUser["role"]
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

    // JWT payload must be an object.
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      Array.isArray(decoded)
    ) {
      return null;
    }

    const payload = decoded as VerifiedAuthPayload;

    // Validate MongoDB ObjectId.
    if (
      typeof payload.id !== "string" ||
      !OBJECT_ID_REGEX.test(payload.id)
    ) {
      return null;
    }

    // Validate role.
    if (
      payload.role !== "user" &&
      payload.role !== "admin"
    ) {
      return null;
    }

    // Cookie role and JWT role must match.
    if (payload.role !== expectedRole) {
      return null;
    }

    // Expiration is mandatory.
    if (
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp)
    ) {
      return null;
    }

    // Issued-at timestamp is mandatory.
    if (
      typeof payload.iat !== "number" ||
      !Number.isFinite(payload.iat)
    ) {
      return null;
    }

    // Reject tokens with invalid timestamps.
    if (payload.iat > Math.floor(Date.now() / 1000)) {
      return null;
    }

    if (payload.exp <= payload.iat) {
      return null;
    }

    return {
      id: payload.id,
      role: payload.role,
    };
  } catch {
    // Invalid signature, expired token or malformed JWT.
    return null;
  }
}

// ============================================================
// GET AUTHENTICATED USER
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

    return verifyAuthToken(token, expectedRole);
  } catch (error) {
    console.error(
      "AUTH: Unable to read authentication cookie.",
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
