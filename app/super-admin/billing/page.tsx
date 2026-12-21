"use client";

/**
 * /super-admin/billing — real-time revenue telemetry, manual payment collection
 * & plan activation, plan validity extensions, and payment ledger.
 */

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarPlus,
  CreditCard,
  IndianRupee,
  LogIn,
  RefreshCw,
  Search,
  Clock,
  Receipt,
  TrendingUp,
} from "lucide-react";
import { apiFetch } from "@/lib/fetcher";
import { useApi } from "@/lib/api/useApi";
import {
  CollectPaymentModal,
  ExtendPlanModal,
  type PlanModalTenant,
} from "@/components/super-admin/plan-modals";

interface PaymentLedgerRow {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  plan: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  referenceNumber?: string | null;
  durationDays: number;
  notes?: string | null;
  collectedByEmail: string;
  collectedAt: string;
  periodStart: string;
  periodEnd: string;
}

interface Revenue {
  mrr: number;
  arr: number;
  currency: string;
  newThisMonth: number;
  totalCollectedManual: number;
  collectedThisMonth: number;
  manualPaymentsCount: number;
  expiringSoonCount: number;
  recentPayments: PaymentLedgerRow[];
  counts: { total: number; active: number; trial: number; suspended: number; cancelled: number };
  byPlan: Array<{ plan: string; count: number; price: number; mrr: number }>;
}

interface TenantRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  status: string;
  billingStatus: string;
  subscriptionStartAt: string | null;
  subscriptionEndAt: string | null;
  trialEndsAt: string | null;
  manualPaymentsCount: number;
  owner: { name: string; email: string } | null;
}

const PLANS = ["TRIAL", "STARTER", "GROWTH", "SCALE", "ENTERPRISE"];

