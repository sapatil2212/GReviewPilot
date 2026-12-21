"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  CreditCard,
  CalendarPlus,
  LogIn,
  X,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import {
  CollectPaymentModal,
  ExtendPlanModal,
  type PlanModalTenant,
} from "@/components/super-admin/plan-modals";

interface TenantItem {
  id: string;
  name: string;
  slug: string;
  businessEmail: string | null;
  phone: string | null;
  website: string | null;
  industry: string | null;
  status: string;
  plan: string;
  billingStatus: string;
  trialEndsAt: string | null;
  subscriptionEndAt: string | null;
  createdAt: string;
  manualPaymentsCount: number;
  owner: {
    id: string;
    name: string;
    email: string;
    lastLoginAt: string | null;
  } | null;
  counts: {
    users: number;
    locations: number;
    reviews: number;
    googleAccounts: number;
  };
}

const PLANS = ["TRIAL", "STARTER", "GROWTH", "SCALE", "ENTERPRISE"] as const;
const STATUSES = ["ACTIVE", "TRIAL", "SUSPENDED", "CANCELLED", "DELETED"] as const;
const PLAN_PRICES: Record<string, number> = {
  TRIAL: 0,
  STARTER: 0,
  GROWTH: 599,
  SCALE: 1499,
  ENTERPRISE: 49999,
};

function TenantsPageContent() {
  const searchParams = useSearchParams();
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Modals
  const [showCreate, setShowCreate] = useState(false);
  const [editTenant, setEditTenant] = useState<TenantItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TenantItem | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<PlanModalTenant | null>(null);
  const [extendTarget, setExtendTarget] = useState<PlanModalTenant | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get("action") === "onboard") {
      setShowCreate(true);
    }
  }, [searchParams]);

  const fetchTenants = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        page: page.toString(),
        limit: "12",
        ...(search ? { search } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(planFilter ? { plan: planFilter } : {}),
      });

      const res = await fetch(`/api/super-admin/tenants?${query.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (json.success) {
        setTenants(json.data.items);
        setTotalPages(json.data.pagination.totalPages);
        setTotalCount(json.data.pagination.total);
      } else {
        toast.error(json.error?.message || "Failed to load workspaces");
      }
    } catch {
      toast.error("Failed to connect to super admin tenants API");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, planFilter]);

  useEffect(() => {
    void fetchTenants();
  }, [fetchTenants]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    void fetchTenants();
  };

  const handleStatusToggle = async (tenant: TenantItem) => {
    const nextStatus = tenant.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    setBusyId(tenant.id);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to update workspace status");
      }
      toast.success(`Workspace ${nextStatus.toLowerCase()} successfully`);
      void fetchTenants();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error updating workspace status");
    } finally {
      setBusyId(null);
    }
  };

  const handleImpersonate = async (tenant: TenantItem) => {
    setBusyId(tenant.id);
    try {
      const res = await fetch("/api/super-admin/impersonate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId: tenant.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Could not start impersonation");
      }
      toast.success(`Impersonating ${tenant.name} — redirecting…`);
      window.location.assign("/dashboard");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start impersonation");
      setBusyId(null);
    }
  };

  const formatExpiry = (t: TenantItem) => {
    const raw = t.plan === "TRIAL" ? t.trialEndsAt : t.subscriptionEndAt ?? t.trialEndsAt;
    if (!raw) return "No expiry";
    const d = new Date(raw);
    const daysLeft = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
    if (daysLeft < 0) return `Expired (${d.toLocaleDateString()})`;
    if (daysLeft <= 7) return `${daysLeft}d left (${d.toLocaleDateString()})`;
    return d.toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Building2 className="h-5 w-5 text-blue-400" />
            <span>Workspaces &amp; Onboarding</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {totalCount} total workspaces — onboard manually, collect payments, extend plans, or manage access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchTenants()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Onboard Workspace</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg flex flex-col md:flex-row items-center justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search workspace, slug, phone, or owner..."
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/60 pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </form>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-200 focus:outline-none"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-700/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-200 focus:outline-none"
          >
            <option value="">All Plans</option>
            {PLANS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Tenants Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <RefreshCw className="h-4 w-4 animate-spin text-blue-400" />
            <span>Fetching Workspaces...</span>
          </div>
        ) : tenants.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            No workspaces found matching filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="border-b border-slate-800 bg-slate-950/80 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Workspace</th>
                  <th className="px-5 py-3.5">Owner</th>
                  <th className="px-5 py-3.5">Plan &amp; Expiry</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Usage</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {tenants.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-800/30 transition">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-white text-sm">{t.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {t.slug}
                        {t.industry ? ` · ${t.industry}` : ""}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      {t.owner ? (
                        <div>
                          <div className="font-medium text-slate-200">{t.owner.name}</div>
                          <div className="text-[11px] text-slate-400">{t.owner.email}</div>
                        </div>
                      ) : (
                        <span className="text-slate-500 italic">No owner assigned</span>
                      )}
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 px-2 py-0.5 font-bold text-[10px]">
                          {t.plan}
                        </span>
                        <span className="text-[11px] text-slate-400">{t.billingStatus}</span>
                      </div>
                      <div className="mt-1 text-[10.5px] text-slate-500">
                        {formatExpiry(t)}
                        {t.manualPaymentsCount > 0 && (
                          <span className="ml-1.5 text-emerald-400">
                            · {t.manualPaymentsCount} manual pmt
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold text-[10px] ${
                          t.status === "ACTIVE"
                            ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                            : t.status === "TRIAL"
                            ? "bg-blue-500/15 text-blue-400 border border-blue-500/30"
                            : t.status === "SUSPENDED"
                            ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                            : "bg-slate-700/40 text-slate-400 border border-slate-600/30"
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="text-[11px] text-slate-400 space-y-0.5">
                        <div>{t.counts.users} users · {t.counts.locations} locs</div>
                        <div className="text-slate-500">{t.counts.reviews} reviews · {t.counts.googleAccounts} Google</div>
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-right">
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
                          title="Collect payment & activate plan"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <CreditCard className="h-3 w-3" />
                          <span>Pay / Plan</span>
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
                          title="Extend plan duration"
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-[11px] font-semibold text-blue-300 hover:bg-blue-500/20"
                        >
                          <CalendarPlus className="h-3 w-3" />
                          <span>Extend</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditTenant(t)}
                          title="Edit workspace"
                          className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>

                        {t.slug !== "system-admin" && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => void handleImpersonate(t)}
                              title="Impersonate owner"
                              className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-indigo-300 hover:bg-slate-700 disabled:opacity-50"
                            >
                              <LogIn className="h-3 w-3" />
                            </button>

                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => void handleStatusToggle(t)}
                              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                                t.status === "SUSPENDED"
                                  ? "bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30"
                                  : "bg-amber-600/15 text-amber-300 border border-amber-500/30 hover:bg-amber-600/25"
                              }`}
                            >
                              {t.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(t)}
                              title="Delete workspace"
                              className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="border-t border-slate-800 px-6 py-3 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400">
          <span>
            Page {page} of {totalPages} ({totalCount} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 disabled:opacity-40 hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 disabled:opacity-40 hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Onboard Workspace Modal */}
      {showCreate && (
        <OnboardWorkspaceModal
          onClose={() => setShowCreate(false)}
          onSuccess={() => void fetchTenants()}
        />
      )}

      {/* Edit Workspace Modal */}
      {editTenant && (
        <EditWorkspaceModal
          tenant={editTenant}
          onClose={() => setEditTenant(null)}
          onSuccess={() => void fetchTenants()}
        />
      )}

      {/* Delete Workspace Confirmation Modal */}
      {deleteTarget && (
        <DeleteWorkspaceModal
          tenant={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onSuccess={() => void fetchTenants()}
        />
      )}

      {/* Collect Payment & Activate Modal */}
      {paymentTarget && (
        <CollectPaymentModal
          tenant={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onSuccess={() => void fetchTenants()}
        />
      )}

      {/* Extend Plan Modal */}
      {extendTarget && (
        <ExtendPlanModal
          tenant={extendTarget}
          onClose={() => setExtendTarget(null)}
          onSuccess={() => void fetchTenants()}
        />
      )}
    </div>
  );
}

function OnboardWorkspaceModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [phone, setPhone] = useState("");
  const [plan, setPlan] = useState<string>("GROWTH");
  const [durationDays, setDurationDays] = useState("30");

  const [createOwner, setCreateOwner] = useState(true);
  const [ownerFirstName, setOwnerFirstName] = useState("");
  const [ownerLastName, setOwnerLastName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");

  const [collectPayment, setCollectPayment] = useState(true);
  const [amount, setAmount] = useState("599");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [saving, setSaving] = useState(false);

  const handlePlanSelect = (nextPlan: string) => {
    setPlan(nextPlan);
    setAmount(String(PLAN_PRICES[nextPlan] ?? 0));
    if (nextPlan === "TRIAL") {
      setDurationDays("7");
      setCollectPayment(false);
    } else if (durationDays === "7") {
      setDurationDays("30");
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Workspace name is required");
      return;
    }
    if (createOwner && (!ownerFirstName.trim() || !ownerLastName.trim() || !ownerEmail.trim() || ownerPassword.length < 8)) {
      toast.error("Complete owner details (password min 8 chars)");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/super-admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          industry: industry.trim() || undefined,
          website: website.trim() || undefined,
          phone: phone.trim() || undefined,
          plan,
          status: plan === "TRIAL" ? "TRIAL" : "ACTIVE",
          durationDays: parseInt(durationDays, 10) || 30,
          ...(createOwner
            ? {
                owner: {
                  firstName: ownerFirstName.trim(),
                  lastName: ownerLastName.trim(),
                  email: ownerEmail.trim(),
                  password: ownerPassword,
                  phone: phone.trim() || undefined,
                },
              }
            : {}),
          ...(collectPayment
            ? {
                manualPayment: {
                  amount: Number(amount) || 0,
                  currency: "INR",
                  paymentMethod,
                  referenceNumber: referenceNumber.trim() || undefined,
                },
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to onboard workspace");
      }
      toast.success("Workspace onboarded successfully");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not onboard workspace");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-blue-500/15 p-2 text-blue-400">
              <Plus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Onboard Workspace &amp; Owner</h3>
              <p className="text-[11px] text-slate-400">Manually create a workspace, owner account, and activate plan.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-5 text-xs">
          {/* Workspace Info */}
          <div className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              1. Workspace Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Business / Workspace Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Acme Dental Clinic"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Category / Industry</label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Dental & Medical Clinic"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Website</label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="acmedental.com"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Plan *</label>
                <select
                  value={plan}
                  onChange={(e) => handlePlanSelect(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  {PLANS.map((p) => (
                    <option key={p} value={p}>
                      {p} (₹{PLAN_PRICES[p]}/mo)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Initial Validity (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Owner Account */}
          <div className="border-t border-slate-800 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                2. Primary Owner Account
              </span>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createOwner}
                  onChange={(e) => setCreateOwner(e.target.checked)}
                />
                <span>Create owner login immediately</span>
              </label>
            </div>
            {createOwner && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">First Name *</label>
                  <input
                    type="text"
                    value={ownerFirstName}
                    onChange={(e) => setOwnerFirstName(e.target.value)}
                    placeholder="Rahul"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                    required={createOwner}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Last Name *</label>
                  <input
                    type="text"
                    value={ownerLastName}
                    onChange={(e) => setOwnerLastName(e.target.value)}
                    placeholder="Sharma"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                    required={createOwner}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Owner Email *</label>
                  <input
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@acmedental.com"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                    required={createOwner}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Password (min 8 chars) *</label>
                  <input
                    type="password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                    required={createOwner}
                    minLength={8}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Manual Payment */}
          <div className="border-t border-slate-800 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                3. Manual Payment Record (Optional)
              </span>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={collectPayment}
                  onChange={(e) => setCollectPayment(e.target.checked)}
                />
                <span>Record manual payment</span>
              </label>
            </div>
            {collectPayment && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Amount (INR)</label>
                  <input
                    type="number"
                    min={0}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="MANUAL_ADJUSTMENT">Manual Adjustment</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Reference / UTR</label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="UTR-12345"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Onboard Workspace</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditWorkspaceModal({
  tenant,
  onClose,
  onSuccess,
}: {
  tenant: TenantItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(tenant.name);
  const [slug, setSlug] = useState(tenant.slug);
  const [businessEmail, setBusinessEmail] = useState(tenant.businessEmail ?? "");
  const [phone, setPhone] = useState(tenant.phone ?? "");
  const [website, setWebsite] = useState(tenant.website ?? "");
  const [industry, setIndustry] = useState(tenant.industry ?? "");
  const [status, setStatus] = useState(tenant.status);
  const [plan, setPlan] = useState(tenant.plan);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          businessEmail: businessEmail.trim() || null,
          phone: phone.trim() || null,
          website: website.trim() || null,
          industry: industry.trim() || null,
          status,
          plan,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to update workspace");
      }
      toast.success("Workspace updated");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update workspace");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h3 className="text-sm font-bold text-white">Edit Workspace — {tenant.name}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Workspace Name *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Slug *</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Business Email</label>
              <input
                type="email"
                value={businessEmail}
                onChange={(e) => setBusinessEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Website</label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Category</label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Plan</label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              >
                {PLANS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 font-semibold text-white disabled:opacity-50">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DeleteWorkspaceModal({
  tenant,
  onClose,
  onSuccess,
}: {
  tenant: TenantItem;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [hardDelete, setHardDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenant.id}${hardDelete ? "?hard=true" : ""}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to delete workspace");
      }
      toast.success(json.message || "Workspace deleted");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete workspace");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4 text-xs">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-rose-500/15 p-2.5 text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Delete Workspace</h3>
            <p className="mt-1 text-slate-400">
              Delete <strong className="text-white">{tenant.name}</strong> ({tenant.counts.users} users, {tenant.counts.locations} locations)? All active sessions will be revoked immediately.
            </p>
          </div>
        </div>

        <label className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-rose-300 cursor-pointer">
          <input
            type="checkbox"
            checked={hardDelete}
            onChange={(e) => setHardDelete(e.target.checked)}
          />
          <span>Permanently erase from database (cannot be undone)</span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800">
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={confirmDelete}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{hardDelete ? "Permanently Delete" : "Soft Delete"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminTenantsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-xs text-slate-400">
          Loading workspaces…
        </div>
      }
    >
      <TenantsPageContent />
    </Suspense>
  );
}
