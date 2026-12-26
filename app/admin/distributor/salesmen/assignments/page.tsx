"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  Users,
  Tags,
  UserCheck,
  Save,
  RefreshCw,
  Check,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";

type Salesman = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  isArchived?: boolean;
  assignedBrands: string[];
  profile?: {
    mobile?: string;
    employeeId?: string;
  };
};

type ApiResponse = {
  success: boolean;
  message: string;
  salesmen?: Salesman[];
  availableBrands?: string[];
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

export default function SalesmanAssignmentsPage() {
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "GET",
        cache: "no-store",
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load assignments.");
      }

      const activeSalesmen = (data.salesmen || []).filter(
        (salesman) =>
          salesman.isActive !== false && salesman.isArchived !== true
      );

      setSalesmen(activeSalesmen);
      setBrands(data.availableBrands || []);

      const validBrandSet = new Set(
        (data.availableBrands || []).map((brand) => brand.toLowerCase())
      );

      const initialDrafts: Record<string, string[]> = {};

      activeSalesmen.forEach((salesman) => {
        initialDrafts[salesman.id] = (salesman.assignedBrands || []).filter(
          (brand) => validBrandSet.has(brand.toLowerCase())
        );
      });

      setDrafts(initialDrafts);

    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const toggleBrand = (salesmanId: string, brand: string) => {
    setDrafts((current) => {
      const selected = current[salesmanId] || [];

      const updated = selected.includes(brand)
        ? selected.filter((item) => item !== brand)
        : [...selected, brand];

      return {
        ...current,
        [salesmanId]: updated,
      };
    });

    setSuccess("");
  };

  const saveAssignment = async (salesman: Salesman) => {
    const assignedBrands = drafts[salesman.id] || [];

    setSavingId(salesman.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/distributor/salesmen", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          salesmanId: salesman.id,
          assignedBrands,
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save assignment.");
      }

      setSalesmen((current) =>
        current.map((item) =>
          item.id === salesman.id ? { ...item, assignedBrands } : item
        )
      );

      setSuccess(`${salesman.name} की brand assignment save हो गई।`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save assignment."
      );
    } finally {
      setSavingId("");
    }
  };

  const filteredSalesmen = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return salesmen;

    return salesmen.filter((salesman) => {
      return (
        salesman.name.toLowerCase().includes(query) ||
        salesman.email.toLowerCase().includes(query) ||
        (salesman.profile?.employeeId || "").toLowerCase().includes(query) ||
        (salesman.profile?.mobile || "").includes(query)
      );
    });
  }, [salesmen, search]);

  const assignedCount = salesmen.filter(
    (salesman) => (drafts[salesman.id] || []).length > 0
  ).length;

  const getInitials = (name: string) =>
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("");

  return (
    <div className="min-h-screen space-y-6 bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/distributor/salesmen"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft size={16} />
            Back to Salesmen
          </Link>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Brand Assignments
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage product brands assigned to each salesman.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="ml-auto"
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
          <Check size={18} />
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Active Salesmen
            </p>
            <Users className="text-blue-600" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? "—" : salesmen.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Assigned Salesmen
            </p>
            <UserCheck className="text-emerald-600" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? "—" : assignedCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-500">
              Available Brands
            </p>
            <Tags className="text-violet-600" size={21} />
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">
            {loading ? "—" : brands.length}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative">
          <Search
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search salesman by name, email, mobile or employee ID..."
            className={`${inputClass} pl-11`}
          />
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-52 items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="animate-spin text-blue-600" size={28} />
          <span className="ml-3 text-sm text-slate-500">
            Loading assignments...
          </span>
        </div>
      ) : filteredSalesmen.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
          <Users className="mx-auto text-slate-300" size={36} />
          <h3 className="mt-3 font-semibold text-slate-800">
            No salesmen found
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Create a salesman profile or change your search.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {filteredSalesmen.map((salesman) => {
            const selected = drafts[salesman.id] || [];
            const original = salesman.assignedBrands || [];
            const hasChanges =
              [...selected].sort().join("|") !== [...original].sort().join("|");

            return (
              <section
                key={salesman.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-sm font-bold text-blue-700">
                      {getInitials(salesman.name)}
                    </div>

                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-slate-900">
                        {salesman.name}
                      </h3>
                      <p className="truncate text-xs text-slate-500">
                        {salesman.email}
                      </p>
                      {salesman.profile?.employeeId && (
                        <p className="mt-1 text-xs text-slate-400">
                          ID: {salesman.profile.employeeId}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
                      selected.length
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {selected.length} brands assigned
                  </span>
                </div>

                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-800">
                        Select Brands
                      </h4>
                      <p className="mt-1 text-xs text-slate-500">
                        Choose the brands this salesman can handle.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDrafts((current) => ({
                          ...current,
                          [salesman.id]: [...brands],
                        }))
                      }
                      disabled={!brands.length}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-40"
                    >
                      Select all
                    </button>
                  </div>

                  {brands.length === 0 ? (
                    <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-700">
                      No active product brands found in this Business Profile.
                    </p>
                  ) : (
                    <div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                      {brands.map((brand) => {
                        const checked = selected.includes(brand);

                        return (
                          <label
                            key={brand}
                            className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${
                              checked
                                ? "border-blue-300 bg-blue-50 text-blue-800"
                                : "border-slate-200 text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleBrand(salesman.id, brand)}
                              className="h-4 w-4 accent-blue-600"
                            />
                            <span className="min-w-0 flex-1 break-words font-medium">
                              {brand}
                            </span>
                            {checked && (
                              <Check
                                size={15}
                                className="shrink-0 text-blue-600"
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() =>
                        setDrafts((current) => ({
                          ...current,
                          [salesman.id]: [],
                        }))
                      }
                      disabled={selected.length === 0}
                      className="text-xs font-semibold text-slate-500 hover:text-red-600 disabled:opacity-40"
                    >
                      Clear selection
                    </button>

                    <button
                      type="button"
                      onClick={() => void saveAssignment(salesman)}
                      disabled={
                        !hasChanges ||
                        savingId === salesman.id ||
                        brands.length === 0
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {savingId === salesman.id ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save size={16} />
                          Save Assignment
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