export default function SuperAdminBillingPage() {
  const revenue = useApi(() => apiFetch<Revenue>("/api/super-admin/revenue").then((r) => r.data), []);
  const tenants = useApi(
    () => apiFetch<{ items: TenantRow[] }>("/api/super-admin/tenants?limit=100").then((r) => r.data),
    [],
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [paymentTarget, setPaymentTarget] = useState<PlanModalTenant | null>(null);
  const [extendTarget, setExtendTarget] = useState<PlanModalTenant | null>(null);

  const refreshAll = async () => {
    await Promise.all([tenants.refresh(), revenue.refresh()]);
  };

  async function setPlanQuick(id: string, plan: string) {
    setBusy(id);
    try {
      await apiFetch(`/api/super-admin/tenants/${id}/plan`, {
        method: "POST",
        body: JSON.stringify({ plan }),
      });
      await refreshAll();
      toast.success(`Plan set to ${plan}`);
    } catch {
      toast.error("Could not change plan");
    } finally {
      setBusy(null);
    }
  }

  async function impersonate(id: string, name: string) {
    setBusy(id);
    try {
      await apiFetch("/api/super-admin/impersonate", {
        method: "POST",
        body: JSON.stringify({ tenantId: id }),
      });
      toast.success(`Impersonating ${name} — redirecting…`);
      window.location.assign("/dashboard");
    } catch {
      toast.error("Could not start impersonation");
      setBusy(null);
    }
  }

  const filteredTenants = useMemo(() => {
    const items = tenants.data?.items ?? [];
    return items.filter((t) => {
      if (planFilter && t.plan !== planFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q) ||
          (t.owner?.email.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [tenants.data, search, planFilter]);

  const r = revenue.data;
  const fmt = (n: number, curr = r?.currency ?? "INR") =>
    `${curr === "INR" ? "₹" : curr === "USD" ? "$" : `${curr} `}${n.toLocaleString()}`;

  const expiryLabel = (t: TenantRow) => {
    const raw = t.plan === "TRIAL" ? t.trialEndsAt : t.subscriptionEndAt ?? t.trialEndsAt;
    if (!raw) return { text: "No expiry set", tone: "text-slate-500" };
    const d = new Date(raw);
    const days = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
    if (days < 0) return { text: `Expired ${Math.abs(days)}d ago (${d.toLocaleDateString()})`, tone: "text-rose-400" };
    if (days <= 7) return { text: `${days}d left (${d.toLocaleDateString()})`, tone: "text-amber-300" };
    return { text: d.toLocaleDateString(), tone: "text-slate-300" };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-emerald-400" />
            <span>Revenue, Manual Payments &amp; Plans</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Collect manual payments, activate plans, extend subscription validity, and monitor MRR/ARR.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshAll()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 self-start sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${revenue.loading || tenants.loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Active MRR"
          value={r ? fmt(r.mrr) : "—"}
          sub={r ? `ARR: ${fmt(r.arr)}` : undefined}
          icon={TrendingUp}
          accent="text-blue-400"
        />
        <Kpi
          label="Manual Payments Collected"
          value={r ? fmt(r.totalCollectedManual) : "—"}
          sub={r ? `${r.manualPaymentsCount} receipts (${fmt(r.collectedThisMonth)} this month)` : undefined}
          icon={IndianRupee}
          accent="text-emerald-400"
        />
        <Kpi
          label="Active Workspaces"
          value={r ? String(r.counts.active) : "—"}
          sub={r ? `${r.counts.trial} trial · +${r.newThisMonth} new this mo` : undefined}
          icon={CreditCard}
          accent="text-indigo-400"
        />
        <Kpi
          label="Expiring Within 7 Days"
          value={r ? String(r.expiringSoonCount) : "—"}
          sub={r ? `${r.counts.suspended} suspended` : undefined}
          icon={Clock}
          accent="text-amber-400"
        />
      </div>

      {/* Plan Distribution */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg">
        <h2 className="mb-3 text-sm font-semibold text-white">Plan Distribution</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-left text-slate-400 uppercase text-[10.5px]">
                <th className="py-2 font-semibold">Plan</th>
                <th className="py-2 font-semibold">Workspaces</th>
                <th className="py-2 font-semibold">Monthly Price</th>
                <th className="py-2 font-semibold">Active MRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {r?.byPlan.map((p) => (
                <tr key={p.plan} className="text-slate-300">
                  <td className="py-2.5 font-semibold text-white">{p.plan}</td>
                  <td className="py-2.5">{p.count}</td>
                  <td className="py-2.5">{fmt(p.price)}</td>
                  <td className="py-2.5 font-semibold text-emerald-400">{fmt(p.mrr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Workspace Subscriptions Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">Workspace Subscriptions &amp; Manual Activation</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter workspace or owner..."
                className="rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Plans</option>
              {PLANS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-left text-slate-400 uppercase text-[10.5px]">
                <th className="py-2.5 pr-4 font-semibold">Workspace</th>
                <th className="py-2.5 pr-4 font-semibold">Owner</th>
                <th className="py-2.5 pr-4 font-semibold">Quick Plan</th>
                <th className="py-2.5 pr-4 font-semibold">Valid Until</th>
                <th className="py-2.5 text-right font-semibold">Manual Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filteredTenants.map((t) => {
                const exp = expiryLabel(t);
                return (
                  <tr key={t.id} className="text-slate-300 hover:bg-slate-800/30 transition">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-white">{t.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.status} · {t.billingStatus}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-[11.5px]">{t.owner?.email ?? "—"}</td>
                    <td className="py-3 pr-4">
                      <select
                        value={t.plan}
                        disabled={busy === t.id}
                        onChange={(e) => void setPlanQuick(t.id, e.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                      >
                        {PLANS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </td>
                    <td className={`py-3 pr-4 text-[11.5px] font-medium ${exp.tone}`}>
                      {exp.text}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentTarget({
                              id: t.id,
                              name: t.name,
                              plan: t.plan,
                              status: t.status,
                              subscriptionEndAt: t.subscriptionEndAt,
                              trialEndsAt: t.trialEndsAt,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <CreditCard className="h-3 w-3" />
                          <span>Collect Payment</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExtendTarget({
                              id: t.id,
                              name: t.name,
                              plan: t.plan,
                              subscriptionEndAt: t.subscriptionEndAt,
                              trialEndsAt: t.trialEndsAt,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] font-semibold text-blue-300 hover:bg-blue-500/20"
                        >
                          <CalendarPlus className="h-3 w-3" />
                          <span>Extend</span>
                        </button>

                        {t.slug !== "system-admin" && (
                          <button
                            type="button"
                            onClick={() => void impersonate(t.id, t.name)}
                            disabled={busy === t.id}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-slate-700 disabled:opacity-50"
                          >
                            <LogIn className="h-3 w-3" />
                            <span>Impersonate</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredTenants.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No matching workspaces.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Manual Payments Ledger */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg space-y-3">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">Manual Payment Receipts Ledger</h2>
        </div>

        {(r?.recentPayments.length ?? 0) === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-500">
            No manual payments collected yet. Use &ldquo;Collect Payment&rdquo; on any workspace above to record a payment and activate its plan.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-left text-slate-400 uppercase text-[10.5px]">
                  <th className="py-2 pr-4 font-semibold">Date</th>
                  <th className="py-2 pr-4 font-semibold">Workspace</th>
                  <th className="py-2 pr-4 font-semibold">Plan &amp; Duration</th>
                  <th className="py-2 pr-4 font-semibold">Amount</th>
                  <th className="py-2 pr-4 font-semibold">Method / Ref</th>
                  <th className="py-2 font-semibold">Collected By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {r?.recentPayments.map((p) => (
                  <tr key={p.id} className="text-slate-300">
                    <td className="py-2.5 pr-4 whitespace-nowrap text-[11px] text-slate-400">
                      {new Date(p.collectedAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="font-semibold text-white">{p.tenantName}</div>
                      <div className="text-[10.5px] text-slate-500">
                        Valid until {new Date(p.periodEnd).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                        {p.plan}
                      </span>
                      <span className="ml-1.5 text-[11px] text-slate-400">{p.durationDays}d</span>
                    </td>
                    <td className="py-2.5 pr-4 font-bold text-emerald-400">
                      {fmt(p.amount, p.currency)}
                    </td>
                    <td className="py-2.5 pr-4 text-[11px]">
                      <div className="text-slate-200">{p.paymentMethod}</div>
                      {p.referenceNumber && (
                        <div className="font-mono text-slate-500">{p.referenceNumber}</div>
                      )}
                    </td>
                    <td className="py-2.5 text-[11px] text-slate-400">
                      <div>{p.collectedByEmail}</div>
                      {p.notes && <div className="text-slate-500 truncate max-w-xs">{p.notes}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {paymentTarget && (
        <CollectPaymentModal
          tenant={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onSuccess={() => void refreshAll()}
        />
      )}

      {extendTarget && (
        <ExtendPlanModal
          tenant={extendTarget}
          onClose={() => setExtendTarget(null)}
          onSuccess={() => void refreshAll()}
        />
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">{label}</span>
        <Icon className={`h-4 w-4 ${accent}`} />
      </div>
      <div className="mt-2 text-2xl font-bold text-white">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}
