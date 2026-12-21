/**
 * Subscription service (no payment).
 *
 * Owns plan limits enforcement, usage metering, and self-serve plan changes.
 * Payment is out of scope — a plan change flips the workspace's plan fields and
 * sets a 30-day renewal window; a payment gateway would slot in at changePlan.
 */

import { AuditAction, NotificationLevel, NotificationType, TenantPlan } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { tenantRepository } from "@/server/repositories/tenant.repository";
import { auditRepository } from "@/server/repositories/audit.repository";
import { notificationService } from "@/server/services/notification.service";
import { sanitizeSocialLinks } from "@/lib/review-hub/social-platforms";
import { PLAN_LIMITS, PLAN_NAMES, PLAN_RANK, type PlanId, type PlanLimits } from "@/lib/plans";
import { ValidationError, NotFoundError } from "@/server/utils/errors";
import type { AuthContext } from "@/server/auth/requireSession";

type MeteredResource = keyof PlanLimits;

const RENEWAL_DAYS = 30;

function limitsFor(plan: string): PlanLimits {
  return PLAN_LIMITS[(plan as PlanId)] ?? PLAN_LIMITS.STARTER;
}

function startOfMonth(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

async function currentUsage(tenantId: string): Promise<Record<MeteredResource, number>> {
  const monthStart = startOfMonth();
  const [locations, teamMembers, aiReplies, campaigns, legacyQr, rvQr, rvHubQr, businesses] = await Promise.all([
    prisma.location.count({ where: { tenantId, deletedAt: null } }),
    prisma.user.count({ where: { tenantId, status: { not: "DELETED" } } }),
    prisma.aiReplyDraft.count({ where: { tenantId, createdAt: { gte: monthStart } } }),
    prisma.reviewCampaign.count({ where: { tenantId, createdAt: { gte: monthStart } } }),
    prisma.qrCode.count({ where: { tenantId } }),
    prisma.rvQrCode.count({ where: { tenantId, deletedAt: null } }),
    prisma.rvAllInOneQr.count({ where: { tenantId, deletedAt: null } }),
    prisma.rvBusiness.findMany({ where: { tenantId, deletedAt: null }, select: { socialLinks: true } }),
  ]);
  const socialConnections = businesses.reduce((m, b) => Math.max(m, sanitizeSocialLinks(b.socialLinks).length), 0);
  return {
    locations,
    teamMembers,
    aiRepliesPerMonth: aiReplies,
    campaignsPerMonth: campaigns,
    qrCodes: legacyQr + rvQr + rvHubQr,
    socialConnections,
  };
}

const RESOURCE_LABELS: Record<MeteredResource, string> = {
  locations: "Google Business profiles",
  teamMembers: "team members",
  aiRepliesPerMonth: "AI replies this month",
  campaignsPerMonth: "campaigns this month",
  qrCodes: "QR codes",
  socialConnections: "social connections",
};

export const subscriptionService = {
  async getSummary(ctx: AuthContext) {
    const tenant = await tenantRepository.findById(ctx.tenantId);
    if (!tenant) throw new NotFoundError("Workspace not found");
    const limits = limitsFor(tenant.plan);
    const usage = await currentUsage(ctx.tenantId);

    const resources = (Object.keys(limits) as MeteredResource[]).map((key) => {
      const limit = limits[key];
      const used = usage[key];
      return {
        key,
        used,
        limit,
        remaining: limit === null ? null : Math.max(0, limit - used),
        exceeded: limit !== null && used > limit,
        atLimit: limit !== null && used >= limit,
      };
    });

    return {
      plan: tenant.plan,
      billingStatus: tenant.billingStatus,
      trialEndsAt: tenant.trialEndsAt?.toISOString() ?? null,
      subscriptionStartAt: tenant.subscriptionStartAt?.toISOString() ?? null,
      subscriptionEndAt: tenant.subscriptionEndAt?.toISOString() ?? null,
      currency: tenant.currency,
      limits,
      usage,
      resources,
    };
  },

  /**
   * Throw if creating one more `resource` would exceed the plan limit.
   * Unlimited (null) always passes. Called at the create seam of metered
   * resources (locations, team, campaigns).
   */
  async assertWithinLimit(ctx: AuthContext, resource: MeteredResource): Promise<void> {
    const tenant = await tenantRepository.findById(ctx.tenantId);
    if (!tenant) return;
    const limit = limitsFor(tenant.plan)[resource];
    if (limit === null) return;

    const usage = await currentUsage(ctx.tenantId);
    if (usage[resource] >= limit) {
      // Best-effort alert so the owner knows why an action was blocked.
      void notificationService.emitToTenant({
        tenantId: ctx.tenantId,
        type: NotificationType.USAGE_LIMIT,
        level: NotificationLevel.WARNING,
        title: "Plan limit reached",
        body: `You've reached your ${RESOURCE_LABELS[resource]} limit (${limit}) on the ${PLAN_NAMES[tenant.plan as PlanId] ?? tenant.plan} plan. Upgrade to add more.`,
        link: "/dashboard/subscription",
        dedupeKey: `usage:${ctx.tenantId}:${resource}:${startOfMonth().toISOString().slice(0, 7)}`,
      });
      throw new ValidationError(
        `You've reached your plan limit for ${RESOURCE_LABELS[resource]} (${limit}). Upgrade your plan to add more.`,
        { limitReached: resource },
      );
    }
  },

  /** Throw if a single business profile would carry more social links than the plan allows. */
  async assertSocialLinksWithinLimit(ctx: AuthContext, count: number): Promise<void> {
    const tenant = await tenantRepository.findById(ctx.tenantId);
    if (!tenant) return;
    const limit = limitsFor(tenant.plan).socialConnections;
    if (limit === null || count <= limit) return;
    const message = `Your ${PLAN_NAMES[tenant.plan as PlanId] ?? tenant.plan} plan allows up to ${limit} social links per business. Remove some or upgrade your plan.`;
    throw new ValidationError(message, {
      limitReached: "socialConnections",
      field: "socialLinks",
      fields: { socialLinks: message },
    });
  },

  async changePlan(ctx: AuthContext, plan: PlanId) {
    if (plan === "TRIAL") throw new ValidationError("Cannot switch back to the trial plan.");
    const tenant = await tenantRepository.findById(ctx.tenantId);
    if (!tenant) throw new NotFoundError("Workspace not found");

    const from = tenant.plan as PlanId;
    if (from === plan) throw new ValidationError(`You're already on the ${plan} plan.`);

    const now = new Date();
    const end = new Date(now.getTime() + RENEWAL_DAYS * 86_400_000);
    await tenantRepository.update(ctx.tenantId, {
      plan: plan as TenantPlan,
      billingStatus: "ACTIVE",
      subscriptionStartAt: now,
      subscriptionEndAt: end,
    });

    const upgraded = PLAN_RANK[plan] > PLAN_RANK[from];
    await auditRepository.record({
      action: upgraded ? AuditAction.PLAN_UPGRADED : AuditAction.PLAN_DOWNGRADED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { from, to: plan },
    });
    void notificationService.emitToTenant({
      tenantId: ctx.tenantId,
      type: NotificationType.PLAN_CHANGED,
      level: NotificationLevel.SUCCESS,
      title: `Plan ${upgraded ? "upgraded" : "changed"} to ${plan}`,
      body: `Your workspace is now on the ${plan} plan. Renews ${end.toLocaleDateString()}.`,
      link: "/dashboard/subscription",
    });

    return this.getSummary(ctx);
  },

  async renew(ctx: AuthContext) {
    const tenant = await tenantRepository.findById(ctx.tenantId);
    if (!tenant) throw new NotFoundError("Workspace not found");
    const base = tenant.subscriptionEndAt && tenant.subscriptionEndAt > new Date() ? tenant.subscriptionEndAt : new Date();
    const end = new Date(base.getTime() + RENEWAL_DAYS * 86_400_000);
    await tenantRepository.update(ctx.tenantId, {
      billingStatus: "ACTIVE",
      subscriptionEndAt: end,
    });
    await auditRepository.record({
      action: AuditAction.SUBSCRIPTION_RENEWED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { until: end.toISOString() },
    });
    return this.getSummary(ctx);
  },
};
