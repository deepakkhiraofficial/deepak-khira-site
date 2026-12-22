
/**
 * KhiraMart Admin Navigation Configuration
 *
 * Single source of truth for Admin Sidebar navigation.
 * Every module menu is mapped to its required permission.
 * Admin Hub is available to every authenticated Admin.
 * Backend API routes remain unchanged.
 */

import type { AdminModuleId } from "./modules";
import type { AdminPermission } from "./permissions";

export type AdminNavigationItem = {
  id: string;
  label: string;
  description?: string;
  href: string;
  icon: string;
  permission?: AdminPermission;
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
  // ============================================================
  // E-COMMERCE
  // ============================================================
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
        permission: "admin.ecommerce.customers.view",
      },
      {
        id: "products",
        label: "Products",
        description: "Online product catalogue",
        href: "/admin/products",
        icon: "package",
        permission: "admin.ecommerce.products.view",
      },
      {
        id: "orders",
        label: "Orders",
        description: "Customer orders",
        href: "/admin/orders",
        icon: "shopping-bag",
        permission: "admin.ecommerce.orders.view",
      },
      {
        id: "settings",
        label: "Store Settings",
        href: "/admin/settings",
        icon: "settings",
        permission: "admin.ecommerce.settings.manage",
      },
    ],
  },

  // ============================================================
  // DISTRIBUTOR
  // ============================================================
  {
    moduleId: "distributor",
    label: "Distributor Management",
    description: "Wholesale and distribution",
    icon: "truck",
    items: [
      {
        id: "dashboard",
        label: "Distributor Dashboard",
        description: "Wholesale business overview",
        href: "/admin/distributor",
        icon: "layout-dashboard",
        permission: "admin.distributor.access",
      },
      {
        id: "salesmen",
        label: "Salesmen",
        href: "/admin/distributor/salesmen",
        icon: "user-cog",
        permission: "admin.distributor.salesmen.view",
      },
      {
        id: "customers",
        label: "Customers / Retailers",
        description: "Distributor customer management",
        href: "/admin/distributor/customers",
        icon: "users",
        permission: "admin.distributor.customers.view",
      },
      {
        id: "billing-customers",
        label: "Billing Customers",
        description: "Billing customer records",
        href: "/admin/distributor/billing-customers",
        icon: "contact",
        permission: "admin.distributor.billing-customers.view",
      },
      {
        id: "suppliers",
        label: "Suppliers",
        href: "/admin/distributor/suppliers",
        icon: "truck",
        permission: "admin.distributor.suppliers.view",
      },
      {
        id: "products",
        label: "Products & Stock",
        href: "/admin/distributor/products",
        icon: "package",
        permission: "admin.distributor.products.view",
      },
      {
        id: "purchases",
        label: "Purchase Management",
        href: "/admin/distributor/purchases",
        icon: "clipboard-list",
        permission: "admin.distributor.purchases.view",
      },
      {
        id: "sales",
        label: "Sales Orders",
        href: "/admin/distributor/sales",
        icon: "shopping-bag",
        permission: "admin.distributor.sales.view",
      },
      {
        id: "invoices",
        label: "Sales Invoices",
        href: "/admin/distributor/invoices",
        icon: "receipt",
        permission: "admin.distributor.invoices.view",
      },
      {
        id: "sales-returns",
        label: "Sales Returns",
        href: "/admin/distributor/sales-returns",
        icon: "rotate-ccw",
        permission: "admin.distributor.sales-returns.view",
      },
      {
        id: "debit-notes",
        label: "Debit Notes",
        description: "Debit note management",
        href: "/admin/distributor/debit-notes",
        icon: "file-text",
        permission: "admin.distributor.debit-notes.view",
      },
      {
        id: "purchase-returns",
        label: "Purchase Returns",
        href: "/admin/distributor/purchase-returns",
        icon: "package-minus",
        permission: "admin.distributor.purchase-returns.view",
      },
      {
        id: "stock-ledger",
        label: "Stock Ledger",
        href: "/admin/distributor/stock-ledger",
        icon: "boxes",
        permission: "admin.distributor.stock-ledger.view",
      },
      {
        id: "invoice-payments",
        label: "Invoice Payments",
        description: "Invoice payment allocation",
        href: "/admin/distributor/invoice-payments",
        icon: "wallet",
        permission: "admin.distributor.invoice-payments.view",
      },
      {
        id: "customer-payments",
        label: "Customer Payments",
        description: "Distributor customer collections",
        href: "/admin/distributor/customer-payments",
        icon: "hand-coins",
        permission: "admin.distributor.customer-payments.view",
      },
    ],
  },

  // ============================================================
  // GST
  // ============================================================
  {
    moduleId: "gst",
    label: "GST & Tax Management",
    description: "Tax reports, returns and compliance",
    icon: "receipt",
    items: [
      {
        id: "business-profiles",
        label: "Business Profiles",
        description: "Manage business registrations",
        href: "/admin/gst/business-profiles",
        icon: "building-2",
        permission: "admin.gst.business-profiles.view",
      },
      {
        id: "gst-reports",
        label: "GST Reports",
        href: "/admin/gst/reports",
        icon: "chart-bar",
        permission: "admin.gst.reports.view",
      },
      {
        id: "gstr-1",
        label: "GSTR-1",
        href: "/admin/gst/gstr-1",
        icon: "file-text",
        permission: "admin.gst.gstr-1.view",
      },
      {
        id: "gstr-3b",
        label: "GSTR-3B",
        href: "/admin/gst/gstr-3b",
        icon: "file-text",
        permission: "admin.gst.gstr-3b.view",
      },
    ],
  },
] as const;
