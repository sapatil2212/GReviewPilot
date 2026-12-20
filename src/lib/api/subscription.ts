/**
 * Typed client for subscription / plan management.
 */

import { apiFetch } from "@/lib/fetcher";
import type { PlanId, PlanLimits } from "@/lib/plans";

export interface SubscriptionResource {
  key: keyof PlanLimits;
  used: number;
  limit: number | null;
  remaining: number | null;
  exceeded: boolean;
  atLimit: boolean;
}

export interface SubscriptionSummary {
  plan: PlanId;
  billingStatus: string;
  trialEndsAt: string | null;
  subscriptionStartAt: string | null;
  subscriptionEndAt: string | null;
  currency: string;
  limits: PlanLimits;
  usage: Record<keyof PlanLimits, number>;
  resources: SubscriptionResource[];
}

const base = "/api/private/subscription";

export const subscriptionApi = {
  get: () => apiFetch<SubscriptionSummary>(base).then((r) => r.data),
  changePlan: (plan: "STARTER" | "GROWTH" | "SCALE" | "ENTERPRISE") =>
    apiFetch<SubscriptionSummary>(`${base}/change`, {
      method: "POST",
      body: JSON.stringify({ plan }),
    }).then((r) => r.data),
  renew: () => apiFetch<SubscriptionSummary>(`${base}/renew`, { method: "POST" }).then((r) => r.data),
};
