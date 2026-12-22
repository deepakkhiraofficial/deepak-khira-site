"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Users,
  Phone,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Building2,
  AlertCircle,
  Plus,
  Eye,
  Pencil,
  Trash2,
  X,
  Save,
} from "lucide-react";

interface Supplier {
  _id: string;
  businessProfileId: string;
  supplierName: string;
  companyName?: string;
  supplierType: "REGISTERED" | "UNREGISTERED";
  gstin?: string;
  phone?: string;
  email?: string;
  billingAddress?: string;
  shippingAddress?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  openingBalance: number;
  balanceType: "PAYABLE" | "ADVANCE";
  notes?: string;
  isActive: boolean;
  createdAt: string;
}

interface SupplierResponse {
  success: boolean;
  message?: string;
  data: {
    suppliers: Supplier[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

type EditForm = {
  supplierName: string;
  companyName: string;
  supplierType: "REGISTERED" | "UNREGISTERED";
  gstin: string;
  phone: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  openingBalance: string;
  balanceType: "PAYABLE" | "ADVANCE";
  notes: string;
};

const initialForm: EditForm = {
  supplierName: "",
  companyName: "",
  supplierType: "REGISTERED",
  gstin: "",
  phone: "",
  email: "",
  billingAddress: "",
  shippingAddress: "",
  city: "",
  state: "",
  stateCode: "",
  pincode: "",
  openingBalance: "0",
  balanceType: "PAYABLE",
  notes: "",
};

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(
    null
  );

  const [modalType, setModalType] = useState<"view" | "edit" | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [editForm, setEditForm] = useState<EditForm>(initialForm);

  const limit = 10;

  // Currency format
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount || 0);
  };

  // Fetch suppliers
  const fetchSuppliers = useCallback(
    async (searchText: string, pageNumber: number) => {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams({
          page: String(pageNumber),
          limit: String(limit),
        });

        if (searchText.trim()) {
          params.set("search", searchText.trim());
        }

        const response = await fetch(
          `/api/admin/billing/suppliers?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
          }
        );

        const result: SupplierResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Failed to fetch suppliers");
        }

        setSuppliers(result.data.suppliers || []);
        setTotal(result.data.total || 0);
        setTotalPages(result.data.totalPages || 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong");
        setSuppliers([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  // Search and pagination effect
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSuppliers(search, page);
    }, 400);

    return () => clearTimeout(timer);
  }, [search, page, fetchSuppliers]);

  // Refresh
  const handleRefresh = () => {
    setRefreshing(true);
    fetchSuppliers(search, page);
  };

  // Open View / Edit modal
  const openSupplierModal = async (
    supplier: Supplier,
    type: "view" | "edit"
  ) => {
    try {
      setModalLoading(true);
      setError("");

      const response = await fetch(
        `/api/admin/billing/suppliers/${supplier._id}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to fetch supplier");
      }

      const data: Supplier = result.data;

      setSelectedSupplier(data);

      setEditForm({
        supplierName: data.supplierName || "",
        companyName: data.companyName || "",
        supplierType: data.supplierType || "REGISTERED",
        gstin: data.gstin || "",
        phone: data.phone || "",
        email: data.email || "",
        billingAddress: data.billingAddress || "",
        shippingAddress: data.shippingAddress || "",
        city: data.city || "",
        state: data.state || "",
        stateCode: data.stateCode || "",
        pincode: data.pincode || "",
        openingBalance: String(data.openingBalance ?? 0),
        balanceType: data.balanceType || "PAYABLE",
        notes: data.notes || "",
      });

      setModalType(type);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setModalLoading(false);
    }
  };

  // Close modal
  const closeModal = () => {
    setModalType(null);
    setSelectedSupplier(null);
    setEditForm(initialForm);
  };

  // Edit input handler
  const handleEditChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = e.target;

    setEditForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Update supplier
  const handleUpdateSupplier = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!selectedSupplier) return;

    if (!editForm.supplierName.trim()) {
      alert("Supplier name is required");
      return;
    }

    if (
      editForm.supplierType === "REGISTERED" &&
      !/^[0-9A-Z]{15}$/i.test(editForm.gstin.trim())
    ) {
      alert("Please enter a valid 15-character GSTIN");
      return;
    }

    if (editForm.phone.trim() && !/^[0-9]{10}$/.test(editForm.phone.trim())) {
      alert("Phone number must contain 10 digits");
      return;
    }

    if (
      editForm.pincode.trim() &&
      !/^[0-9]{6}$/.test(editForm.pincode.trim())
    ) {
      alert("Pincode must contain 6 digits");
      return;
    }

    const openingBalance = Number(editForm.openingBalance);

    if (!Number.isFinite(openingBalance) || openingBalance < 0) {
      alert("Please enter a valid opening balance");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        `/api/admin/billing/suppliers/${selectedSupplier._id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...editForm,
            supplierName: editForm.supplierName.trim(),
            companyName: editForm.companyName.trim(),
            gstin: editForm.gstin.trim().toUpperCase(),
            phone: editForm.phone.trim(),
            email: editForm.email.trim(),
            openingBalance,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Supplier update failed");
      }

      closeModal();
      await fetchSuppliers(search, page);

      alert("Supplier updated successfully");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  // Delete supplier - Soft Delete
  const handleDeleteSupplier = async (supplier: Supplier) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${supplier.supplierName}"?`
    );

    if (!confirmed) return;

    try {
      setDeletingId(supplier._id);

      const response = await fetch(
        `/api/admin/billing/suppliers/${supplier._id}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Supplier deletion failed");
      }

      await fetchSuppliers(search, page);

      alert("Supplier deleted successfully");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeletingId(null);
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  const labelClass = "text-sm font-medium text-gray-700";

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-gray-500">
            <Link href="/admin/distributor" className="hover:text-blue-600">
              Billing
            </Link>
            <span>/</span>
            <span>Suppliers</span>
          </div>

          <h1 className="text-2xl font-bold text-gray-900">Suppliers</h1>

          <p className="mt-1 text-sm text-gray-500">
            Manage your business suppliers and their details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/admin/distributor/suppliers/new"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus size={18} />
            Add Supplier
          </Link>

          <button
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Total Suppliers</p>
              <h2 className="mt-2 text-2xl font-bold text-gray-900">{total}</h2>
            </div>

            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <Users size={24} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Registered Suppliers</p>

              <h2 className="mt-2 text-2xl font-bold text-gray-900">
                {
                  suppliers.filter(
                    (supplier) => supplier.supplierType === "REGISTERED"
                  ).length
                }
              </h2>
            </div>

            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <Building2 size={24} />
            </div>
          </div>

          <p className="mt-2 text-xs text-gray-400">
            Registered suppliers on this page
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="relative max-w-lg">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search supplier name, GSTIN, phone..."
            className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {/* Supplier Table */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <h2 className="font-semibold text-gray-900">Supplier List</h2>

          <span className="text-sm text-gray-500">{total} suppliers</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4">Supplier</th>
                <th className="px-5 py-4">GST Details</th>
                <th className="px-5 py-4">Contact</th>
                <th className="px-5 py-4">Location</th>
                <th className="px-5 py-4">Opening Balance</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <RefreshCw
                      className="mx-auto animate-spin text-blue-600"
                      size={25}
                    />

                    <p className="mt-3 text-gray-500">Loading suppliers...</p>
                  </td>
                </tr>
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center">
                    <Users size={35} className="mx-auto text-gray-300" />

                    <p className="mt-3 font-medium text-gray-700">
                      No suppliers found
                    </p>

                    <p className="mt-1 text-gray-500">
                      {search
                        ? "Try another search term."
                        : "Add your first supplier to get started."}
                    </p>
                  </td>
                </tr>
              ) : (
                suppliers.map((supplier) => (
                  <tr
                    key={supplier._id}
                    className="transition hover:bg-gray-50"
                  >
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">
                        {supplier.supplierName}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {supplier.companyName || "Individual Supplier"}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          supplier.supplierType === "REGISTERED"
                            ? "bg-green-50 text-green-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {supplier.supplierType}
                      </span>

                      <p className="mt-2 text-xs text-gray-600">
                        {supplier.gstin || "No GSTIN"}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 text-gray-700">
                        <Phone size={14} className="text-gray-400" />
                        {supplier.phone || "-"}
                      </div>

                      {supplier.email && (
                        <p className="mt-1 text-xs text-gray-500">
                          {supplier.email}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 text-gray-700">
                        <MapPin size={14} className="text-gray-400" />
                        {supplier.city || "-"}
                      </div>

                      <p className="mt-1 text-xs text-gray-500">
                        {supplier.state || ""}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-800">
                        {formatCurrency(supplier.openingBalance)}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {supplier.balanceType}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          supplier.isActive
                            ? "bg-green-50 text-green-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {supplier.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          title="View Supplier"
                          onClick={() => openSupplierModal(supplier, "view")}
                          className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-100"
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          type="button"
                          title="Edit Supplier"
                          onClick={() => openSupplierModal(supplier, "edit")}
                          className="rounded-lg border border-blue-200 p-2 text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          type="button"
                          title="Delete Supplier"
                          onClick={() => handleDeleteSupplier(supplier)}
                          disabled={deletingId === supplier._id}
                          className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {deletingId === supplier._id ? (
                            <RefreshCw size={16} className="animate-spin" />
                          ) : (
                            <Trash2 size={16} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-500">
            Page {page} of {totalPages} · {total} total suppliers
          </p>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              disabled={page <= 1 || loading}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Previous
            </button>

            <button
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={page >= totalPages || loading}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* View / Edit Modal */}
      {modalLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="rounded-xl bg-white p-6 text-center shadow-xl">
            <RefreshCw className="mx-auto animate-spin text-blue-600" />
            <p className="mt-3 text-sm text-gray-600">
              Loading supplier details...
            </p>
          </div>
        </div>
      )}

      {modalType && selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-auto w-full max-w-3xl rounded-xl bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {modalType === "edit" ? "Edit Supplier" : "Supplier Details"}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  {selectedSupplier.supplierName}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            {/* View Mode */}
            {modalType === "view" && (
              <div className="grid gap-5 p-6 sm:grid-cols-2">
                {[
                  ["Supplier Name", selectedSupplier.supplierName],
                  ["Company", selectedSupplier.companyName],
                  ["Supplier Type", selectedSupplier.supplierType],
                  ["GSTIN", selectedSupplier.gstin],
                  ["Phone", selectedSupplier.phone],
                  ["Email", selectedSupplier.email],
                  ["Billing Address", selectedSupplier.billingAddress],
                  ["Shipping Address", selectedSupplier.shippingAddress],
                  ["City", selectedSupplier.city],
                  ["State", selectedSupplier.state],
                  ["State Code", selectedSupplier.stateCode],
                  ["Pincode", selectedSupplier.pincode],
                  [
                    "Opening Balance",
                    formatCurrency(selectedSupplier.openingBalance),
                  ],
                  ["Balance Type", selectedSupplier.balanceType],
                  ["Status", selectedSupplier.isActive ? "Active" : "Inactive"],
                  ["Notes", selectedSupplier.notes],
                ].map(([label, value]) => (
                  <div key={label} className="border-b border-gray-100 pb-3">
                    <p className="text-xs font-medium uppercase text-gray-400">
                      {label}
                    </p>

                    <p className="mt-1 break-words text-sm font-medium text-gray-800">
                      {value || "-"}
                    </p>
                  </div>
                ))}

                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}

            {/* Edit Mode */}
            {modalType === "edit" && (
              <form onSubmit={handleUpdateSupplier} className="space-y-5 p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Supplier Name *</label>
                    <input
                      name="supplierName"
                      value={editForm.supplierName}
                      onChange={handleEditChange}
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Company Name</label>
                    <input
                      name="companyName"
                      value={editForm.companyName}
                      onChange={handleEditChange}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Supplier Type</label>
                    <select
                      name="supplierType"
                      value={editForm.supplierType}
                      onChange={handleEditChange}
                      className={inputClass}
                    >
                      <option value="REGISTERED">Registered</option>
                      <option value="UNREGISTERED">Unregistered</option>
                    </select>
                  </div>

                  {editForm.supplierType === "REGISTERED" && (
                    <div>
                      <label className={labelClass}>GSTIN *</label>
                      <input
                        name="gstin"
                        value={editForm.gstin}
                        onChange={handleEditChange}
                        maxLength={15}
                        required
                        className={inputClass}
                      />
                    </div>
                  )}

                  <div>
                    <label className={labelClass}>Phone</label>
                    <input
                      name="phone"
                      value={editForm.phone}
                      onChange={handleEditChange}
                      maxLength={10}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Email</label>
                    <input
                      type="email"
                      name="email"
                      value={editForm.email}
                      onChange={handleEditChange}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>City</label>
                    <input
                      name="city"
                      value={editForm.city}
                      onChange={handleEditChange}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>State</label>
                    <input
                      name="state"
                      value={editForm.state}
                      onChange={handleEditChange}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>State Code</label>
                    <input
                      name="stateCode"
                      value={editForm.stateCode}
                      onChange={handleEditChange}
                      maxLength={2}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Pincode</label>
                    <input
                      name="pincode"
                      value={editForm.pincode}
                      onChange={handleEditChange}
                      maxLength={6}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Opening Balance (₹)</label>
                    <input
                      type="number"
                      name="openingBalance"
                      value={editForm.openingBalance}
                      onChange={handleEditChange}
                      min="0"
                      step="0.01"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Balance Type</label>
                    <select
                      name="balanceType"
                      value={editForm.balanceType}
                      onChange={handleEditChange}
                      className={inputClass}
                    >
                      <option value="PAYABLE">Payable</option>
                      <option value="ADVANCE">Advance</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Billing Address</label>
                    <textarea
                      name="billingAddress"
                      value={editForm.billingAddress}
                      onChange={handleEditChange}
                      rows={2}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Shipping Address</label>
                    <textarea
                      name="shippingAddress"
                      value={editForm.shippingAddress}
                      onChange={handleEditChange}
                      rows={2}
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Notes</label>
                    <textarea
                      name="notes"
                      value={editForm.notes}
                      onChange={handleEditChange}
                      rows={3}
                      className={inputClass}
                    />
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <RefreshCw size={16} className="animate-spin" />
                        Updating...
                      </>
                    ) : (
                      <>
                        <Save size={16} />
                        Update Supplier
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
