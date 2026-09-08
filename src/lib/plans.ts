/** Client-safe subscription plan catalog + trial length. */

export const TRIAL_DAYS = 7;

export type ActivatablePlan = "STARTER" | "GROWTH" | "SCALE";

/**
 * Public plan catalog. Rendered on the homepage and in the in-app upgrade
 * modal, so this copy is customer-facing and has to be defensible.
 *
 * Three claims were corrected here rather than only on the pages that show
 * them, because the string lives in this file:
 *
 * - "AI replies" → "reply drafts". The live producer is
 *   `composeDeterministicReply`; `registerReplyProducer` is never called, so
 *   drafts come from the tenant's configured tone and phrasing rules.
 * - "AI that runs reviews on autopilot". `AUTO_SEND` only marks a draft
 *   APPROVED — nothing dispatches approved drafts to Google, so no reply is
 *   ever published without a person.
 * - "SSO-ready workspace". There is no SAML or IdP code in the repo.
 */
export const SUBSCRIPTION_PLANS: Array<{
  id: ActivatablePlan;
  name: string;
  priceLabel: string;
  blurb: string;
  features: string[];
  popular?: boolean;
}> = [
  {
    id: "STARTER",
    name: "Starter",
    priceLabel: "Free",
    blurb: "Stay on top of one location’s reviews.",
    features: [
      "1 Google Business location",
      "50 reply drafts / month",
      "Basic sentiment analytics",
      "Email support",
    ],
  },
  {
    id: "GROWTH",
    name: "Growth",
    priceLabel: "₹4,999/mo",
    blurb: "For teams answering reviews every day.",
    features: [
      "Up to 5 locations",
      "Unlimited reply drafts",
      "Advanced sentiment analysis",
      "Priority chat support",
    ],
    popular: true,
  },
  {
    id: "SCALE",
    name: "Scale",
    priceLabel: "Custom",
    blurb: "For multi-location brands and agencies.",
    features: [
      "Unlimited locations",
      "Custom reply voice and content rules",
      "Role-based access with audit logs",
      "Dedicated success manager",
    ],
  },
];

/** All plan identifiers, including the ones not directly self-activatable. */
export type PlanId = "TRIAL" | "STARTER" | "GROWTH" | "SCALE" | "ENTERPRISE";

/** Per-plan usage caps. `null` means unlimited. */
export interface PlanLimits {
  locations: number | null;
  teamMembers: number | null;
  aiRepliesPerMonth: number | null;
  campaignsPerMonth: number | null;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  TRIAL: { locations: 1, teamMembers: 3, aiRepliesPerMonth: 50, campaignsPerMonth: 2 },
  STARTER: { locations: 1, teamMembers: 2, aiRepliesPerMonth: 50, campaignsPerMonth: 1 },
  GROWTH: { locations: 5, teamMembers: 10, aiRepliesPerMonth: null, campaignsPerMonth: null },
  SCALE: { locations: null, teamMembers: null, aiRepliesPerMonth: null, campaignsPerMonth: null },
  ENTERPRISE: { locations: null, teamMembers: null, aiRepliesPerMonth: null, campaignsPerMonth: null },
};

/** Ordering for upgrade/downgrade comparisons. */
export const PLAN_RANK: Record<PlanId, number> = {
  TRIAL: 0,
  STARTER: 1,
  GROWTH: 2,
  SCALE: 3,
  ENTERPRISE: 4,
};

/** Human labels for limit rows in the UI. */
export const LIMIT_LABELS: Record<keyof PlanLimits, string> = {
  locations: "Business locations",
  teamMembers: "Team members",
  // Label only. The `aiRepliesPerMonth` key is left alone so no server-side
  // metering breaks; what the user reads is "reply drafts", which is what the
  // deterministic composer actually produces.
  aiRepliesPerMonth: "Reply drafts / month",
  campaignsPerMonth: "Campaigns / month",
};
