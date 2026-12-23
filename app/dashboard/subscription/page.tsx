"use client";

/**
 * /dashboard/subscription — plan, usage, and self-serve upgrade/downgrade.
 *
 * No payment is taken here (billing integration is out of scope); changing a
 * plan updates limits immediately and sets a 30-day renewal window.
 */

import { useState } from "react";
import { Check, Loader2, RefreshCw, Zap } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { useApi } from "@/lib/api/useApi";
import { subscriptionApi } from "@/lib/api/subscription";
import { LIMIT_LABELS, PLAN_LIMITS, PLAN_NAMES, PLAN_RANK, type PlanId } from "@/lib/plans";
import { ApiClientError } from "@/lib/fetcher";

type ChangeablePlan = "STARTER" | "GROWTH" | "SCALE" | "ENTERPRISE";

const PLAN_CARDS: Array<{ id: ChangeablePlan; name: string; price: string; blurb: string }> = [
  { id: "STARTER", name: "Free", price: "Free", blurb: "One Google profile, the essentials." },
  { id: "GROWTH", name: "Growth", price: "₹699/mo", blurb: "150 AI replies, 2 QR codes." },
  { id: "SCALE", name: "Scale", price: "₹1,499/mo", blurb: "4 Google profiles, unlimited AI & QR." },
  { id: "ENTERPRISE", name: "Enterprise", price: "Contact us", blurb: "Custom AI voice, SSO, SLA." },
];

export default function SubscriptionPage() {
  const summary = useApi(() => subscriptionApi.get(), []);
  const [busy, setBusy] = useState<string | null>(null);

  async function changePlan(plan: ChangeablePlan) {
    setBusy(plan);
    try {
      await subscriptionApi.changePlan(plan);
      await summary.refresh();
      toast.success(`Switched to the ${PLAN_NAMES[plan]} plan`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not change plan");
    } finally {
      setBusy(null);
    }
  }

  async function renew() {
    setBusy("renew");
    try {
      await subscriptionApi.renew();
      await summary.refresh();
      toast.success("Subscription renewed");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Renewal failed");
    } finally {
      setBusy(null);
    }
  }

  const s = summary.data;
  const currentPlan = (s?.plan ?? "TRIAL") as PlanId;

  return (
    <>
      <PageHeader
        title="Subscription"
        description="Your plan, usage, and limits. Upgrade or downgrade anytime."
        breadcrumbs={[{ label: "Subscription" }]}
        actions={
          <button
            onClick={renew}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {busy === "renew" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Renew
          </button>
        }
      />

      {summary.loading || !s ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading…</div>
      ) : (
        <div className="space-y-4">
          {/* Current plan + usage */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-blue-500" />
                  <span className="text-lg font-bold text-slate-900">{PLAN_NAMES[s.plan] ?? s.plan} plan</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{s.billingStatus}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {s.subscriptionEndAt ? `Renews ${new Date(s.subscriptionEndAt).toLocaleDateString()}` : s.trialEndsAt ? `Trial ends ${new Date(s.trialEndsAt).toLocaleDateString()}` : "No active billing period"}
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {s.resources.map((r) => {
                const pct = r.limit === null ? 0 : Math.min(100, Math.round((r.used / Math.max(1, r.limit)) * 100));
                return (
                  <div key={r.key}>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-medium text-slate-700">{LIMIT_LABELS[r.key]}</span>
                      <span className={"text-slate-500 " + (r.atLimit ? "font-semibold text-rose-600" : "")}>
                        {r.used}{r.limit === null ? " / ∞" : ` / ${r.limit}`}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className={"h-1.5 rounded-full " + (r.limit === null ? "bg-emerald-400" : r.atLimit ? "bg-rose-500" : pct > 80 ? "bg-amber-500" : "bg-blue-500")}
                        style={{ width: r.limit === null ? "100%" : `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Plan options */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PLAN_CARDS.map((p) => {
              const isCurrent = p.id === currentPlan;
              const limits = PLAN_LIMITS[p.id];
              const direction = PLAN_RANK[p.id] > PLAN_RANK[currentPlan] ? "Upgrade" : "Switch";
              return (
                <div key={p.id} className={"rounded-2xl border bg-white p-4 " + (isCurrent ? "border-blue-500 ring-1 ring-blue-200" : "border-slate-200")}>
                  <div className="text-sm font-bold text-slate-900">{p.name}</div>
                  <div className="mt-0.5 text-lg font-bold text-blue-600">{p.price}</div>
                  <p className="mt-1 text-[11px] text-slate-500">{p.blurb}</p>
                  <ul className="mt-3 space-y-1 text-[11px] text-slate-600">
                    {(Object.keys(limits) as Array<keyof typeof limits>).map((k) => (
                      <li key={k} className="flex items-center gap-1.5">
                        <Check className="h-3 w-3 text-emerald-500" />
                        {limits[k] === null ? "Unlimited" : limits[k]} {LIMIT_LABELS[k].toLowerCase()}
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={() => changePlan(p.id)}
                    disabled={isCurrent || busy !== null}
                    className={
                      "mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60 " +
                      (isCurrent ? "bg-slate-100 text-slate-500" : "bg-blue-600 text-white hover:bg-blue-700")
                    }
                  >
                    {busy === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    {isCurrent ? "Current plan" : direction}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400">
            Plan changes take effect immediately. Payment collection isn&apos;t enabled in this workspace.
          </p>
        </div>
      )}
    </>
  );
}
