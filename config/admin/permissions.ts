
/**
 * KhiraMart Admin Permissions
 *
 * Central permission registry for all Admin modules.
 *
 * IMPORTANT:
 * - This file defines permissions only.
 * - It does not automatically grant permissions.
 * - It does not replace server-side authorization.
 * - Primary Admin protection must be enforced server-side.
 */

import type { AdminModuleId } from "./modules";

// ============================================================
// ADMIN PERMISSION GROUPS
// ============================================================

export const ADMIN_PERMISSION_GROUPS = {
  // ==========================================================
  // E-COMMERCE
  // ==========================================================

  ecommerce: {
    moduleAccess: "admin.ecommerce.access",

    permissions: [
      "admin.ecommerce.customers.view",
      "admin.ecommerce.customers.manage",

      "admin.ecommerce.products.view",
      "admin.ecommerce.products.manage",

      "admin.ecommerce.orders.view",
      "admin.ecommerce.orders.manage",

      "admin.ecommerce.settings.manage",
    ],
  },

  // ==========================================================
  // DISTRIBUTOR
  // ==========================================================

  distributor: {
    moduleAccess: "admin.distributor.access",

    permissions: [
      // Salesmen
      "admin.distributor.salesmen.view",
      "admin.distributor.salesmen.manage",

      // Distributor Customers
      "admin.distributor.customers.view",
      "admin.distributor.customers.manage",

      // Billing Customers
      "admin.distributor.billing-customers.view",
      "admin.distributor.billing-customers.manage",

      // Suppliers
      "admin.distributor.suppliers.view",
      "admin.distributor.suppliers.manage",

      // Products
      "admin.distributor.products.view",
      "admin.distributor.products.manage",

      // Purchases
      "admin.distributor.purchases.view",
      "admin.distributor.purchases.manage",

      // Sales
      "admin.distributor.sales.view",
      "admin.distributor.sales.manage",

      // Sales Invoices
      "admin.distributor.invoices.view",
      "admin.distributor.invoices.manage",

      // Sales Returns
      "admin.distributor.sales-returns.view",
      "admin.distributor.sales-returns.manage",

      // Debit Notes
      "admin.distributor.debit-notes.view",
      "admin.distributor.debit-notes.manage",

      // Purchase Returns
      "admin.distributor.purchase-returns.view",
      "admin.distributor.purchase-returns.manage",

      // Inventory
      "admin.distributor.inventory.view",
      "admin.distributor.inventory.manage",

      // Stock Ledger
      "admin.distributor.stock-ledger.view",

      // Invoice Payments
      "admin.distributor.invoice-payments.view",
      "admin.distributor.invoice-payments.manage",

      // Customer Payments
      "admin.distributor.customer-payments.view",
      "admin.distributor.customer-payments.manage",

      // Reports
      "admin.distributor.reports.view",
    ],
  },

  // ==========================================================
  // GST & TAX MANAGEMENT
  // ==========================================================

  gst: {
    moduleAccess: "admin.gst.access",

    permissions: [
      // Business Profiles
      "admin.gst.business-profiles.view",
      "admin.gst.business-profiles.manage",

      // Credit Notes
    "admin.gst.credit-notes.view",
    "admin.gst.credit-notes.manage",

      // GST Reports
      "admin.gst.reports.view",

      // GSTR-1
      "admin.gst.gstr-1.view",
      "admin.gst.gstr-1.manage",

      // GSTR-3B
      "admin.gst.gstr-3b.view",
      "admin.gst.gstr-3b.manage",

      // GST Settings
      "admin.gst.settings.manage",
    ],
  },
} as const;

// ============================================================
// PRIMARY ADMIN PERMISSIONS
// ============================================================

export const ADMIN_SYSTEM_PERMISSIONS = [
  "admin.accounts.view",
  "admin.accounts.create",
  "admin.accounts.update",
  "admin.accounts.permissions.manage",
  "admin.accounts.status.manage",
] as const;

