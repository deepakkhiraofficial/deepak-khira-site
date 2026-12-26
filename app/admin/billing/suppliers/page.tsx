"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Save,
  Trash2,
  Users,
  X,
  Wallet,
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
  data?: {
    suppliers?: Supplier[];
    total?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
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

const PAGE_SIZE = 10;

const inputClass =
  "mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";

const labelClass = "text-sm font-semibold text-slate-700";

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(amount)) ? Number(amount) : 0);
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function toEditForm(supplier: Supplier): EditForm {
  return {
    supplierName: supplier.supplierName || "",
    companyName: supplier.companyName || "",
    supplierType: supplier.supplierType || "REGISTERED",
    gstin: supplier.gstin || "",
    phone: supplier.phone || "",
    email: supplier.email || "",
    billingAddress: supplier.billingAddress || "",
    shippingAddress: supplier.shippingAddress || "",
    city: supplier.city || "",
    state: supplier.state || "",
    stateCode: supplier.stateCode || "",
    pincode: supplier.pincode || "",
    openingBalance: String(supplier.openingBalance ?? 0),
    balanceType: supplier.balanceType || "PAYABLE",
    notes: supplier.notes || "",
  };
}

function validateEditForm(form: EditForm): string | null {
  if (!form.supplierName.trim()) return "Supplier name is required.";

  if (
    form.supplierType === "REGISTERED" &&
    !/^[0-9A-Z]{15}$/i.test(form.gstin.trim())
  ) {
    return "Enter a valid 15-character GSTIN for a registered supplier.";
  }

  if (form.gstin.trim() && !/^[0-9A-Z]{15}$/i.test(form.gstin.trim())) {
    return "GSTIN must contain exactly 15 letters/numbers.";
  }

  if (form.phone.trim() && !/^[0-9]{10}$/.test(form.phone.trim())) {
    return "Phone number must contain exactly 10 digits.";
  }

  if (form.pincode.trim() && !/^[0-9]{6}$/.test(form.pincode.trim())) {
    return "Pincode must contain exactly 6 digits.";
  }

  if (form.stateCode.trim() && !/^[0-9]{2}$/.test(form.stateCode.trim())) {
    return "State code must contain 2 digits.";
  }

  const openingBalance = Number(form.openingBalance);
  if (!Number.isFinite(openingBalance) || openingBalance < 0) {
    return "Opening balance must be a valid non-negative amount.";
  }

  return null;
}

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(
    null
  );
  const [modalType, setModalType] = useState<"view" | "edit" | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(initialForm);

  const requestSequenceRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const fetchSuppliers = useCallback(
    async (
      searchText: string,
      pageNumber: number,
      signal?: AbortSignal,
      isManualRefresh = false
    ) => {
      const requestId = ++requestSequenceRef.current;
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(pageNumber),
          limit: String(PAGE_SIZE),
        });
        const normalizedSearch = searchText.trim().replace(/\s+/g, " ");
        if (normalizedSearch) params.set("search", normalizedSearch);

        const response = await fetch(
          `/api/admin/billing/suppliers?${params.toString()}`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal,
          }
        );

        const result: SupplierResponse = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to load suppliers.");
        }

        if (signal?.aborted || requestId !== requestSequenceRef.current) return;

        const nextSuppliers = Array.isArray(result.data?.suppliers)
          ? result.data.suppliers
          : [];
        const nextTotal = Number(result.data?.total || 0);
        const nextTotalPages = Math.max(
          1,
          Number(result.data?.totalPages || 1)
        );

        setSuppliers(nextSuppliers);
        setTotal(nextTotal);
        setTotalPages(nextTotalPages);

        if (pageNumber > nextTotalPages) setPage(nextTotalPages);
      } catch (err) {
        if (signal?.aborted) return;
        if (requestId === requestSequenceRef.current) {
          setError(
            err instanceof Error ? err.message : "Something went wrong."
          );
          setSuppliers([]);
        }
      } finally {
        if (!signal?.aborted && requestId === requestSequenceRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        void fetchSuppliers(search, page, controller.signal);
      },
      search.trim() ? 350 : 0
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search, page, fetchSuppliers]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!modalType) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) closeModal();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
    // closeModal is intentionally stable in behavior and does not depend on state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalType, saving]);

  const pageStats = useMemo(() => {
    const registered = suppliers.filter(
      (supplier) => supplier.supplierType === "REGISTERED"
    ).length;
    const unregistered = suppliers.length - registered;
    const active = suppliers.filter((supplier) => supplier.isActive).length;
    return { registered, unregistered, active };
  }, [suppliers]);

  const handleRefresh = () => {
    void fetchSuppliers(search, page, undefined, true);
  };

  const openSupplierModal = async (
    supplier: Supplier,
    type: "view" | "edit"
  ) => {
    setModalType(type);
    setModalLoading(true);
    setModalError("");
    setSelectedSupplier(supplier);

    try {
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
        throw new Error(result.message || "Unable to load supplier details.");
      }

      const data: Supplier = result.data;
      setSelectedSupplier(data);
      const nextForm = toEditForm(data);
      setEditForm(nextForm);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Unable to load supplier."
      );
    } finally {
      setModalLoading(false);
    }
  };

  const closeModal = () => {
    if (saving) return;
    setModalType(null);
    setSelectedSupplier(null);
    setEditForm(initialForm);
    setModalError("");
  };

  const handleEditChange = (
    event: ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = event.target;
    setEditForm((previous) => ({ ...previous, [name]: value }));
    setModalError("");
  };

  const handleUpdateSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSupplier) return;

    const validationError = validateEditForm(editForm);
    if (validationError) {
      setModalError(validationError);
      return;
    }

    try {
      setSaving(true);
      setModalError("");
      const openingBalance = Number(editForm.openingBalance);
      const response = await fetch(
        `/api/admin/billing/suppliers/${selectedSupplier._id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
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
        throw new Error(result.message || "Supplier update failed.");
      }

      setModalType(null);
      setSelectedSupplier(null);
      setEditForm(initialForm);
      setNotice("Supplier details updated successfully.");
      await fetchSuppliers(search, page);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Unable to update supplier."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSupplier = async (supplier: Supplier) => {
    const confirmed = window.confirm(
      `Delete supplier "${supplier.supplierName}"? This will use the existing soft-delete action.`
    );
    if (!confirmed) return;

    try {
      setDeletingId(supplier._id);
      setError("");
      const response = await fetch(
        `/api/admin/billing/suppliers/${supplier._id}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Supplier deletion failed.");
      }

      setNotice("Supplier deleted successfully.");
      await fetchSuppliers(search, page);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete supplier."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const clearSearch = () => {
    setSearch("");
    setPage(1);
    searchInputRef.current?.focus();
  };

  const SupplierActions = ({ supplier }: { supplier: Supplier }) => (
    <div className="flex items-center gap-2">
      <button
        type="button"
        title="View supplier"
        aria-label={`View ${supplier.supplierName}`}
        onClick={() => void openSupplierModal(supplier, "view")}
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100"
      >
        <Eye size={17} />
      </button>
      <button
        type="button"
        title="Edit supplier"
        aria-label={`Edit ${supplier.supplierName}`}
        onClick={() => void openSupplierModal(supplier, "edit")}
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-white text-blue-600 transition hover:bg-blue-50 focus:outline-none focus:ring-4 focus:ring-blue-100"
      >
        <Pencil size={17} />
      </button>
      <button
        type="button"
        title="Delete supplier"
        aria-label={`Delete ${supplier.supplierName}`}
        onClick={() => void handleDeleteSupplier(supplier)}
        disabled={deletingId === supplier._id}
        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 transition hover:bg-red-50 focus:outline-none focus:ring-4 focus:ring-red-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {deletingId === supplier._id ? (
          <RefreshCw size={16} className="animate-spin" />
        ) : (
          <Trash2 size={17} />
        )}
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
        {/* Header */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              <Link
                href="/admin/distributor"
                className="transition hover:text-blue-700"
              >
                Billing
              </Link>
              <span className="text-slate-300">/</span>
              <span className="text-blue-700">Suppliers</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/20">
                <Building2 size={23} />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                  Suppliers
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Manage supplier contacts, GST details and opening balances.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>
            <Link
              href="/admin/distributor/suppliers/new"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-200"
            >
              <Plus size={18} />
              Add Supplier
            </Link>
          </div>
        </header>

        {notice && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <span className="flex-1">{notice}</span>
            <button
              type="button"
              onClick={() => setNotice("")}
              aria-label="Dismiss message"
              className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="rounded-lg p-1 text-red-700 hover:bg-red-100"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Summary */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Suppliers"
            value={total.toLocaleString("en-IN")}
            description="Matching current search"
            icon={<Users size={21} />}
            tone="blue"
          />
          <SummaryCard
            title="Registered · This Page"
            value={String(pageStats.registered)}
            description={`Out of ${suppliers.length} loaded suppliers`}
            icon={<Building2 size={21} />}
            tone="green"
          />
          <SummaryCard
            title="Unregistered · This Page"
            value={String(pageStats.unregistered)}
            description="Current page only"
            icon={<FileText size={21} />}
            tone="violet"
          />
          <SummaryCard
            title="Active · This Page"
            value={String(pageStats.active)}
            description="Current page only"
            icon={<CheckCircle2 size={21} />}
            tone="amber"
          />
        </section>

        {/* Search and results toolbar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Supplier Directory</h2>
              <p className="mt-1 text-xs text-slate-500">
                Search by supplier name, company, GSTIN or contact details.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row lg:max-w-2xl">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={18}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search supplier, GSTIN, phone..."
                  aria-label="Search suppliers"
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
                {search && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
              <div className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-600">
                {loading
                  ? "Updating…"
                  : `${total.toLocaleString("en-IN")} results`}
              </div>
            </div>
          </div>
        </section>

        {/* Desktop table */}
        <section className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:block">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-900">All Suppliers</h2>
              <p className="mt-1 text-xs text-slate-500">
                Showing {suppliers.length} of {total} matching records
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              Page {page} / {totalPages}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-bold">Supplier</th>
                  <th className="px-5 py-4 font-bold">GST Details</th>
                  <th className="px-5 py-4 font-bold">Contact</th>
                  <th className="px-5 py-4 font-bold">Location</th>
                  <th className="px-5 py-4 text-right font-bold">
                    Opening Balance
                  </th>
                  <th className="px-5 py-4 font-bold">Status</th>
                  <th className="px-5 py-4 text-center font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <TableLoadingRows />
                ) : suppliers.length === 0 ? (
                  <EmptyTable search={search} />
                ) : (
                  suppliers.map((supplier) => (
                    <tr
                      key={supplier._id}
                      className="transition hover:bg-blue-50/40"
                    >
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-900">
                          {supplier.supplierName}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {supplier.companyName || "Individual Supplier"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <SupplierTypeBadge type={supplier.supplierType} />
                        <p className="mt-2 font-mono text-xs text-slate-600">
                          {supplier.gstin || "No GSTIN"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 text-slate-700">
                          <Phone
                            size={14}
                            className="shrink-0 text-slate-400"
                          />
                          <span>{supplier.phone || "—"}</span>
                        </div>
                        {supplier.email && (
                          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                            <Mail
                              size={13}
                              className="shrink-0 text-slate-400"
                            />
                            <span className="max-w-[190px] truncate">
                              {supplier.email}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 text-slate-700">
                          <MapPin
                            size={14}
                            className="shrink-0 text-slate-400"
                          />
                          <span>{supplier.city || "—"}</span>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-500">
                          {[supplier.state, supplier.pincode]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <p className="font-bold tabular-nums text-slate-900">
                          {formatCurrency(supplier.openingBalance)}
                        </p>
                        <p
                          className={`mt-1 text-xs font-semibold ${
                            supplier.balanceType === "PAYABLE"
                              ? "text-orange-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {supplier.balanceType === "PAYABLE"
                            ? "Payable"
                            : "Advance"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge active={supplier.isActive} />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-center">
                          <SupplierActions supplier={supplier} />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            pageSize={PAGE_SIZE}
            loading={loading}
            onPageChange={setPage}
          />
        </section>

        {/* Mobile / tablet cards */}
        <section className="space-y-3 lg:hidden">
          <div className="flex items-center justify-between px-1">
            <div>
              <h2 className="font-bold text-slate-900">Supplier List</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {suppliers.length} shown · {total} matching
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200">
              {page} / {totalPages}
            </span>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <div
                  key={item}
                  className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="h-4 w-2/3 rounded bg-slate-200" />
                  <div className="mt-3 h-3 w-1/2 rounded bg-slate-100" />
                  <div className="mt-5 h-10 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : suppliers.length === 0 ? (
            <EmptyCard search={search} />
          ) : (
            suppliers.map((supplier) => (
              <article
                key={supplier._id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words font-bold text-slate-950">
                      {supplier.supplierName}
                    </h3>
                    <p className="mt-1 break-words text-xs text-slate-500">
                      {supplier.companyName || "Individual Supplier"}
                    </p>
                  </div>
                  <StatusBadge active={supplier.isActive} />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <SupplierTypeBadge type={supplier.supplierType} />
                  {supplier.gstin && (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600">
                      {supplier.gstin}
                    </span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
                  <InfoLine
                    icon={<Phone size={14} />}
                    label="Phone"
                    value={supplier.phone || "—"}
                  />
                  <InfoLine
                    icon={<Mail size={14} />}
                    label="Email"
                    value={supplier.email || "—"}
                  />
                  <InfoLine
                    icon={<MapPin size={14} />}
                    label="Location"
                    value={
                      [supplier.city, supplier.state, supplier.pincode]
                        .filter(Boolean)
                        .join(", ") || "—"
                    }
                  />
                  <InfoLine
                    icon={<Wallet size={14} />}
                    label="Opening Balance"
                    value={`${formatCurrency(supplier.openingBalance)} · ${supplier.balanceType}`}
                  />
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <p className="text-[11px] text-slate-400">
                    Added {formatDate(supplier.createdAt)}
                  </p>
                  <SupplierActions supplier={supplier} />
                </div>
              </article>
            ))
          )}
          <div className="rounded-2xl border border-slate-200 bg-white">
            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={PAGE_SIZE}
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        </section>
      </div>

      {/* View / Edit modal */}
      {modalType && selectedSupplier && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-modal-title"
            className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-3xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
                  <Building2 size={14} />
                  Supplier Management
                </div>
                <h2
                  id="supplier-modal-title"
                  className="text-lg font-extrabold text-slate-950 sm:text-xl"
                >
                  {modalType === "edit" ? "Edit Supplier" : "Supplier Details"}
                </h2>
                <p className="mt-1 break-words text-sm text-slate-500">
                  {selectedSupplier.supplierName}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close dialog"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-100 disabled:opacity-40"
              >
                <X size={19} />
              </button>
            </header>

            {modalError && (
              <div
                role="alert"
                className="mx-4 mt-4 flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:mx-6"
              >
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            {modalLoading ? (
              <div className="flex min-h-64 flex-1 flex-col items-center justify-center gap-3 px-5 text-slate-500">
                <RefreshCw size={26} className="animate-spin text-blue-600" />
                <p className="text-sm font-medium">Loading supplier details…</p>
              </div>
            ) : modalType === "view" ? (
              <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <SupplierTypeBadge type={selectedSupplier.supplierType} />
                  <StatusBadge active={selectedSupplier.isActive} />
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                    Added {formatDate(selectedSupplier.createdAt)}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <DetailCard
                    title="Supplier Name"
                    value={selectedSupplier.supplierName}
                  />
                  <DetailCard
                    title="Company Name"
                    value={selectedSupplier.companyName}
                  />
                  <DetailCard title="GSTIN" value={selectedSupplier.gstin} />
                  <DetailCard title="Phone" value={selectedSupplier.phone} />
                  <DetailCard title="Email" value={selectedSupplier.email} />
                  <DetailCard title="City" value={selectedSupplier.city} />
                  <DetailCard title="State" value={selectedSupplier.state} />
                  <DetailCard
                    title="State Code"
                    value={selectedSupplier.stateCode}
                  />
                  <DetailCard
                    title="Pincode"
                    value={selectedSupplier.pincode}
                  />
                  <DetailCard
                    title="Opening Balance"
                    value={`${formatCurrency(selectedSupplier.openingBalance)} (${selectedSupplier.balanceType})`}
                  />
                  <DetailCard
                    title="Billing Address"
                    value={selectedSupplier.billingAddress}
                    wide
                  />
                  <DetailCard
                    title="Shipping Address"
                    value={selectedSupplier.shippingAddress}
                    wide
                  />
                  <DetailCard
                    title="Notes"
                    value={selectedSupplier.notes}
                    wide
                  />
                </div>
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="min-h-11 rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleUpdateSupplier}
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                  <EditSection
                    title="Basic Information"
                    description="Supplier identity and GST registration."
                  >
                    <FormField label="Supplier Name *">
                      <input
                        name="supplierName"
                        value={editForm.supplierName}
                        onChange={handleEditChange}
                        required
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="Company Name">
                      <input
                        name="companyName"
                        value={editForm.companyName}
                        onChange={handleEditChange}
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="Supplier Type">
                      <select
                        name="supplierType"
                        value={editForm.supplierType}
                        onChange={handleEditChange}
                        className={inputClass}
                      >
                        <option value="REGISTERED">GST Registered</option>
                        <option value="UNREGISTERED">Unregistered</option>
                      </select>
                    </FormField>
                    {editForm.supplierType === "REGISTERED" && (
                      <FormField label="GSTIN *">
                        <input
                          name="gstin"
                          value={editForm.gstin}
                          onChange={handleEditChange}
                          maxLength={15}
                          autoCapitalize="characters"
                          placeholder="15-character GSTIN"
                          required
                          className={inputClass}
                        />
                      </FormField>
                    )}
                  </EditSection>

                  <EditSection
                    title="Contact Information"
                    description="Phone and email details."
                  >
                    <FormField label="Phone Number">
                      <input
                        name="phone"
                        value={editForm.phone}
                        onChange={handleEditChange}
                        inputMode="numeric"
                        maxLength={10}
                        placeholder="10-digit mobile number"
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="Email Address">
                      <input
                        type="email"
                        name="email"
                        value={editForm.email}
                        onChange={handleEditChange}
                        placeholder="supplier@example.com"
                        className={inputClass}
                      />
                    </FormField>
                  </EditSection>

                  <EditSection
                    title="Address Details"
                    description="Billing, shipping and location details."
                  >
                    <FormField label="Billing Address">
                      <textarea
                        name="billingAddress"
                        value={editForm.billingAddress}
                        onChange={handleEditChange}
                        rows={3}
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="Shipping Address">
                      <textarea
                        name="shippingAddress"
                        value={editForm.shippingAddress}
                        onChange={handleEditChange}
                        rows={3}
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="City">
                      <input
                        name="city"
                        value={editForm.city}
                        onChange={handleEditChange}
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="State">
                      <input
                        name="state"
                        value={editForm.state}
                        onChange={handleEditChange}
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="State Code">
                      <input
                        name="stateCode"
                        value={editForm.stateCode}
                        onChange={handleEditChange}
                        inputMode="numeric"
                        maxLength={2}
                        placeholder="Example: 23"
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="Pincode">
                      <input
                        name="pincode"
                        value={editForm.pincode}
                        onChange={handleEditChange}
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="6-digit pincode"
                        className={inputClass}
                      />
                    </FormField>
                  </EditSection>

                  <EditSection
                    title="Opening Balance"
                    description="Opening amount and balance direction."
                  >
                    <FormField label="Opening Balance (₹)">
                      <input
                        type="number"
                        name="openingBalance"
                        value={editForm.openingBalance}
                        onChange={handleEditChange}
                        min="0"
                        step="0.01"
                        className={inputClass}
                      />
                    </FormField>
                    <FormField label="Balance Type">
                      <select
                        name="balanceType"
                        value={editForm.balanceType}
                        onChange={handleEditChange}
                        className={inputClass}
                      >
                        <option value="PAYABLE">
                          Payable · We owe supplier
                        </option>
                        <option value="ADVANCE">
                          Advance · Supplier owes us
                        </option>
                      </select>
                    </FormField>
                    <div className="sm:col-span-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-900">
                      <p className="font-semibold">Balance preview</p>
                      <p className="mt-1 text-blue-800">
                        {formatCurrency(Number(editForm.openingBalance) || 0)} ·{" "}
                        {editForm.balanceType === "PAYABLE"
                          ? "Payable to supplier"
                          : "Advance paid to supplier"}
                      </p>
                    </div>
                    <FormField label="Notes" wide>
                      <textarea
                        name="notes"
                        value={editForm.notes}
                        onChange={handleEditChange}
                        rows={3}
                        placeholder="Additional supplier notes…"
                        className={inputClass}
                      />
                    </FormField>
                  </EditSection>
                </div>

                <footer className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-white p-4 sm:flex-row sm:justify-end sm:px-6">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="min-h-11 rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? (
                      <RefreshCw size={16} className="animate-spin" />
                    ) : (
                      <Save size={16} />
                    )}
                    {saving ? "Updating Supplier…" : "Save Changes"}
                  </button>
                </footer>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  description,
  icon,
  tone,
}: {
  title: string;
  value: string;
  description: string;
  icon: ReactNode;
  tone: "blue" | "green" | "violet" | "amber";
}) {
  const tones = {
    blue: "bg-blue-50 text-blue-700 ring-blue-100",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    violet: "bg-violet-50 text-violet-700 ring-violet-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500 sm:text-sm">
            {title}
          </p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 tabular-nums">
            {value}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">{description}</p>
        </div>
        <div className={`rounded-xl p-3 ring-1 ${tones[tone]}`}>{icon}</div>
      </div>
    </div>
  );
}

function SupplierTypeBadge({ type }: { type: Supplier["supplierType"] }) {
  const registered = type === "REGISTERED";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${registered ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100" : "bg-slate-100 text-slate-600 ring-1 ring-slate-200"}`}
    >
      {registered ? "GST Registered" : "Unregistered"}
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${active ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-red-500"}`}
      />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function InfoLine({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <span className="mt-0.5 shrink-0 text-slate-400">{icon}</span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 break-words text-xs font-medium text-slate-700">
          {value}
        </p>
      </div>
    </div>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  loading,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  loading: boolean;
  onPageChange: (page: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <p className="text-xs text-slate-500">
        Showing{" "}
        <span className="font-semibold text-slate-700">
          {start}–{end}
        </span>{" "}
        of <span className="font-semibold text-slate-700">{total}</span>{" "}
        suppliers
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1 || loading}
          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft size={15} /> Previous
        </button>
        <span className="hidden px-2 text-xs font-semibold text-slate-500 sm:inline">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages || loading}
          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

function TableLoadingRows() {
  return (
    <>
      {[0, 1, 2, 3, 4].map((item) => (
        <tr key={item} className="animate-pulse">
          {Array.from({ length: 7 }).map((_, index) => (
            <td key={index} className="px-5 py-5">
              <div
                className="h-3 rounded bg-slate-100"
                style={{ width: `${55 + ((item + index) % 4) * 10}%` }}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function EmptyTable({ search }: { search: string }) {
  return (
    <tr>
      <td colSpan={7} className="px-5 py-16 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Users size={27} />
        </div>
        <p className="mt-4 font-bold text-slate-800">No suppliers found</p>
        <p className="mt-1 text-sm text-slate-500">
          {search
            ? "Try a different supplier name, GSTIN or phone number."
            : "Add your first supplier to get started."}
        </p>
      </td>
    </tr>
  );
}

function EmptyCard({ search }: { search: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Users size={27} />
      </div>
      <p className="mt-4 font-bold text-slate-800">No suppliers found</p>
      <p className="mt-1 text-sm text-slate-500">
        {search
          ? "Try another search term."
          : "Add your first supplier to get started."}
      </p>
      {!search && (
        <Link
          href="/admin/distributor/suppliers/new"
          className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700"
        >
          <Plus size={16} /> Add Supplier
        </Link>
      )}
    </div>
  );
}

function DetailCard({
  title,
  value,
  wide = false,
}: {
  title: string;
  value?: string | null;
  wide?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-slate-50 p-3 ${wide ? "sm:col-span-2" : ""}`}
    >
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {title}
      </p>
      <p className="mt-1 break-words text-sm font-semibold text-slate-800">
        {value || "—"}
      </p>
    </div>
  );
}

function EditSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
      <div className="mb-4">
        <h3 className="font-bold text-slate-900">{title}</h3>
        <p className="mt-1 text-xs text-slate-500">{description}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function FormField({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`block min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}
