"use client";

import { useEffect, useState } from "react";

interface Customer {
  _id: string;
  name: string;
  phone?: string;
  gstin?: string;
}

export default function CustomerSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/customers", { credentials: "include" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Unable to load customers");
        }
        return data;
      })
      .then((data) => {
        setCustomers(
          Array.isArray(data) ? data : data.customers || data.data || []
        );
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">
        Customer <span className="text-rose-500">*</span>
      </label>

      <select
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
      >
        <option value="">
          {loading ? "Loading customers..." : "Select customer"}
        </option>

        {customers.map((customer) => (
          <option key={customer._id} value={customer._id}>
            {customer.name}
            {customer.phone ? ` — ${customer.phone}` : ""}
          </option>
        ))}
      </select>

      {error && (
        <p className="mt-1 text-xs text-rose-600">
          {error}. Check GET /api/customers.
        </p>
      )}
    </div>
  );
}
