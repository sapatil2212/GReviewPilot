"use client";

/**
 * /super-admin/billing — modelled revenue, plan mix, and per-workspace plan
 * overrides + impersonation. Revenue is estimated from plan prices (no gateway).
 */

import { useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/fetcher";
import { useApi } from "@/lib/api/useApi";

interface Revenue {
  mrr: number;
  arr: number;
  currency: string;
  newThisMonth: number;
  counts: { total: number; active: number; trial: number; suspended: number; cancelled: number };
  byPlan: Array<{ plan: string; count: number; price: number; mrr: number }>;
}
interface TenantRow {
  id: string;
  name: string;
  plan: string;
  status: string;
  billingStatus: string;
  owner: { name: string; email: string } | null;
}

const PLANS = ["TRIAL", "STARTER", "GROWTH", "SCALE", "ENTERPRISE"];

export default function SuperAdminBillingPage() {
  const revenue = useApi(() => apiFetch<Revenue>("/api/super-admin/revenue").then((r) => r.data), []);
  const tenants = useApi(
    () => apiFetch<{ items: TenantRow[] }>("/api/super-admin/tenants?limit=50").then((r) => r.data),
    [],
  );
  const [busy, setBusy] = useState<string | null>(null);

  async function setPlan(id: string, plan: string) {
    setBusy(id);
    try {
      await apiFetch(`/api/super-admin/tenants/${id}/plan`, { method: "POST", body: JSON.stringify({ plan }) });
      await Promise.all([tenants.refresh(), revenue.refresh()]);
      toast.success(`Plan set to ${plan}`);
    } catch {
      toast.error("Could not change plan");
    } finally {
      setBusy(null);
    }
  }

  async function impersonate(id: string, name: string) {
    if (!confirm(`Impersonate "${name}"? Your super-admin session will be replaced with this workspace's owner.`)) return;
    setBusy(id);
    try {
      await apiFetch("/api/super-admin/impersonate", { method: "POST", body: JSON.stringify({ tenantId: id }) });
      toast.success("Impersonating — redirecting…");
      window.location.href = "/dashboard";
    } catch {
      toast.error("Could not start impersonation");
      setBusy(null);
    }
  }

  const r = revenue.data;
  const fmt = (n: number) => `${r?.currency === "INR" ? "₹" : ""}${n.toLocaleString()}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Revenue &amp; Plans</h1>
        <p className="text-sm text-slate-400">Modelled MRR from active paid workspaces (no payment gateway connected).</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="MRR" value={r ? fmt(r.mrr) : "—"} />
        <Kpi label="ARR" value={r ? fmt(r.arr) : "—"} />
        <Kpi label="Active workspaces" value={r ? String(r.counts.active) : "—"} />
        <Kpi label="New this month" value={r ? String(r.newThisMonth) : "—"} />
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-white">Plan distribution</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left text-slate-400">
              <th className="py-2 font-medium">Plan</th>
              <th className="py-2 font-medium">Workspaces</th>
              <th className="py-2 font-medium">Price</th>
              <th className="py-2 font-medium">MRR</th>
            </tr>
          </thead>
          <tbody>
            {r?.byPlan.map((p) => (
              <tr key={p.plan} className="border-b border-slate-800/50 text-slate-300">
                <td className="py-2 font-medium">{p.plan}</td>
                <td className="py-2">{p.count}</td>
                <td className="py-2">{fmt(p.price)}</td>
                <td className="py-2">{fmt(p.mrr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-white">Workspaces</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-slate-400">
                <th className="py-2 font-medium">Workspace</th>
                <th className="py-2 font-medium">Owner</th>
                <th className="py-2 font-medium">Plan</th>
                <th className="py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {tenants.data?.items.map((t) => (
                <tr key={t.id} className="border-b border-slate-800/50 text-slate-300">
                  <td className="py-2">
                    <div className="font-medium text-white">{t.name}</div>
                    <div className="text-[11px] text-slate-500">{t.status} · {t.billingStatus}</div>
                  </td>
                  <td className="py-2 text-[12px]">{t.owner?.email ?? "—"}</td>
                  <td className="py-2">
                    <select
                      value={t.plan}
                      disabled={busy === t.id}
                      onChange={(e) => setPlan(t.id, e.target.value)}
                      className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                    >
                      {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </td>
                  <td className="py-2">
                    <button
                      onClick={() => impersonate(t.id, t.name)}
                      disabled={busy === t.id}
                      className="rounded-md border border-blue-500/40 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-300 hover:bg-blue-500/20 disabled:opacity-50"
                    >
                      Impersonate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="text-2xl font-bold text-white">{value}</div>
      <div className="text-xs text-slate-400">{label}</div>
    </div>
  );
}
