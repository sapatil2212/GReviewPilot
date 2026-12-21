"use client";

/**
 * Plan usage helpers for dashboard pages.
 *
 * The server is the real gate (`subscriptionService.assertWithinLimit` at
 * every create seam). These helpers only let a page show usage, disable a
 * create button at the limit and point to an upgrade, so users find out
 * before they fill in a form. If the summary can't be loaded (e.g. a role
 * without access), nothing is blocked client-side and the server still
 * enforces the limit.
 */

import Link from "next/link";
import { Lock, Sparkles } from "lucide-react";
import { useApi } from "@/lib/api/useApi";
import { subscriptionApi, type SubscriptionResource } from "@/lib/api/subscription";
import { PLAN_NAMES, type PlanLimits } from "@/lib/plans";

export type PlanResource = keyof PlanLimits;

export interface PlanUsage {
  loading: boolean;
  planName: string | null;
  /** Usage row for one metered resource, or null when unknown. */
  get: (key: PlanResource) => SubscriptionResource | null;
  /** True only when the summary loaded and the resource is at its cap. */
  atLimit: (key: PlanResource) => boolean;
  limitOf: (key: PlanResource) => number | null | undefined;
  refresh: () => Promise<void>;
}

export function usePlanUsage(): PlanUsage {
  const q = useApi(() => subscriptionApi.get(), []);
  const s = q.data;
  const get = (key: PlanResource) => s?.resources.find((r) => r.key === key) ?? null;
  return {
    loading: q.loading,
    planName: s ? PLAN_NAMES[s.plan] ?? s.plan : null,
    get,
    atLimit: (key) => Boolean(get(key)?.atLimit),
    limitOf: (key) => (s ? s.limits[key] : undefined),
    refresh: q.refresh,
  };
}

/**
 * One-line usage strip. Shows "1 of 2 QR codes used · Free plan" normally,
 * and an upgrade prompt once the cap is reached. Renders nothing for
 * unlimited resources or while loading.
 */
export function PlanLimitNotice({
  usage,
  resource,
  noun,
  className = "",
}: {
  usage: PlanUsage;
  resource: PlanResource;
  /** Plural noun, e.g. "QR codes". */
  noun: string;
  className?: string;
}) {
  const r = usage.get(resource);
  if (!r || r.limit === null) return null;
  const plan = usage.planName ?? "current";

  if (r.atLimit) {
    return (
      <div
        className={
          "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900 " +
          className
        }
      >
        <span className="flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          You&apos;ve used {Math.min(r.used, r.limit)} of {r.limit} {noun} on the {plan} plan. Upgrade to add more.
        </span>
        <UpgradeLink />
      </div>
    );
  }

  return (
    <div className={"text-[11px] text-slate-500 " + className}>
      <b className="text-slate-700">{r.used}</b> of {r.limit} {noun} used · {plan} plan
    </div>
  );
}

export function UpgradeLink({ label = "Upgrade" }: { label?: string }) {
  return (
    <Link
      href="/dashboard/subscription"
      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
    >
      <Sparkles className="h-3 w-3" />
      {label}
    </Link>
  );
}
