"use client";

import { useState, type FormEvent } from "react";
import { Landmark, Plus, Users, Activity } from "lucide-react";
import type { AdminUserDto, LedgerEventDto, LoanProductDto } from "@/components/portal-types";
import { formatDemoInr } from "@/components/portal-types";

type AdminPortalProps = {
  users: AdminUserDto[];
  products: LoanProductDto[];
  events: LedgerEventDto[];
  onRefresh: () => Promise<void>;
};

export function AdminPortal({ users, products, events, onRefresh }: AdminPortalProps) {
  const [name, setName] = useState("");
  const [minAmount, setMinAmount] = useState("5000");
  const [maxAmount, setMaxAmount] = useState("200000");
  const [minTenure, setMinTenure] = useState("3");
  const [maxTenure, setMaxTenure] = useState("24");
  const [rateBps, setRateBps] = useState("1200");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function toggleUser(user: AdminUserDto) {
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not update user.");
        return;
      }
      setMessage(`${user.email} is now ${data.user.isActive ? "active" : "deactivated"}.`);
      await onRefresh();
    } catch {
      setError("Could not update the user because the request failed.");
    } finally {
      setSaving(false);
    }
  }

  async function createProduct(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await fetch("/api/loan-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          minAmount: Number(minAmount),
          maxAmount: Number(maxAmount),
          minTenureMonths: Number(minTenure),
          maxTenureMonths: Number(maxTenure),
          annualRateBps: Number(rateBps),
          active: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not create product.");
        return;
      }
      setName("");
      setMessage(`Created loan product "${data.product.name}".`);
      await onRefresh();
    } catch {
      setError("Could not create the loan product because the request failed.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleProduct(product: LoanProductDto) {
    setError("");
    setMessage("");
    setSaving(true);
    try {
      const res = await fetch(`/api/loan-products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !product.active }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Could not update product.");
        return;
      }
      setMessage(`Loan product "${product.name}" is now ${product.active ? "disabled" : "enabled"}.`);
      await onRefresh();
    } catch {
      setError("Could not update the loan product because the request failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ADMIN CONSOLE</p>
          <h2>Users, loan products &amp; ledger activity</h2>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon blue">
            <Users />
          </div>
          <div>
            <p>Demo users</p>
            <strong>{users.length}</strong>
            <small>{users.filter((u) => u.isActive).length} active</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon green">
            <Landmark />
          </div>
          <div>
            <p>Loan products</p>
            <strong>{products.length}</strong>
            <small>{products.filter((p) => p.active).length} active</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon amber">
            <Activity />
          </div>
          <div>
            <p>Ledger events</p>
            <strong>{events.length}</strong>
            <small>Latest chain activity</small>
          </div>
        </div>
      </div>

      {error && (
        <p className="auth-error mb-4" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 space-y-4">
          <div>
            <p className="eyebrow">USER MANAGEMENT</p>
            <h3>Demo accounts</h3>
          </div>
          <div className="divide-y divide-slate-100 text-sm">
            {users.map((u) => (
              <div key={u.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <strong className="block">{u.fullName}</strong>
                  <span className="text-xs text-slate-500">
                    {u.email} · {u.role}
                  </span>
                </div>
                <button
                  type="button"
                  className={u.isActive ? "secondary-button" : "primary-button"}
                  style={{ minHeight: 36, fontSize: 12 }}
                  onClick={() => toggleUser(u)}
                  disabled={saving}
                >
                  {u.isActive ? "Deactivate" : "Activate"}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-5 space-y-4">
          <div>
            <p className="eyebrow">LOAN PRODUCTS</p>
            <h3>Create or toggle products</h3>
          </div>
          <form onSubmit={createProduct} className="grid grid-cols-2 gap-3 text-xs">
            <label className="col-span-2">
              Product name
              <input
                type="text"
                className="mt-1 w-full h-10 rounded border border-slate-200 px-2"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="MSME Working Capital"
                required
              />
            </label>
            <label>
              Min amount
              <input
                type="number"
                className="mt-1 w-full h-10 rounded border border-slate-200 px-2"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                required
              />
            </label>
            <label>
              Max amount
              <input
                type="number"
                className="mt-1 w-full h-10 rounded border border-slate-200 px-2"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                required
              />
            </label>
            <label>
              Min tenure (mo)
              <input
                type="number"
                className="mt-1 w-full h-10 rounded border border-slate-200 px-2"
                value={minTenure}
                onChange={(e) => setMinTenure(e.target.value)}
                required
              />
            </label>
            <label>
              Max tenure (mo)
              <input
                type="number"
                className="mt-1 w-full h-10 rounded border border-slate-200 px-2"
                value={maxTenure}
                onChange={(e) => setMaxTenure(e.target.value)}
                required
              />
            </label>
            <label>
              Annual rate (bps)
              <input
                type="number"
                className="mt-1 w-full h-10 rounded border border-slate-200 px-2"
                value={rateBps}
                onChange={(e) => setRateBps(e.target.value)}
                required
              />
            </label>
            <div className="flex items-end">
              <button type="submit" className="primary-button w-full" style={{ minHeight: 40, fontSize: 13 }} disabled={saving}>
                <Plus size={15} /> {saving ? "Saving…" : "Add product"}
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 text-xs">
            {products.map((p) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <strong className="text-sm block">{p.name}</strong>
                  <span className="text-slate-500">
                    {formatDemoInr(p.minAmount)}–{formatDemoInr(p.maxAmount)} · {(p.annualRateBps / 100).toFixed(2)}%
                    APR
                  </span>
                </div>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ minHeight: 34, fontSize: 12 }}
                  onClick={() => toggleProduct(p)}
                  disabled={saving}
                >
                  {p.active ? "Disable" : "Enable"}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card p-5 mt-4">
        <div className="mb-3">
          <p className="eyebrow">SYSTEM ACTIVITY</p>
          <h3>Latest ledger events</h3>
        </div>
        {events.length === 0 ? (
          <p className="text-sm text-slate-500">No ledger events recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {events.slice(0, 15).map((evt) => (
              <div key={evt.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>
                    #{evt.seq} {evt.eventType}
                  </strong>
                  <span className="ml-2 text-slate-500">
                    {evt.actorRole ?? "system"} · {new Date(evt.createdAt).toLocaleString()}
                  </span>
                </div>
                <code className="text-slate-500">{evt.hash.slice(0, 20)}…</code>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