// ============================================================
// PERMISSION TYPES
// ============================================================

type PermissionGroup = typeof ADMIN_PERMISSION_GROUPS;

export type AdminPermission =
  | PermissionGroup["ecommerce"]["moduleAccess"]
  | PermissionGroup["ecommerce"]["permissions"][number]
  | PermissionGroup["distributor"]["moduleAccess"]
  | PermissionGroup["distributor"]["permissions"][number]
  | PermissionGroup["gst"]["moduleAccess"]
  | PermissionGroup["gst"]["permissions"][number];

export type AdminSystemPermission =
  (typeof ADMIN_SYSTEM_PERMISSIONS)[number];

export type AdminPermissionSet =
  readonly AdminPermission[];

export type AdminFullPermissionSet =
  readonly AdminPermission[];

// ============================================================
// MODULE ACCESS PERMISSIONS
// ============================================================

export const ADMIN_MODULE_PERMISSION: Record<
  AdminModuleId,
  AdminPermission
> = {
  ecommerce: "admin.ecommerce.access",
  distributor: "admin.distributor.access",
  gst: "admin.gst.access",
};

// ============================================================
// ALL MODULE PERMISSIONS
// ============================================================

export const ALL_ADMIN_PERMISSIONS = [
  ADMIN_PERMISSION_GROUPS.ecommerce.moduleAccess,
  ...ADMIN_PERMISSION_GROUPS.ecommerce.permissions,

  ADMIN_PERMISSION_GROUPS.distributor.moduleAccess,
  ...ADMIN_PERMISSION_GROUPS.distributor.permissions,

  ADMIN_PERMISSION_GROUPS.gst.moduleAccess,
  ...ADMIN_PERMISSION_GROUPS.gst.permissions,
] as const satisfies readonly AdminPermission[];

// ============================================================
// FULL ACCESS PERMISSION SET
// ============================================================

export const ADMIN_FULL_ACCESS_PERMISSIONS: AdminPermission[] = [
  ...new Set<AdminPermission>(ALL_ADMIN_PERMISSIONS),
];

// ============================================================
// PERMISSION VALIDATION
// ============================================================

const ADMIN_PERMISSION_LOOKUP = new Set<string>(
  ALL_ADMIN_PERMISSIONS
);

export function isValidAdminPermission(
  permission: unknown
): permission is AdminPermission {
  return (
    typeof permission === "string" &&
    ADMIN_PERMISSION_LOOKUP.has(permission)
  );
}

// ============================================================
// NORMALIZE PERMISSIONS
// ============================================================

export function normalizeAdminPermissions(
  permissions: unknown
): AdminPermission[] {
  if (!Array.isArray(permissions)) {
    return [];
  }

  return [
    ...new Set(
      permissions.filter(isValidAdminPermission)
    ),
  ];
}

// ============================================================
// CHECK PERMISSION
// ============================================================

export function hasAdminPermission(
  grantedPermissions: readonly string[],
  requiredPermission: AdminPermission
): boolean {
  return grantedPermissions.includes(requiredPermission);
}

// ============================================================
// CHECK MULTIPLE PERMISSIONS
// ============================================================

export function hasAllAdminPermissions(
  grantedPermissions: readonly string[],
  requiredPermissions: readonly AdminPermission[]
): boolean {
  return requiredPermissions.every((permission) =>
    grantedPermissions.includes(permission)
  );
}

export function hasAnyAdminPermission(
  grantedPermissions: readonly string[],
  requiredPermissions: readonly AdminPermission[]
): boolean {
  return requiredPermissions.some((permission) =>
    grantedPermissions.includes(permission)
  );
}

// ============================================================
// MODULE ACCESS CHECK
// ============================================================

export function canAccessAdminModule(
  grantedPermissions: readonly string[],
  moduleId: AdminModuleId
): boolean {
  const requiredPermission =
    ADMIN_MODULE_PERMISSION[moduleId];

  return hasAdminPermission(
    grantedPermissions,
    requiredPermission
  );
}
