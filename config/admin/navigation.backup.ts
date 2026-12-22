
/**
 * KhiraMart Admin Navigation Configuration
 *
 * Central navigation source for all Admin modules.
 * Sidebar and Admin Hub will consume this configuration.
 *
 * Keep existing working URLs until route migration is completed.
 */

import type { AdminModuleId } from "./modules";

export type AdminNavigationItem = {
  id: string;
  label: string;
  description?: string;
  href: string;
  icon: string;
};

export type AdminNavigationSection = {
  moduleId: AdminModuleId;
  label: string;
  description: string;
  icon: string;
  items: AdminNavigationItem[];
};

export const ADMIN_DASHBOARD_LINK: AdminNavigationItem = {
  id: "dashboard",
  label: "Admin Hub",
  description: "Overall business overview",
  href: "/admin",
  icon: "layout-dashboard",
};

export const ADMIN_NAVIGATION: readonly AdminNavigationSection[] = [
  {
    moduleId: "ecommerce",
    label: "E-Commerce Management",
    description: "Online store operations",
    icon: "shopping-bag",
    items: [
      {
        id: "customers",
        label: "Customers / Users",
        description: "Online store customers",
        href: "/admin/users",
        icon: "users",
      },
      {
        id: "products",
        label: "Products",
        description: "Online product catalogue",
        href: "/admin/products",
        icon: "package",
      },
      {
        id: "orders",
        label: "Orders",
        description: "Customer orders",
        href: "/admin/orders",
        icon: "shopping-bag",
      },
      {
        id: "settings",
        label: "Store Settings",
        href: "/admin/settings",
        icon: "settings",
      },
    ],
  },
  {
    moduleId: "distributor",
    label: "Distributor Management",
    description: "Wholesale and distribution",
    icon: "truck",
    items: [
      {
        id: "dashboard",
        label: "Distributor Dashboard",
        href: "/admin/distributor",
        icon: "layout-dashboard",
      },
      {
        id: "salesmen",
        label: "Salesmen",
        href: "/admin/salesmen",
        icon: "user-cog",
      },
      {
        id: "customers",
        label: "Customers / Retailers",
        href: "/admin/billing/customers",
        icon: "users",
      },
      {
        id: "suppliers",
        label: "Suppliers",
        href: "/admin/billing/suppliers",
        icon: "truck",
      },
      {
        id: "products",
        label: "Products & Stock",
        href: "/admin/billing/products",
        icon: "package",
      },
      {
        id: "purchases",
        label: "Purchase Management",
        href: "/admin/billing/purchases",
        icon: "clipboard-list",
      },
      {
        id: "sales",
        label: "Sales Orders",
        href: "/admin/distributor/sales",
        icon: "shopping-bag",
      },
      {
        id: "invoices",
        label: "Sales Invoices",
        href: "/admin/billing/invoices",
        icon: "receipt",
      },
      {
        id: "credit-notes",
        label: "Sales Returns",
        href: "/admin/billing/credit-notes",
        icon: "rotate-ccw",
      },
      {
        id: "debit-notes",
        label: "Purchase Returns",
        href: "/admin/billing/debit-notes",
        icon: "file-text",
      },
      {
        id: "stock-ledger",
        label: "Stock Ledger",
        href: "/admin/distributor/stock-ledger",
        icon: "boxes",
      },
      {
        id: "customer-payments",
        label: "Customer Payments",
        href: "/admin/distributor/customer-payments",
        icon: "credit-card",
      },
      {
        id: "supplier-payments",
        label: "Payment Management",
        href: "/admin/billing/payments",
        icon: "wallet",
      },
    ],
  },
  {
    moduleId: "gst",
    label: "GST Billing",
    description: "Tax, returns and compliance",
    icon: "receipt",
    items: [
      {
        id: "overview",
        label: "GST Overview",
        href: "/admin/billing",
        icon: "layout-dashboard",
      },
      {
        id: "business-profiles",
        label: "Business Profiles",
        description: "Manage business registrations",
        href: "/admin/billing/settings",
        icon: "building-2",
      },
      {
        id: "gst-reports",
        label: "GST Reports",
        href: "/admin/billing/gst-reports",
        icon: "chart-bar",
      },
      {
        id: "gstr-1",
        label: "GSTR-1",
        href: "/admin/billing/gstr-1",
        icon: "file-text",
      },
      {
        id: "gstr-3b",
        label: "GSTR-3B",
        href: "/admin/billing/gstr-3b",
        icon: "file-text",
      },
    ],
  },
] as const;
