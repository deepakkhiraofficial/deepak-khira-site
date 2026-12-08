"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  ShieldCheck,
  UserRound,
  Search,
  RefreshCw,
  Mail,
  CalendarDays,
  X,
  Plus,
  Pencil,
  Power,
  Loader2,
} from "lucide-react";

// ============================================================
// TYPES
// ============================================================

type UserRole = "user" | "admin" | "salesman";

interface UserRecord {
  id: string;
  name?: string;
  email?: string;
  role: UserRole;
  createdAt?: string | Date;
  isActive?: boolean;
}

interface ApiResponse {
  success: boolean;
  message?: string;
  users?: UserRecord[];
  user?: UserRecord;
}

interface UserForm {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

const initialForm: UserForm = {
  name: "",
  email: "",
  password: "",
  role: "user",
};

// ============================================================
// HELPERS
// ============================================================

function formatDate(value?: string | Date) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getRoleConfig(role: string) {
  switch (role) {
    case "admin":
      return {
        label: "Administrator",
        className: "bg-purple-50 text-purple-700 ring-purple-600/20",
        icon: ShieldCheck,
      };

    case "salesman":
      return {
        label: "Salesman",
        className: "bg-blue-50 text-blue-700 ring-blue-600/20",
        icon: UserRound,
      };

    default:
      return {
        label: "Customer",
        className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
        icon: UserRound,
      };
  }
}

async function readResponse(response: Response): Promise<ApiResponse> {
  try {
    return await response.json();
  } catch {
    throw new Error("Invalid server response.");
  }
}

// ============================================================
// ROLE BADGE
// ============================================================

function RoleBadge({ role }: { role: string }) {
  const config = getRoleConfig(role);
  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${config.className}`}
    >
      <Icon size={13} />
      {config.label}
    </span>
  );
}

// ============================================================
// STATUS BADGE
// ============================================================

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-green-500" : "bg-red-500"
        }`}
      />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

// ============================================================
// STAT CARD
// ============================================================

function StatCard({
  title,
  value,
  icon: Icon,
  iconClass,
}: {
  title: string;
  value: number;
  icon: typeof Users;
  iconClass: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {value.toLocaleString("en-IN")}
          </p>
        </div>

        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export default function AdminUsers() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionUserId, setActionUserId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [form, setForm] = useState<UserForm>(initialForm);
  const [formError, setFormError] = useState("");

  // ========================================================
  // FETCH USERS
  // ========================================================

  const fetchUsers = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/admin/users", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      const data = await readResponse(response);

      if (response.status === 401) {
        throw new Error("Admin session expired. Please login again.");
      }

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load users.");
      }

      const list = Array.isArray(data.users) ? data.users : [];

      // Support both API id and MongoDB _id formats.
      setUsers(
        list
          .map((user) => ({
            ...user,
            id: user.id || (user as UserRecord & { _id?: string })._id || "",
          }))
          .filter((user) => Boolean(user.id))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load users.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  // ========================================================
  // SEARCH AND STATISTICS
  // ========================================================

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return users;

    return users.filter((user) => {
      const role = getRoleConfig(user.role).label.toLowerCase();

      return (
        String(user.name || "")
          .toLowerCase()
          .includes(query) ||
        String(user.email || "")
          .toLowerCase()
          .includes(query) ||
        String(user.role || "")
          .toLowerCase()
          .includes(query) ||
        role.includes(query)
      );
    });
  }, [users, search]);

  const totalUsers = users.length;

  const normalUsers = users.filter((u) => u.role === "user").length;
  const adminUsers = users.filter((u) => u.role === "admin").length;
  const salesmanUsers = users.filter((u) => u.role === "salesman").length;
  const activeUsers = users.filter((u) => u.isActive !== false).length;

  // ========================================================
  // OPEN CREATE MODAL
  // ========================================================

  function openCreateModal() {
    setEditingUser(null);
    setForm(initialForm);
    setFormError("");
    setNotice("");
    setModalOpen(true);
  }

  // ========================================================
  // OPEN EDIT MODAL
  // ========================================================

  function openEditModal(user: UserRecord) {
    setEditingUser(user);

    setForm({
      name: user.name || "",
      email: user.email || "",
      password: "",
      role: user.role,
    });

    setFormError("");
    setNotice("");
    setModalOpen(true);
  }

