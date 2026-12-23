"use client";

import { useState } from "react";
import { CalendarPlus, CreditCard, Loader2, X } from "lucide-react";
import { toast } from "sonner";

export interface PlanModalTenant {
  id: string;
  name: string;
  plan: string;
  status?: string;
  subscriptionEndAt?: string | null;
  trialEndsAt?: string | null;
}

const PLAN_OPTIONS = [
  { id: "STARTER", label: "STARTER (Free)", defaultPrice: 0 },
  { id: "GROWTH", label: "GROWTH", defaultPrice: 699 },
  { id: "SCALE", label: "SCALE", defaultPrice: 1499 },
  { id: "ENTERPRISE", label: "ENTERPRISE", defaultPrice: 49999 },
] as const;

const PAYMENT_METHODS = [
  { id: "UPI", label: "UPI" },
  { id: "BANK_TRANSFER", label: "Bank Transfer (NEFT/IMPS/RTGS)" },
  { id: "CASH", label: "Cash" },
  { id: "CARD", label: "Card / POS" },
  { id: "CHEQUE", label: "Cheque" },
  { id: "MANUAL_ADJUSTMENT", label: "Manual Adjustment / Comp" },
] as const;

export function CollectPaymentModal({
  tenant,
  onClose,
  onSuccess,
}: {
  tenant: PlanModalTenant;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const initialPlan = tenant.plan === "TRIAL" ? "GROWTH" : tenant.plan;
  const initialPrice =
    PLAN_OPTIONS.find((p) => p.id === initialPlan)?.defaultPrice ?? 699;

  const [plan, setPlan] = useState<string>(initialPlan);
  const [amount, setAmount] = useState<string>(String(initialPrice));
  const [currency, setCurrency] = useState<string>("INR");
  const [durationDays, setDurationDays] = useState<string>("30");
  const [paymentMethod, setPaymentMethod] = useState<string>("UPI");
  const [referenceNumber, setReferenceNumber] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [extendFromCurrent, setExtendFromCurrent] = useState<boolean>(true);
  const [activateWorkspace, setActivateWorkspace] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const handlePlanChange = (nextPlan: string) => {
    setPlan(nextPlan);
    const match = PLAN_OPTIONS.find((p) => p.id === nextPlan);
    if (match) {
      const days = Math.max(1, Number(durationDays) || 30);
      const months = Math.max(1, Math.round(days / 30));
      setAmount(String(match.defaultPrice * months));
    }
  };

  const handleDurationPreset = (days: number) => {
    setDurationDays(String(days));
    const match = PLAN_OPTIONS.find((p) => p.id === plan);
    if (match) {
      const months = Math.max(1, Math.round(days / 30));
      setAmount(String(match.defaultPrice * months));
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    const numDays = parseInt(durationDays, 10);
    if (Number.isNaN(numAmount) || numAmount < 0) {
      toast.error("Enter a valid payment amount");
      return;
    }
    if (Number.isNaN(numDays) || numDays < 1) {
      toast.error("Duration must be at least 1 day");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenant.id}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          amount: numAmount,
          currency,
          paymentMethod,
          referenceNumber: referenceNumber.trim() || undefined,
          durationDays: numDays,
          notes: notes.trim() || undefined,
          extendFromCurrent,
          activateWorkspace,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to activate plan");
      }
      toast.success(json.message || "Manual payment recorded & plan activated");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not collect payment");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400">
              <CreditCard className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Collect Payment &amp; Activate Plan</h3>
              <p className="text-[11px] text-slate-400">
                Workspace: <strong className="text-slate-200">{tenant.name}</strong> (Current: {tenant.plan})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Plan to Activate *</label>
              <select
                value={plan}
                onChange={(e) => handlePlanChange(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                {PLAN_OPTIONS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} — ₹{p.defaultPrice}/mo
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Payment Method *</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Collected Amount *</label>
              <div className="flex gap-2">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-20 rounded-xl border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Duration (Days) *</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                required
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  { d: 30, label: "30d" },
                  { d: 90, label: "90d" },
                  { d: 180, label: "6m" },
                  { d: 365, label: "1y" },
                ].map((preset) => (
                  <button
                    key={preset.d}
                    type="button"
                    onClick={() => handleDurationPreset(preset.d)}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold border transition ${
                      Number(durationDays) === preset.d
                        ? "border-blue-500 bg-blue-500/20 text-blue-300"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-300 mb-1">
              Transaction / UTR / Receipt Reference
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. UTR-4281990123 or INV-2026-004"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-300 mb-1">Internal Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment or billing notes..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={extendFromCurrent}
                onChange={(e) => setExtendFromCurrent(e.target.checked)}
                className="rounded border-slate-700"
              />
              <span>Stack duration onto current active subscription end date (if unexpired)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={activateWorkspace}
                onChange={(e) => setActivateWorkspace(e.target.checked)}
                className="rounded border-slate-700"
              />
              <span>Set workspace status to ACTIVE immediately</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Record Payment &amp; Activate</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ExtendPlanModal({
  tenant,
  onClose,
  onSuccess,
}: {
  tenant: PlanModalTenant;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [mode, setMode] = useState<"days" | "date">("days");
  const [extendDays, setExtendDays] = useState<string>("30");
  const [newEndDate, setNewEndDate] = useState<string>("");
  const [target, setTarget] = useState<"auto" | "subscription" | "trial">("auto");
  const [reason, setReason] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);

  const currentEnd =
    tenant.plan === "TRIAL"
      ? tenant.trialEndsAt
      : tenant.subscriptionEndAt ?? tenant.trialEndsAt;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "days" && (!extendDays || parseInt(extendDays, 10) < 1)) {
      toast.error("Enter valid number of days to extend");
      return;
    }
    if (mode === "date" && !newEndDate) {
      toast.error("Select a new end date");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/super-admin/tenants/${tenant.id}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(mode === "days" ? { extendDays: parseInt(extendDays, 10) } : { newEndDate }),
          target,
          reason: reason.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to extend plan");
      }
      toast.success(json.message || "Workspace plan extended");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not extend plan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-blue-500/15 p-2 text-blue-400">
              <CalendarPlus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Extend Plan Validity</h3>
              <p className="text-[11px] text-slate-400">
                <strong className="text-slate-200">{tenant.name}</strong> · {tenant.plan}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-4 text-xs">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
            Current end date:{" "}
            <strong className="text-slate-200">
              {currentEnd ? new Date(currentEnd).toLocaleDateString() : "Not set (starts from today)"}
            </strong>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setMode("days")}
              className={`rounded-lg py-1.5 font-semibold transition ${
                mode === "days" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Add Days
            </button>
            <button
              type="button"
              onClick={() => setMode("date")}
              className={`rounded-lg py-1.5 font-semibold transition ${
                mode === "date" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Exact End Date
            </button>
          </div>

          {mode === "days" ? (
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Extend By (Days)</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={extendDays}
                onChange={(e) => setExtendDays(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                required
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[7, 15, 30, 60, 90, 365].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setExtendDays(String(d))}
                    className={`rounded-md px-2.5 py-1 text-[10.5px] font-semibold border transition ${
                      Number(extendDays) === d
                        ? "border-blue-500 bg-blue-500/20 text-blue-300"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    +{d}d
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label className="block font-semibold text-slate-300 mb-1">New Expiration Date</label>
              <input
                type="date"
                value={newEndDate}
                onChange={(e) => setNewEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-300 mb-1">Target Window</label>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value as "auto" | "subscription" | "trial")}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="auto">Auto (Trial if TRIAL plan, else Subscription)</option>
              <option value="subscription">Subscription End Date</option>
              <option value="trial">Trial End Date</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-300 mb-1">Reason (Optional)</label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Goodwill extension, delayed bank settlement"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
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
              <span>Extend Plan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
