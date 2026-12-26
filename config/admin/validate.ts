
/**
 * KhiraMart Admin Configuration Validator
 *
 * Validates consistency between:
 * - Module Registry
 * - Navigation Configuration
 * - Permission Configuration
 * - Admin Route Namespaces
 */

import { ADMIN_MODULES } from "./modules";
import {
  ADMIN_DASHBOARD_LINK,
  ADMIN_NAVIGATION,
} from "./navigation";
import { ADMIN_MODULE_PERMISSION } from "./permissions";

// ============================================================
// MODULE ROUTE ROOTS
// ============================================================

const MODULE_ROOTS = {
  ecommerce: "/admin/ecommerce",
  distributor: "/admin/distributor",
  gst: "/admin/gst",
} as const;

// ============================================================
// ROUTE VALIDATION HELPERS
// ============================================================

function isValidAdminPath(path: string): boolean {
  return (
    path.startsWith("/admin/") &&
    !path.includes("//") &&
    !path.includes("\\") &&
    !path.includes("?") &&
    !path.includes("#") &&
    !path.endsWith("/")
  );
}

function isWithinNamespace(
  path: string,
  namespace: string
): boolean {
  return (
    path === namespace ||
    path.startsWith(`${namespace}/`)
  );
}

// ============================================================
// MAIN CONFIGURATION VALIDATOR
// ============================================================

export function validateAdminConfiguration(): string[] {
  const errors: string[] = [];

  const moduleIds = new Set<string>();

  // Multiple navigation sections can belong to one module.
  const navigationModuleIds = new Set<string>();

  // Every navigation section must have a unique ID.
  const navigationSectionIds = new Set<string>();

  const navigationHrefs = new Map<string, string>();

  // ============================================================
  // 1. VALIDATE MODULE REGISTRY
  // ============================================================

  for (const module of ADMIN_MODULES) {
    if (moduleIds.has(module.id)) {
      errors.push(`Duplicate module ID: ${module.id}`);
    }

    moduleIds.add(module.id);

    if (!module.name.trim()) {
      errors.push(`Module name is missing: ${module.id}`);
    }

    if (!isValidAdminPath(module.href)) {
      errors.push(`Invalid module URL: ${module.id}`);
    }

    const expectedRoot = MODULE_ROOTS[module.id];

    if (module.href !== expectedRoot) {
      errors.push(
        `Module route mismatch: ${module.id}. Expected ${expectedRoot}`
      );
    }

    if (
      ADMIN_MODULE_PERMISSION[module.id] !==
      module.permissionKey
    ) {
      errors.push(
        `Permission mapping mismatch: ${module.id}`
      );
    }
  }

  // ============================================================
  // 2. VALIDATE ADMIN DASHBOARD LINK
  // ============================================================

  if (ADMIN_DASHBOARD_LINK.href !== "/admin") {
    errors.push(
      "Invalid Admin dashboard URL: expected /admin"
    );
  }

  if (!ADMIN_DASHBOARD_LINK.label.trim()) {
    errors.push("Admin dashboard label is missing");
  }

  // ============================================================
  // 3. VALIDATE NAVIGATION SECTIONS AND ITEMS
  // ============================================================

  for (const section of ADMIN_NAVIGATION) {
    // ----------------------------------------------------------
    // 3.1 Unique section ID validation
    // ----------------------------------------------------------

    if (!section.id.trim()) {
      errors.push(
        `Navigation section ID is missing: ${section.label}`
      );
    } else if (navigationSectionIds.has(section.id)) {
      errors.push(
        `Duplicate navigation section ID: ${section.id}`
      );
    }

    navigationSectionIds.add(section.id);

    // ----------------------------------------------------------
    // 3.2 Module mapping validation
    // ----------------------------------------------------------

    navigationModuleIds.add(section.moduleId);

    if (!moduleIds.has(section.moduleId)) {
      errors.push(
        `Navigation references unknown module: ${section.moduleId}`
      );
      continue;
    }

    if (
      ADMIN_MODULE_PERMISSION[section.moduleId] === undefined
    ) {
      errors.push(
        `Missing module permission mapping: ${section.moduleId}`
      );
    }

    // ----------------------------------------------------------
    // 3.3 Section metadata validation
    // ----------------------------------------------------------

    if (!section.label.trim()) {
      errors.push(
        `Navigation section label is missing: ${section.id}`
      );
    }

    if (!section.description.trim()) {
      errors.push(
        `Navigation section description is missing: ${section.id}`
      );
    }

    // ----------------------------------------------------------
    // 3.4 Navigation item validation
    // ----------------------------------------------------------

    const itemIds = new Set<string>();

    for (const item of section.items) {
      if (itemIds.has(item.id)) {
        errors.push(
          `Duplicate navigation item ID "${item.id}" in ${section.id}`
        );
      }

      itemIds.add(item.id);

      if (!item.label.trim()) {
        errors.push(
          `Navigation label is missing: ${section.id}/${item.id}`
        );
      }

      if (!isValidAdminPath(item.href)) {
        errors.push(
          `Invalid navigation URL: ${section.id}/${item.id}`
        );
        continue;
      }

      // --------------------------------------------------------
      // Duplicate navigation URL validation
      // --------------------------------------------------------

      const existingItem = navigationHrefs.get(item.href);

      if (existingItem) {
        errors.push(
          `Duplicate navigation URL "${item.href}" used by ${existingItem} and ${section.id}/${item.id}`
        );
      } else {
        navigationHrefs.set(
          item.href,
          `${section.id}/${item.id}`
        );
      }

      // --------------------------------------------------------
      // Distributor namespace validation
      // Includes Distributor Management and Salesman Management.
      // --------------------------------------------------------

      if (
        section.moduleId === "distributor" &&
        !isWithinNamespace(
          item.href,
          MODULE_ROOTS.distributor
        )
      ) {
        errors.push(
          `Distributor route outside namespace: ${section.id}/${item.id}`
        );
      }

      // --------------------------------------------------------
      // GST namespace validation
      // --------------------------------------------------------

      if (
        section.moduleId === "gst" &&
        !isWithinNamespace(
          item.href,
          MODULE_ROOTS.gst
        )
      ) {
        errors.push(
          `GST route outside namespace: ${section.id}/${item.id}`
        );
      }

      // --------------------------------------------------------
      // E-Commerce namespace validation
      // --------------------------------------------------------

      if (
        section.moduleId === "ecommerce" &&
        (
          isWithinNamespace(
            item.href,
            MODULE_ROOTS.distributor
          ) ||
          isWithinNamespace(
            item.href,
            MODULE_ROOTS.gst
          )
        )
      ) {
        errors.push(
          `E-Commerce route uses another module namespace: ${section.id}/${item.id}`
        );
      }
    }
  }

  // ============================================================
  // 4. ENSURE EVERY MODULE HAS NAVIGATION
  // ============================================================

  for (const module of ADMIN_MODULES) {
    if (!navigationModuleIds.has(module.id)) {
      errors.push(
        `Missing navigation section: ${module.id}`
      );
    }
  }

  // ============================================================
  // 5. RETURN VALIDATION ERRORS
  // ============================================================

  return errors;
}
