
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

const MODULE_ROOTS = {
  ecommerce: "/admin/ecommerce",
  distributor: "/admin/distributor",
  gst: "/admin/gst",
} as const;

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

export function validateAdminConfiguration(): string[] {
  const errors: string[] = [];

  const moduleIds = new Set<string>();
  const navigationModuleIds = new Set<string>();
  const navigationHrefs = new Map<string, string>();

  // 1. Validate module registry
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

  // 2. Validate Admin dashboard link
  if (ADMIN_DASHBOARD_LINK.href !== "/admin") {
    errors.push(
      "Invalid Admin dashboard URL: expected /admin"
    );
  }

  if (!ADMIN_DASHBOARD_LINK.label.trim()) {
    errors.push("Admin dashboard label is missing");
  }

  // 3. Validate navigation sections and items
  for (const section of ADMIN_NAVIGATION) {
    if (navigationModuleIds.has(section.moduleId)) {
      errors.push(
        `Duplicate navigation section: ${section.moduleId}`
      );
    }

    navigationModuleIds.add(section.moduleId);

    if (!moduleIds.has(section.moduleId)) {
      errors.push(
        `Navigation references unknown module: ${section.moduleId}`
      );
      continue;
    }

    const itemIds = new Set<string>();

    for (const item of section.items) {
      if (itemIds.has(item.id)) {
        errors.push(
          `Duplicate navigation item ID "${item.id}" in ${section.moduleId}`
        );
      }

      itemIds.add(item.id);

      if (!item.label.trim()) {
        errors.push(
          `Navigation label is missing: ${section.moduleId}/${item.id}`
        );
      }

      if (!isValidAdminPath(item.href)) {
        errors.push(
          `Invalid navigation URL: ${section.moduleId}/${item.id}`
        );
        continue;
      }

      // Detect duplicate navigation URLs across all modules.
      const existingItem = navigationHrefs.get(item.href);

      if (existingItem) {
        errors.push(
          `Duplicate navigation URL "${item.href}" used by ${existingItem} and ${section.moduleId}/${item.id}`
        );
      } else {
        navigationHrefs.set(
          item.href,
          `${section.moduleId}/${item.id}`
        );
      }

      // Distributor and GST must stay inside their own namespaces.
      if (
        section.moduleId === "distributor" &&
        !isWithinNamespace(
          item.href,
          MODULE_ROOTS.distributor
        )
      ) {
        errors.push(
          `Distributor route outside namespace: ${section.moduleId}/${item.id}`
        );
      }

      if (
        section.moduleId === "gst" &&
        !isWithinNamespace(
          item.href,
          MODULE_ROOTS.gst
        )
      ) {
        errors.push(
          `GST route outside namespace: ${section.moduleId}/${item.id}`
        );
      }

      // E-Commerce must not use Distributor or GST routes.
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
          `E-Commerce route uses another module namespace: ${section.moduleId}/${item.id}`
        );
      }
    }
  }

  // 4. Ensure every module has a navigation section.
  for (const module of ADMIN_MODULES) {
    if (!navigationModuleIds.has(module.id)) {
      errors.push(
        `Missing navigation section: ${module.id}`
      );
    }
  }

  return errors;
}
