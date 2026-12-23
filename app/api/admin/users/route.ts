
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { requireAdmin } from "@/lib/auth";

import {
  normalizeAdminPermissions,
  isValidAdminPermission,
} from "@/config/admin/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_COST = 12;
const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

type UserRole = "user" | "admin" | "salesman";
type RequestData = Record<string, unknown>;

type AdminContext = {
  account: {
    _id: mongoose.Types.ObjectId;
    role: string;
    adminType?: string;
    isActive?: boolean;
  };
  permissions: string[];
};

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

function forbidden(
  message = "You do not have permission to perform this action."
) {
  return jsonResponse(
    {
      success: false,
      message,
    },
    403
  );
}

function isRecord(value: unknown): value is RequestData {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isValidRole(value: unknown): value is UserRole {
  return (
    value === "user" ||
    value === "admin" ||
    value === "salesman"
  );
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

function isValidAdminPermissions(
  value: unknown
): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (permission): permission is string =>
        typeof permission === "string" &&
        isValidAdminPermission(permission)
    )
  );
}

async function parseBody(
  req: Request
): Promise<RequestData | null> {
  const contentType = req.headers.get("content-type") || "";

  if (!contentType.toLowerCase().includes("application/json")) {
    return null;
  }

  try {
    const body: unknown = await req.json();
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

/**
 * Verify authenticated admin and confirm active DB account.
 * Permissions are resolved from the database-backed auth helper.
 */
async function getActiveAdmin(): Promise<AdminContext | null> {
  const auth = await requireAdmin();

  if (!auth || !mongoose.Types.ObjectId.isValid(auth.id)) {
    return null;
  }

  const account = await User.findOne({
    _id: auth.id,
    role: "admin",
    isActive: { $ne: false },
  }).select("_id role adminType isActive");

  if (!account) {
    return null;
  }

  return {
    account: {
      _id: account._id,
      role: account.role,
      adminType: account.adminType,
      isActive: account.isActive,
    },
    permissions: auth.permissions,
  };
}

function hasSystemPermission(
  admin: AdminContext,
  permission: string
): boolean {
  return admin.permissions.includes(permission);
}

function serializeUser(user: {
  _id: unknown;
  name: string;
  email: string;
  role: string;
  adminType?: string;
  adminPermissions?: string[];
  isActive?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,

    ...(user.role === "admin"
      ? {
          adminType: user.adminType ?? "NORMAL",
          adminPermissions: user.adminPermissions ?? [],
        }
      : {}),

    isActive: user.isActive !== false,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
}

/**
 * GET
 *
 * Primary Admin:
 * - Can view all accounts.
 *
 * Normal Admin:
 * - Can view users and salesmen.
 * - Cannot view admin accounts.
 */
export async function GET() {
  try {
    await connectDB();

    const admin = await getActiveAdmin();

    if (!admin) {
      return jsonResponse(
        {
          success: false,
          message: "Unauthorized. Active admin access required.",
        },
        401
      );
    }

    const canViewAdminAccounts = hasSystemPermission(
      admin,
      "admin.accounts.view"
    );

    const users = await User.find(
      canViewAdminAccounts
        ? {}
        : { role: { $ne: "admin" } }
    )
      .select(
        "name email role adminType adminPermissions createdAt updatedAt isActive"
      )
      .sort({ createdAt: -1 })
      .lean();

    return jsonResponse({
      success: true,
      count: users.length,
      users: users.map(serializeUser),
    });
  } catch (error: unknown) {
    console.error(
      "ADMIN USERS GET ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to fetch users.",
      },
      500
    );
  }
}

/**
 * POST
 *
 * Allowed roles: user, admin, salesman
 *
 * Admin creation:
 * - Requires admin.accounts.create
 * - Requires admin.accounts.permissions.manage
 * - Requires explicitly valid adminPermissions
 * - New Admin is always NORMAL
 */
export async function POST(req: Request) {
  try {
    await connectDB();

    const admin = await getActiveAdmin();

    if (!admin) {
      return jsonResponse(
        {
          success: false,
          message: "Unauthorized. Active admin access required.",
        },
        401
      );
    }

    const data = await parseBody(req);

    if (!data) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid JSON request body.",
        },
        400
      );
    }

    const name =
      typeof data.name === "string" ? data.name.trim() : "";

    const email =
      typeof data.email === "string"
        ? data.email.trim().toLowerCase()
        : "";

    const password =
      typeof data.password === "string" ? data.password : "";

    const role = data.role ?? "user";

    if (!isValidRole(role)) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid user role.",
        },
        400
      );
    }

    if (role === "admin") {
      if (
        !hasSystemPermission(admin, "admin.accounts.create")
      ) {
        return forbidden("You cannot create admin accounts.");
      }

      if (
        !hasSystemPermission(
          admin,
          "admin.accounts.permissions.manage"
        )
      ) {
        return forbidden("You cannot assign admin permissions.");
      }

      if (!isValidAdminPermissions(data.adminPermissions)) {
        return jsonResponse(
          {
            success: false,
            message: "Valid adminPermissions must be provided.",
          },
          400
        );
      }
    } else if (data.adminPermissions !== undefined) {
      return jsonResponse(
        {
          success: false,
          message:
            "Admin permissions can only be assigned to admin accounts.",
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

    if (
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

    if (password.length < 6) {
      return jsonResponse(
        {
          success: false,
          message: "Password must be at least 6 characters.",
        },
        400
      );
    }

    const passwordBytes = new TextEncoder().encode(password).length;

    if (passwordBytes > 72) {
      return jsonResponse(
        {
          success: false,
          message: "Password must not exceed 72 UTF-8 bytes.",
        },
        400
      );
    }

    const existingUser = await User.findOne({ email }).select("_id");

    if (existingUser) {
      return jsonResponse(
        {
          success: false,
          message: "This email is already registered.",
        },
        409
      );
    }

    const hashedPassword = await bcrypt.hash(
      password,
      BCRYPT_COST
    );

    const newUser = await User.create({
      name,
      email,
      password: hashedPassword,
      role,
      isActive: true,

      ...(role === "admin"
        ? {
            adminType: "NORMAL",
            adminPermissions: normalizeAdminPermissions(
              data.adminPermissions as string[]
            ),
          }
        : {}),
    });

    return jsonResponse(
      {
        success: true,
        message: "User created successfully.",
        user: serializeUser(newUser),
      },
      201
    );
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      return jsonResponse(
        {
          success: false,
          message: "This email is already registered.",
        },
        409
      );
    }

    console.error(
      "ADMIN USERS POST ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to create user.",
      },
      500
    );
  }
}

