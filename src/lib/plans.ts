/** Client-safe subscription plan catalog + trial length. */

export const TRIAL_DAYS = 7;

export type ActivatablePlan = "STARTER" | "GROWTH" | "SCALE";

/**
 * Public plan catalog. Rendered on the homepage and in the in-app upgrade
 * modal, so this copy is customer-facing and has to be defensible.
 *
 * The copy here stays within what the product does: a connected Google
 * Business Profile, response suggestions the business reviews and publishes,
 * feedback invitations, and location reporting. We do not claim review
 * generation, rating guarantees, autopilot publishing, or SSO.
 *
 * Response drafting currently uses the deterministic composer by default
 * (`registerReplyProducer` has no caller), so "AI replies" is qualified as
 * AI-assisted where a provider is enabled. Nothing is published without the
 * user's publish action (`googleReplyPublish.service.ts`).
 */
export const SUBSCRIPTION_PLANS: Array<{
  id: ActivatablePlan;
  name: string;
  priceLabel: string;
  /** Monthly price in INR. There is no annual billing implementation. */
  priceMonthly: number;
  blurb: string;
  features: string[];
  popular?: boolean;
}> = [
  {
    id: "STARTER",
    name: "Free",
    priceLabel: "Free",
    priceMonthly: 0,
    blurb: "Get started with one Google Business profile.",
    features: [
      "1 Google Business profile connection",
      "10 AI-assisted reply drafts / month",
      "1 QR code",
      "Up to 2 social connections",
    ],
  },
  {
    id: "GROWTH",
    name: "Growth",
    priceLabel: "₹599/mo",
    priceMonthly: 599,
    blurb: "For businesses managing customer feedback every week.",
    features: [
      "1 Google Business profile connection",
      "50 AI-assisted reply drafts / month",
      "2 QR codes",
      "Up to 5 social connections",
    ],
    popular: true,
  },
  {
    id: "SCALE",
    name: "Scale",
    priceLabel: "₹1,499/mo",
    priceMonthly: 1499,
    blurb: "For multi-location brands and agencies.",
    features: [
      "4 Google Business profile connections",
      "Unlimited AI-assisted reply drafts",
      "Unlimited QR codes",
      "All social connections",
    ],
  },
];

/**
 * Managed offer. Not a self-serve TenantPlan: enrolment is a form, and the
 * workspace is not switched onto this plan automatically.
 */
export const BUSINESS_GROWTH_PLAN = {
  name: "Business Growth Plan",
  tag: "For multi-location brands",
  description: "Up to four locations with no caps on response drafts or QR codes.",
  priceMonthly: 1499,
  features: [
    "4 Google Business profile connections",
    "Unlimited AI-assisted reply drafts",
    "Unlimited QR codes",
    "All social connections",
    "Custom website",
    "GMB profile creation and optimisation",
  ],
  note: "Terms and conditions apply.",
} as const;

/** All plan identifiers, including the ones not directly self-activatable. */
export type PlanId = "TRIAL" | "STARTER" | "GROWTH" | "SCALE" | "ENTERPRISE";

/** Per-plan usage caps. `null` means unlimited. */
export interface PlanLimits {
  locations: number | null;
  teamMembers: number | null;
  aiRepliesPerMonth: number | null;
  campaignsPerMonth: number | null;
  qrCodes: number | null;
  /** Max social links on one business profile. */
  socialConnections: number | null;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  TRIAL: { locations: 1, teamMembers: 3, aiRepliesPerMonth: 50, campaignsPerMonth: 2, qrCodes: 2, socialConnections: 5 },
  STARTER: { locations: 1, teamMembers: 2, aiRepliesPerMonth: 10, campaignsPerMonth: 1, qrCodes: 1, socialConnections: 2 },
  GROWTH: { locations: 1, teamMembers: 10, aiRepliesPerMonth: 50, campaignsPerMonth: null, qrCodes: 2, socialConnections: 5 },
  SCALE: { locations: 4, teamMembers: null, aiRepliesPerMonth: null, campaignsPerMonth: null, qrCodes: null, socialConnections: null },
  ENTERPRISE: { locations: null, teamMembers: null, aiRepliesPerMonth: null, campaignsPerMonth: null, qrCodes: null, socialConnections: null },
};
/** Customer-facing plan names. STARTER is sold as "Free". */
export const PLAN_NAMES: Record<PlanId, string> = {
  TRIAL: "Trial",
  STARTER: "Free",
  GROWTH: "Growth",
  SCALE: "Scale",
  ENTERPRISE: "Enterprise",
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
  locations: "Google Business profiles",
  teamMembers: "Team members",
  // Label only. The `aiRepliesPerMonth` key is left alone so no server-side
  // metering breaks; what the user reads is "reply drafts", which is what the
  // deterministic composer actually produces.
  aiRepliesPerMonth: "Reply drafts / month",
  campaignsPerMonth: "Campaigns / month",
  qrCodes: "QR codes",
  socialConnections: "Social connections",
};
