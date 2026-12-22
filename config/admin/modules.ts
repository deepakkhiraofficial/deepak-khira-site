
/**
 * KhiraMart Admin Module Registry
 *
 * Central source of truth for Admin modules.
 * Add future modules here without redesigning the Admin Hub.
 */

export type AdminModuleId =
  | "ecommerce"
  | "distributor"
  | "gst";

export type AdminModuleStatus =
  | "active"
  | "coming-soon"
  | "disabled";

export type AdminModule = {
  id: AdminModuleId;
  name: string;
  description: string;
  shortDescription: string;
  href: string;
  icon: string;
  status: AdminModuleStatus;
  sortOrder: number;
  permissionKey: string;
};

export const ADMIN_MODULES: readonly AdminModule[] = [
  {
    id: "ecommerce",
    name: "E-Commerce",
    description:
      "Manage your online store, products, customers and orders.",
    shortDescription: "Online Store Management",
    href: "/admin/ecommerce",
    icon: "shopping-bag",
    status: "active",
    sortOrder: 1,
    permissionKey: "admin.ecommerce.access",
  },
  {
    id: "distributor",
    name: "Distributor",
    description:
      "Manage wholesale operations, purchases, sales and inventory.",
    shortDescription: "Wholesale & Distribution",
    href: "/admin/distributor",
    icon: "truck",
    status: "active",
    sortOrder: 2,
    permissionKey: "admin.distributor.access",
  },
  {
    id: "gst",
    name: "GST Billing",
    description:
      "Manage business profiles, GST reports and tax compliance.",
    shortDescription: "GST & Tax Management",
    href: "/admin/gst",
    icon: "receipt",
    status: "active",
    sortOrder: 3,
    permissionKey: "admin.gst.access",
  },
] as const;

export const ACTIVE_ADMIN_MODULES =
  ADMIN_MODULES.filter(
    (module) => module.status === "active"
  );

export function getAdminModule(
  id: AdminModuleId
): AdminModule | undefined {
  return ADMIN_MODULES.find(
    (module) => module.id === id
  );
}