  // ========================================================
  // CLOSE MODAL
  // ========================================================

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingUser(null);
    setForm(initialForm);
    setFormError("");
  }

  // ========================================================
  // FORM SUBMIT: CREATE / UPDATE
  // ========================================================

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();

    if (!name || !email) {
      setFormError("Name and email are required.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError("Please enter a valid email address.");
      return;
    }

    if (!editingUser && form.password.length < 8) {
      setFormError("Password must contain at least 8 characters.");
      return;
    }

    setSaving(true);

    try {
      let response: Response;

      if (editingUser) {
        // Existing API PATCH update contract
        response = await fetch("/api/admin/users", {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "update",
            userId: editingUser.id,
            name,
            email,
            role: form.role,
          }),
        });
      } else {
        // Existing API POST create contract
        response = await fetch("/api/admin/users", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name,
            email,
            password: form.password,
            role: form.role,
          }),
        });
      }

      const data = await readResponse(response);

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            (editingUser ? "Unable to update user." : "Unable to create user.")
        );
      }

      setNotice(
        editingUser
          ? "User updated successfully."
          : "User created successfully."
      );

      closeModal();
      await fetchUsers(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  // ========================================================
  // ACTIVATE / DEACTIVATE
  // ========================================================

  async function toggleUserStatus(user: UserRecord) {
    const currentlyActive = user.isActive !== false;
    const nextStatus = !currentlyActive;

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus ? "activate" : "deactivate"
      } ${user.name || user.email}?`
    );

    if (!confirmed) return;

    setActionUserId(user.id);
    setNotice("");
    setError("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "status",
          userId: user.id,
          isActive: nextStatus,
        }),
      });

      const data = await readResponse(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to update account status.");
      }

      setNotice(
        nextStatus
          ? "User activated successfully."
          : "User deactivated successfully."
      );

      await fetchUsers(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update account status."
      );
    } finally {
      setActionUserId(null);
    }
  }

  // ========================================================
  // LOADING STATE
  // ========================================================

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl bg-white shadow-sm"
            />
          ))}
        </div>

        <div className="h-64 animate-pulse rounded-2xl bg-white shadow-sm" />
      </div>
    );
  }

  // ========================================================
  // ERROR STATE
  // ========================================================

  if (error && users.length === 0) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <h2 className="font-semibold text-red-900">Unable to load users</h2>

        <p className="mt-2 text-sm text-red-700">{error}</p>

        <button
          type="button"
          onClick={() => void fetchUsers()}
          className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
        >
          Try Again
        </button>
      </div>
    );
  }

  // ========================================================
  // PAGE UI
  // ========================================================

  return (
    <div className="space-y-8">
      {/* HEADER */}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-blue-600">User Management</p>

          <h1 className="mt-1 text-3xl font-bold text-slate-900">Users</h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage customers, administrators and salesmen.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void fetchUsers(true)}
            disabled={refreshing}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus size={18} />
            Add User
          </button>
        </div>
      </div>

      {/* NOTIFICATIONS */}

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
          {notice}
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* STATISTICS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Users"
          value={totalUsers}
          icon={Users}
          iconClass="bg-blue-50 text-blue-600"
        />

        <StatCard
          title="Customers"
          value={normalUsers}
          icon={UserRound}
          iconClass="bg-emerald-50 text-emerald-600"
        />

        <StatCard
          title="Administrators"
          value={adminUsers}
          icon={ShieldCheck}
          iconClass="bg-purple-50 text-purple-600"
        />

        <StatCard
          title="Active Users"
          value={activeUsers}
          icon={Power}
          iconClass="bg-green-50 text-green-600"
        />
      </div>

      {/* ROLE SUMMARY */}

      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
        <span className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
          Customers: <strong>{normalUsers}</strong>
        </span>

        <span className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
          Admins: <strong>{adminUsers}</strong>
        </span>

        <span className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
          Salesmen: <strong>{salesmanUsers}</strong>
        </span>
      </div>

      {/* SEARCH */}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, email or role..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-10 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10"
          />

          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label="Clear search"
            >
              <X size={17} />
            </button>
          )}
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Showing {filteredUsers.length} of {users.length} users
        </p>
      </div>

      {/* DESKTOP TABLE */}

      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                {["User", "Contact", "Role", "Status", "Joined", "Actions"].map(
                  (heading) => (
                    <th
                      key={heading}
                      className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-slate-500"
                    >
                      {heading}
                    </th>
                  )
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((user) => {
                const active = user.isActive !== false;

                return (
                  <tr key={user.id} className="transition hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white">
                          {(user.name || "U").charAt(0).toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {user.name || "Unnamed User"}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            ID: {user.id.slice(-8)}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <Mail size={15} className="shrink-0 text-slate-400" />
                        <span className="truncate">{user.email || "—"}</span>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <RoleBadge role={user.role} />
                    </td>

                    <td className="px-5 py-4">
                      <StatusBadge active={active} />
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 text-sm text-slate-500">
                        <CalendarDays size={15} />
                        {formatDate(user.createdAt)}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(user)}
                          title="Edit user"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Pencil size={14} />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => void toggleUserStatus(user)}
                          disabled={actionUserId === user.id}
                          title={active ? "Deactivate user" : "Activate user"}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold disabled:opacity-50 ${
                            active
                              ? "border-red-200 text-red-600 hover:bg-red-50"
                              : "border-green-200 text-green-700 hover:bg-green-50"
                          }`}
                        >
                          {actionUserId === user.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Power size={14} />
                          )}
                          {active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MOBILE CARDS */}

      <div className="space-y-3 lg:hidden">
        {filteredUsers.map((user) => {
          const active = user.isActive !== false;

          return (
            <div
              key={user.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 font-bold text-white">
                  {(user.name || "U").charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">
                    {user.name || "Unnamed User"}
                  </p>

                  <p className="mt-1 break-all text-sm text-slate-500">
                    {user.email || "—"}
                  </p>

                  <div className="mt-2 flex flex-wrap gap-2">
                    <RoleBadge role={user.role} />
                    <StatusBadge active={active} />
                  </div>

                  <p className="mt-2 text-xs text-slate-400">
                    Joined {formatDate(user.createdAt)}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    ID: {user.id.slice(-8)}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => openEditModal(user)}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Pencil size={15} />
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => void toggleUserStatus(user)}
                  disabled={actionUserId === user.id}
                  className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border text-sm font-semibold disabled:opacity-50 ${
                    active
                      ? "border-red-200 text-red-600 hover:bg-red-50"
                      : "border-green-200 text-green-700 hover:bg-green-50"
                  }`}
                >
                  {actionUserId === user.id ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Power size={15} />
                  )}
                  {active ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* EMPTY STATE */}

      {filteredUsers.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Users size={30} className="mx-auto text-slate-400" />

          <h3 className="mt-4 font-semibold text-slate-900">No users found</h3>

          <p className="mt-1 text-sm text-slate-500">
            {search ? "Try a different search." : "No users are available yet."}
          </p>
        </div>
      )}

      {/* CREATE / EDIT MODAL */}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingUser ? "Edit User" : "Add New User"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingUser
                    ? "Update user account details."
                    : "Create a new account."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div>
                <label
                  htmlFor="user-name"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Full Name
                </label>

                <input
                  id="user-name"
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="Enter full name"
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                />
              </div>

              <div>
                <label
                  htmlFor="user-email"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Email Address
                </label>

                <input
                  id="user-email"
                  type="email"
                  required
                  maxLength={254}
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                  placeholder="example@email.com"
                  className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                />
              </div>

              {!editingUser && (
                <div>
                  <label
                    htmlFor="user-password"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Password
                  </label>

                  <input
                    id="user-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(event) =>
                      setForm({ ...form, password: event.target.value })
                    }
                    placeholder="Minimum 8 characters"
                    className="h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="user-role"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  User Role
                </label>

                <select
                  id="user-role"
                  value={form.role}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      role: event.target.value as UserRole,
                    })
                  }
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
                >
                  <option value="user">Customer</option>
                  <option value="salesman">Salesman</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}

                  {saving
                    ? "Saving..."
                    : editingUser
                      ? "Save Changes"
                      : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
