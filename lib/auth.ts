
import { cookies } from "next/headers";
import jwt, { type JwtPayload } from "jsonwebtoken";

import connectDB from "@/lib/mongodb";
import User from "@/models/User";

import {
  ADMIN_SYSTEM_PERMISSIONS,
  normalizeAdminPermissions,
} from "@/config/admin/permissions";

import type {
  AdminPermission,
  AdminSystemPermission,
} from "@/config/admin/permissions";

// ============================================================
// AUTH TYPES
// ============================================================

export type AuthRole = "user" | "admin" | "salesman";

export type AdminType = "PRIMARY" | "NORMAL";

export type AuthUser = {
  id: string;
  role: AuthRole;
};

export type AdminAuthUser = AuthUser & {
  role: "admin";
  adminType: AdminType | null;
  adminPermissions: AdminPermission[];
  systemPermissions: AdminSystemPermission[];
  permissions: string[];
};

export type AdminPermissionRequirement =
  | AdminPermission
  | AdminSystemPermission;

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
): Promise<AuthUser | AdminAuthUser | null> {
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
    if (expectedRole === "admin") {
      const admin = await User.findOne({
        _id: auth.id,
        role: "admin",
        isActive: true,
      })
        .select("_id role adminType adminPermissions")
        .lean();

      if (!admin) {
        return null;
      }

      // 4. Normalize module permissions from database
      const adminPermissions = normalizeAdminPermissions(
        admin.adminPermissions
      );

      // 5. Only PRIMARY admin receives system permissions
      const adminType: AdminType | null =
        admin.adminType === "PRIMARY" ||
        admin.adminType === "NORMAL"
          ? admin.adminType
          : null;

      const systemPermissions: AdminSystemPermission[] =
        adminType === "PRIMARY"
          ? [...ADMIN_SYSTEM_PERMISSIONS]
          : [];

      // 6. Combined permissions for authorization checks
      const permissions = [
        ...new Set([
          ...adminPermissions,
          ...systemPermissions,
        ]),
      ];

      return {
        id: String(admin._id),
        role: "admin",
        adminType,
        adminPermissions,
        systemPermissions,
        permissions,
      };
    }

    // User and Salesman authentication
    const activeUser = await User.findOne({
      _id: auth.id,
      role: expectedRole,
      isActive: true,
    })
      .select("_id role")
      .lean();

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

export async function requireAdmin(): Promise<AdminAuthUser | null> {
  const auth = await getAuthUser("admin-token");

  if (!auth || auth.role !== "admin") {
    return null;
  }

  return auth as AdminAuthUser;
}

// ============================================================
// REQUIRE SALESMAN
// ============================================================

export async function requireSalesman(): Promise<AuthUser | null> {
  return getAuthUser("salesman-token");
}

// ============================================================
// ADMIN PERMISSION CHECK
// EXACT MATCH ONLY
// ============================================================

export async function requireAdminPermission(
  permission: AdminPermissionRequirement
): Promise<AdminAuthUser | null> {
  const admin = await requireAdmin();

  if (!admin) {
    return null;
  }

  if (!admin.permissions.includes(permission)) {
    return null;
  }

  return admin;
}

// ============================================================
// REQUIRE ANY ADMIN PERMISSION
// ============================================================

export async function requireAnyAdminPermission(
  permissions: AdminPermissionRequirement[]
): Promise<AdminAuthUser | null> {
  if (permissions.length === 0) {
    return null;
  }

  const admin = await requireAdmin();

  if (!admin) {
    return null;
  }

  const hasAnyPermission = permissions.some((permission) =>
    admin.permissions.includes(permission)
  );

  return hasAnyPermission ? admin : null;
}

// ============================================================
// REQUIRE ALL ADMIN PERMISSIONS
// ============================================================

export async function requireAllAdminPermissions(
  permissions: AdminPermissionRequirement[]
): Promise<AdminAuthUser | null> {
  if (permissions.length === 0) {
    return null;
  }

  const admin = await requireAdmin();

  if (!admin) {
    return null;
  }

  const hasAllPermissions = permissions.every((permission) =>
    admin.permissions.includes(permission)
  );

  return hasAllPermissions ? admin : null;
}

// ============================================================
// PRIMARY ADMIN CHECK
// ============================================================

export async function requirePrimaryAdmin(): Promise<AdminAuthUser | null> {
  const admin = await requireAdmin();

  if (!admin || admin.adminType !== "PRIMARY") {
    return null;
  }

  return admin;
}
