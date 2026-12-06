
import { NextRequest, NextResponse } from "next/server";

// ============================================================
// CONFIGURATION
// ============================================================

const JWT_SECRET = process.env.JWT_SECRET;

const TOKEN_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const CLOCK_TOLERANCE_SECONDS = 60;
const MAX_TOKEN_LENGTH = 8192;

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

type AuthRole = "user" | "admin";

type AuthPayload = {
  id: string;
  role: AuthRole;
  iat: number;
  exp: number;
};

// ============================================================
// BASE64URL DECODER
// ============================================================

function base64UrlToBytes(value: string): Uint8Array | null {
  try {
    if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) {
      return null;
    }

    const base64 = value
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const padded =
      base64 + "=".repeat((4 - (base64.length % 4)) % 4);

    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    return bytes;
  } catch {
    return null;
  }
}

// ============================================================
// SAFE JSON DECODER
// ============================================================

function decodeJson<T>(bytes: Uint8Array): T | null {
  try {
    const text = new TextDecoder("utf-8", {
      fatal: true,
    }).decode(bytes);

    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

// ============================================================
// VERIFY JWT
// ============================================================

async function verifyToken(
  token: string,
  expectedRole: AuthRole
): Promise<AuthPayload | null> {
  if (!JWT_SECRET) {
    console.error("PROXY: JWT_SECRET is not configured.");
    return null;
  }

  if (
    typeof token !== "string" ||
    token.length > MAX_TOKEN_LENGTH
  ) {
    return null;
  }

  try {
    const parts = token.split(".");

    if (parts.length !== 3) {
      return null;
    }

    const [encodedHeader, encodedPayload, encodedSignature] =
      parts;

    // ========================================================
    // 1. DECODE JWT HEADER
    // ========================================================

    const headerBytes = base64UrlToBytes(encodedHeader);

    if (!headerBytes) {
      return null;
    }

    const header = decodeJson<{
      alg?: string;
      typ?: string;
      [key: string]: unknown;
    }>(headerBytes);

    if (!header || typeof header !== "object") {
      return null;
    }

    // Only HS256 is allowed.
    if (header.alg !== "HS256") {
      return null;
    }

    if (header.typ !== undefined && header.typ !== "JWT") {
      return null;
    }

    // Reject unsupported JWT header extensions.
    if (
      Object.keys(header).some(
        (key) => key !== "alg" && key !== "typ"
      )
    ) {
      return null;
    }

    // ========================================================
    // 2. DECODE PAYLOAD
    // ========================================================

    const payloadBytes = base64UrlToBytes(encodedPayload);

    if (!payloadBytes) {
      return null;
    }

    const payload = decodeJson<Record<string, unknown>>(
      payloadBytes
    );

    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload)
    ) {
      return null;
    }

    // ========================================================
    // 3. VALIDATE ID AND ROLE
    // ========================================================

    if (
      typeof payload.id !== "string" ||
      !OBJECT_ID_REGEX.test(payload.id)
    ) {
      return null;
    }

    if (
      payload.role !== "user" &&
      payload.role !== "admin"
    ) {
      return null;
    }

    if (payload.role !== expectedRole) {
      return null;
    }

    // ========================================================
    // 4. EXPIRATION IS REQUIRED
    // ========================================================

    if (
      typeof payload.exp !== "number" ||
      !Number.isSafeInteger(payload.exp) ||
      payload.exp <= 0
    ) {
      return null;
    }

    // ========================================================
    // 5. ISSUED AT IS REQUIRED
    // ========================================================

    if (
      typeof payload.iat !== "number" ||
      !Number.isSafeInteger(payload.iat) ||
      payload.iat <= 0
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);

    // Reject tokens issued too far in the future.
    if (payload.iat > now + CLOCK_TOLERANCE_SECONDS) {
      return null;
    }

    // Reject expired tokens.
    if (payload.exp <= now) {
      return null;
    }

    // Reject invalid or excessive token lifetime.
    if (
      payload.exp <= payload.iat ||
      payload.exp - payload.iat > TOKEN_MAX_AGE_SECONDS
    ) {
      return null;
    }

    // ========================================================
    // 6. VERIFY HMAC SIGNATURE
    // ========================================================

    const secretBytes = new TextEncoder().encode(JWT_SECRET);

    const secretBuffer = new ArrayBuffer(
      secretBytes.byteLength
    );

    new Uint8Array(secretBuffer).set(secretBytes);

    const secretKey = await crypto.subtle.importKey(
      "raw",
      secretBuffer,
      {
        name: "HMAC",
        hash: "SHA-256",
      },
      false,
      ["verify"]
    );

    const signatureBytes = base64UrlToBytes(
      encodedSignature
    );

    if (!signatureBytes || signatureBytes.byteLength !== 32) {
      return null;
    }

    const signatureBuffer = new ArrayBuffer(
      signatureBytes.byteLength
    );

    new Uint8Array(signatureBuffer).set(signatureBytes);

    const signedData = new TextEncoder().encode(
      `${encodedHeader}.${encodedPayload}`
    );

    const signedDataBuffer = new ArrayBuffer(
      signedData.byteLength
    );

    new Uint8Array(signedDataBuffer).set(signedData);

    const signatureValid = await crypto.subtle.verify(
      "HMAC",
      secretKey,
      signatureBuffer,
      signedDataBuffer
    );

    if (!signatureValid) {
      return null;
    }

    return {
      id: payload.id,
      role: payload.role,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

// ============================================================
// CLEAR AUTH COOKIE
// ============================================================

function clearAuthCookie(
  response: NextResponse,
  cookieName: string
) {
  response.cookies.set({
    name: cookieName,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    expires: new Date(0),
    maxAge: 0,
    path: "/",
  });
}

// ============================================================
// REDIRECT HELPERS
// ============================================================

function redirectToLogin(
  req: NextRequest,
  loginPath: string
) {
  const loginUrl = new URL(loginPath, req.url);

  loginUrl.searchParams.set(
    "redirect",
    req.nextUrl.pathname
  );

  return NextResponse.redirect(loginUrl);
}

// ============================================================
// PROXY HANDLER
// ============================================================

export async function proxy(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  // ==========================================================
  // ADMIN ROUTES
  // ==========================================================

  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  ) {
    // Admin login is public.
    // Redirect an already authenticated admin away from login.
if (pathname === "/admin/login") {
  const adminToken = req.cookies.get("admin-token")?.value;

  if (!adminToken) {
    return NextResponse.next();
  }

  const payload = await verifyToken(adminToken, "admin");

  if (!payload) {
    const response = NextResponse.next();
    clearAuthCookie(response, "admin-token");
    return response;
  }

  const requestedPath = req.nextUrl.searchParams.get("redirect");

  const safeRedirect =
    requestedPath &&
    requestedPath.startsWith("/admin/") &&
    !requestedPath.startsWith("//") &&
    requestedPath !== "/admin/login"
      ? requestedPath
      : "/admin";

  return NextResponse.redirect(
    new URL(safeRedirect, req.url)
  );
}

    const adminToken = req.cookies.get("admin-token")?.value;
     
    console.log("ADMIN AUTH DEBUG:", {
      pathname,
      cookiePresent: Boolean(adminToken),
      jwtSecretConfigured: Boolean(JWT_SECRET),
    });

    if (!adminToken) {
      console.log("ADMIN AUTH FAILED: Cookie missing");
      return redirectToLogin(req, "/admin/login");
    }

    const payload = await verifyToken(
      adminToken,
      "admin"
    );

    console.log("ADMIN TOKEN VALID:", Boolean(payload));

    if (!payload) {
      console.log("ADMIN AUTH FAILED: Invalid token");
      const response = redirectToLogin(
        req,
        "/admin/login"
      );

      clearAuthCookie(response, "admin-token");

      return response;
    }

    return NextResponse.next();
  }

  // ==========================================================
  // USER DASHBOARD ROUTES
  // ==========================================================

  if (
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/")
  ) {
    const userToken = req.cookies.get("auth-token")?.value;

    if (!userToken) {
      return redirectToLogin(req, "/login");
    }

    const payload = await verifyToken(
      userToken,
      "user"
    );

    if (!payload) {
      const response = redirectToLogin(
        req,
        "/login"
      );

      clearAuthCookie(response, "auth-token");

      return response;
    }

    return NextResponse.next();
  }

  // ==========================================================
  // PUBLIC ROUTES
  // ==========================================================

  return NextResponse.next();
}

// ============================================================
// ROUTE MATCHER
// ============================================================

export const config = {
  matcher: [
    "/admin/:path*",
    "/dashboard/:path*",
  ],
};