/**
 * PATCH
 *
 * action: "update"
 * action: "status"
 *
 * Admin account operations require system permissions.
 * Normal user and salesman operations retain existing access.
 */
export async function PATCH(req: Request) {
  try {
    await connectDB();

    const admin = await getActiveAdmin();

    if (!admin) {
      return jsonResponse(
        {
          success: false,
          message: "Unauthorized. Active admin access required.",
        },
        401
      );
    }

    const data = await parseBody(req);

    if (!data) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid JSON request body.",
        },
        400
      );
    }

    const userId =
      typeof data.userId === "string" ? data.userId.trim() : "";

    if (!OBJECT_ID_REGEX.test(userId)) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid user ID.",
        },
        400
      );
    }

    const targetUser = await User.findById(userId);

    if (!targetUser) {
      return jsonResponse(
        {
          success: false,
          message: "User not found.",
        },
        404
      );
    }

    const isTargetAdmin = targetUser.role === "admin";
    const isPrimaryTarget = targetUser.adminType === "PRIMARY";

    // Never allow clients to directly control adminType.
    if (data.adminType !== undefined) {
      return jsonResponse(
        {
          success: false,
          message: "Admin type cannot be changed directly.",
        },
        400
      );
    }

    // ----------------------------------------
    // UPDATE USER DETAILS
    // ----------------------------------------

    if (data.action === "update") {
      if (
        isTargetAdmin &&
        !hasSystemPermission(admin, "admin.accounts.update")
      ) {
        return forbidden("You cannot update admin accounts.");
      }

      if (
        data.adminPermissions !== undefined &&
        !hasSystemPermission(
          admin,
          "admin.accounts.permissions.manage"
        )
      ) {
        return forbidden("You cannot manage admin permissions.");
      }

      if (
        isPrimaryTarget &&
        data.role !== undefined &&
        data.role !== "admin"
      ) {
        return forbidden("Primary Admin role cannot be changed.");
      }

      if (data.adminPermissions !== undefined) {
        if (!isValidAdminPermissions(data.adminPermissions)) {
          return jsonResponse(
            {
              success: false,
              message: "Invalid admin permissions.",
            },
            400
          );
        }

        if (!isTargetAdmin && data.role !== "admin") {
          return jsonResponse(
            {
              success: false,
              message:
                "Admin permissions can only be assigned to admin accounts.",
            },
            400
          );
        }
      }

      // Promote a normal user/salesman to Admin.
      if (data.role === "admin" && !isTargetAdmin) {
        if (
          !hasSystemPermission(admin, "admin.accounts.create")
        ) {
          return forbidden("You cannot create admin accounts.");
        }

        if (
          !hasSystemPermission(
            admin,
            "admin.accounts.permissions.manage"
          )
        ) {
          return forbidden("You cannot assign admin permissions.");
        }

        if (!isValidAdminPermissions(data.adminPermissions)) {
          return jsonResponse(
            {
              success: false,
              message:
                "Valid adminPermissions must be provided when promoting to admin.",
            },
            400
          );
        }
      }

      const updates: {
        name?: string;
        email?: string;
        role?: UserRole;
        adminType?: "NORMAL";
        adminPermissions?: string[];
      } = {};

      if (data.name !== undefined) {
        if (typeof data.name !== "string") {
          return jsonResponse(
            { success: false, message: "Invalid name." },
            400
          );
        }

        const name = data.name.trim();

        if (name.length < 2 || name.length > 100) {
          return jsonResponse(
            {
              success: false,
              message: "Name must be between 2 and 100 characters.",
            },
            400
          );
        }

        updates.name = name;
      }

      if (data.email !== undefined) {
        if (typeof data.email !== "string") {
          return jsonResponse(
            { success: false, message: "Invalid email." },
            400
          );
        }

        const email = data.email.trim().toLowerCase();

        if (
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

        updates.email = email;
      }

      if (data.role !== undefined) {
        if (!isValidRole(data.role)) {
          return jsonResponse(
            { success: false, message: "Invalid user role." },
            400
          );
        }

        // Prevent an admin from changing their own role.
        if (
          targetUser._id.toString() ===
            admin.account._id.toString() &&
          data.role !== "admin"
        ) {
          return jsonResponse(
            {
              success: false,
              message: "You cannot change your own admin role.",
            },
            400
          );
        }

        // Protect the last active admin.
        if (
          targetUser.role === "admin" &&
          data.role !== "admin" &&
          targetUser.isActive !== false
        ) {
          const activeAdminCount = await User.countDocuments({
            role: "admin",
            isActive: { $ne: false },
          });

          if (activeAdminCount <= 1) {
            return jsonResponse(
              {
                success: false,
                message: "At least one active admin must remain.",
              },
              400
            );
          }
        }

        updates.role = data.role;
      }

      if (data.role === "admin" && !isTargetAdmin) {
        updates.adminType = "NORMAL";
        updates.adminPermissions = normalizeAdminPermissions(
          data.adminPermissions as string[]
        );
      }

      if (data.adminPermissions !== undefined && isTargetAdmin) {
        updates.adminPermissions = normalizeAdminPermissions(
          data.adminPermissions
        );
      }

      if (Object.keys(updates).length === 0) {
        return jsonResponse(
          {
            success: false,
            message: "No valid fields provided for update.",
          },
          400
        );
      }

      Object.assign(targetUser, updates);

      // Remove old admin-specific data after demotion.
      if (
        updates.role !== undefined &&
        updates.role !== "admin"
      ) {
        targetUser.adminType = undefined;
        targetUser.adminPermissions = [];
      }

      await targetUser.save();

      return jsonResponse({
        success: true,
        message: "User updated successfully.",
        user: serializeUser(targetUser),
      });
    }

    // ----------------------------------------
    // ACTIVATE / DEACTIVATE USER
    // ----------------------------------------

    if (data.action === "status") {
      if (typeof data.isActive !== "boolean") {
        return jsonResponse(
          {
            success: false,
            message: "isActive must be true or false.",
          },
          400
        );
      }

      if (
        isTargetAdmin &&
        !hasSystemPermission(
          admin,
          "admin.accounts.status.manage"
        )
      ) {
        return forbidden("You cannot change admin account status.");
      }

      if (isPrimaryTarget && data.isActive === false) {
        return forbidden("Primary Admin cannot be deactivated.");
      }

      // Prevent an admin from deactivating themselves.
      if (
        targetUser._id.toString() ===
          admin.account._id.toString() &&
        data.isActive === false
      ) {
        return jsonResponse(
          {
            success: false,
            message: "You cannot deactivate your own account.",
          },
          400
        );
      }

      // Protect the last active admin.
      if (
        targetUser.role === "admin" &&
        targetUser.isActive !== false &&
        data.isActive === false
      ) {
        const activeAdminCount = await User.countDocuments({
          role: "admin",
          isActive: { $ne: false },
        });

        if (activeAdminCount <= 1) {
          return jsonResponse(
            {
              success: false,
              message: "At least one active admin must remain.",
            },
            400
          );
        }
      }

      targetUser.isActive = data.isActive;

      await targetUser.save();

      return jsonResponse({
        success: true,
        message: data.isActive
          ? "User activated successfully."
          : "User deactivated successfully.",
        user: serializeUser(targetUser),
      });
    }

    return jsonResponse(
      {
        success: false,
        message: 'Invalid action. Use "update" or "status".',
      },
      400
    );
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      return jsonResponse(
        {
          success: false,
          message: "This email is already registered.",
        },
        409
      );
    }

    console.error(
      "ADMIN USERS PATCH ERROR:",
      error instanceof Error ? error.message : "Unknown error"
    );

    return jsonResponse(
      {
        success: false,
        message: "Unable to update user.",
      },
      500
    );
  }
}
