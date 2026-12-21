/**
 * Super-admin operational actions: revenue analytics, manual payment collection,
 * plan activation & extension, and impersonation.
 */

import { randomUUID } from "node:crypto";
import {
  AuditAction,
  BillingStatus,
  NotificationLevel,
  NotificationType,
  Prisma,
  TenantPlan,
  TenantStatus,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { auditRepository } from "@/server/repositories/audit.repository";
import { tenantRepository } from "@/server/repositories/tenant.repository";
import { notificationService } from "@/server/services/notification.service";
import { mintImpersonationToken } from "@/server/auth/impersonation";
import { readTenantMeta } from "@/server/utils/trial";
import { extractManualPayments, type ManualPaymentRecord } from "@/server/services/superAdmin.service";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import type { SuperAdminAuthContext } from "@/server/auth/requireSuperAdmin";
import type {
  CollectManualPaymentInput,
  ExtendPlanInput,
} from "@/server/validators/superAdmin.schema";

/** Monthly price per plan (INR). */
export const PLAN_PRICE: Record<TenantPlan, number> = {
  TRIAL: 0,
  STARTER: 0,
  GROWTH: 599,
  SCALE: 1499,
  ENTERPRISE: 49999,
};

export const superAdminOpsService = {
  async revenue() {
    const now = new Date();
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 86_400_000);

    const [byPlan, statusCounts, newThisMonth, payingByPlan, tenantsWithMeta, expiringSoonCount] =
      await Promise.all([
        prisma.tenant.groupBy({
          by: ["plan"],
          _count: { _all: true },
          where: { status: { not: TenantStatus.DELETED } },
        }),
        prisma.tenant.groupBy({ by: ["status"], _count: { _all: true } }),
        prisma.tenant.count({ where: { createdAt: { gte: monthStart } } }),
        prisma.tenant.groupBy({
          by: ["plan"],
          _count: { _all: true },
          where: { status: TenantStatus.ACTIVE, plan: { not: TenantPlan.TRIAL } },
        }),
        prisma.tenant.findMany({
          where: { status: { not: TenantStatus.DELETED } },
          select: { id: true, name: true, slug: true, metadata: true },
        }),
        prisma.tenant.count({
          where: {
            status: { in: [TenantStatus.ACTIVE, TenantStatus.TRIAL] },
            OR: [
              { subscriptionEndAt: { gte: now, lte: sevenDaysFromNow } },
              { trialEndsAt: { gte: now, lte: sevenDaysFromNow } },
            ],
          },
        }),
      ]);

    const mrr = payingByPlan.reduce(
      (sum, row) => sum + PLAN_PRICE[row.plan] * row._count._all,
      0,
    );

    const statusMap = Object.fromEntries(statusCounts.map((s) => [s.status, s._count._all]));

    const allPayments: Array<
      ManualPaymentRecord & { tenantId: string; tenantName: string; tenantSlug: string }
    > = [];
    for (const t of tenantsWithMeta) {
      const payments = extractManualPayments(t.metadata);
      for (const p of payments) {
        allPayments.push({
          ...p,
          tenantId: t.id,
          tenantName: t.name,
          tenantSlug: t.slug,
        });
      }
    }
    allPayments.sort(
      (a, b) => new Date(b.collectedAt).getTime() - new Date(a.collectedAt).getTime(),
    );

    const totalCollectedManual = allPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const collectedThisMonth = allPayments
      .filter((p) => new Date(p.collectedAt) >= monthStart)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    return {
      mrr,
      arr: mrr * 12,
      currency: "INR",
      newThisMonth,
      totalCollectedManual,
      collectedThisMonth,
      manualPaymentsCount: allPayments.length,
      expiringSoonCount,
      recentPayments: allPayments.slice(0, 30),
      counts: {
        total: statusCounts.reduce((a, s) => a + s._count._all, 0),
        active: statusMap[TenantStatus.ACTIVE] ?? 0,
        trial: statusMap[TenantStatus.TRIAL] ?? 0,
        suspended: statusMap[TenantStatus.SUSPENDED] ?? 0,
        cancelled: statusMap[TenantStatus.CANCELLED] ?? 0,
      },
      byPlan: byPlan.map((p) => ({
        plan: p.plan,
        count: p._count._all,
        price: PLAN_PRICE[p.plan],
        mrr: PLAN_PRICE[p.plan] * (payingByPlan.find((x) => x.plan === p.plan)?._count._all ?? 0),
      })),
    };
  },

  async setTenantPlan(ctx: SuperAdminAuthContext, tenantId: string, plan: TenantPlan) {
    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) throw new NotFoundError("Workspace not found");
    const from = tenant.plan;

    const now = new Date();
    const paid = plan !== TenantPlan.TRIAL;
    await tenantRepository.update(tenantId, {
      plan,
      status: paid ? TenantStatus.ACTIVE : TenantStatus.TRIAL,
      billingStatus: paid ? BillingStatus.ACTIVE : BillingStatus.TRIALING,
      ...(paid
        ? {
            subscriptionStartAt: now,
            subscriptionEndAt: new Date(now.getTime() + 30 * 86_400_000),
            trialEndsAt: null,
          }
        : {
            trialStartAt: now,
            trialEndsAt: new Date(now.getTime() + 7 * 86_400_000),
          }),
    });

    await auditRepository.record({
      action: AuditAction.SUPER_ADMIN_PLAN_CHANGED,
      userId: ctx.userId,
      tenantId,
      metadata: { from, to: plan },
    });
    void notificationService.emitToTenant({
      tenantId,
      type: NotificationType.PLAN_CHANGED,
      level: NotificationLevel.INFO,
      title: `Your plan was updated to ${plan}`,
      body: `An administrator changed your workspace plan to ${plan}.`,
      link: "/dashboard/subscription",
    });
    return { ok: true, plan };
  },

  /**
   * Record a manual payment (UPI, bank transfer, cash, card, cheque, adjustment)
   * and activate / extend the workspace's subscription plan.
   */
  async collectPaymentAndActivate(
    ctx: SuperAdminAuthContext,
    tenantId: string,
    input: CollectManualPaymentInput,
  ) {
    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) throw new NotFoundError("Workspace not found");
    if (tenant.status === TenantStatus.DELETED) {
      throw new ValidationError("Cannot activate plan on a deleted workspace");
    }

    const now = new Date();
    const currentEnd = tenant.subscriptionEndAt;
    const baseStart =
      input.extendFromCurrent && currentEnd && currentEnd.getTime() > now.getTime()
        ? currentEnd
        : now;
    const periodEnd = new Date(baseStart.getTime() + input.durationDays * 86_400_000);
    const subscriptionStartAt =
      input.extendFromCurrent && tenant.subscriptionStartAt && currentEnd && currentEnd.getTime() > now.getTime()
        ? tenant.subscriptionStartAt
        : now;

    const payment: ManualPaymentRecord = {
      id: randomUUID(),
      plan: input.plan,
      amount: input.amount,
      currency: input.currency.toUpperCase(),
      paymentMethod: input.paymentMethod,
      referenceNumber: input.referenceNumber ?? null,
      durationDays: input.durationDays,
      notes: input.notes ?? null,
      collectedById: ctx.userId,
      collectedByEmail: ctx.email,
      collectedAt: now.toISOString(),
      periodStart: baseStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    };

    const meta = readTenantMeta(tenant.metadata);
    const existingPayments = extractManualPayments(meta);
    meta.manualPayments = [payment, ...existingPayments].slice(0, 100);

    const updated = await tenantRepository.update(tenantId, {
      plan: input.plan,
      billingStatus: BillingStatus.ACTIVE,
      ...(input.activateWorkspace ? { status: TenantStatus.ACTIVE, suspendedAt: null, reactivatedAt: now } : {}),
      subscriptionStartAt,
      subscriptionEndAt: periodEnd,
      trialEndsAt: null,
      metadata: meta as Prisma.InputJsonValue,
    });

    await auditRepository.record({
      action: AuditAction.SUPER_ADMIN_PLAN_CHANGED,
      userId: ctx.userId,
      tenantId,
      metadata: {
        type: "manual_payment_collected",
        fromPlan: tenant.plan,
        toPlan: input.plan,
        amount: payment.amount,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
        referenceNumber: payment.referenceNumber,
        durationDays: payment.durationDays,
        periodEnd: payment.periodEnd,
      },
    });

    void notificationService.emitToTenant({
      tenantId,
      type: NotificationType.PLAN_CHANGED,
      level: NotificationLevel.SUCCESS,
      title: `${input.plan} plan activated`,
      body: `Your ${input.plan} plan is active through ${periodEnd.toLocaleDateString()} (${input.currency} ${input.amount.toLocaleString()} recorded via ${input.paymentMethod}).`,
      link: "/dashboard/subscription",
    });

    return {
      ok: true,
      tenant: updated,
      payment,
    };
  },

  /**
   * Manually extend a workspace's subscription or trial end date.
   */
  async extendTenantPlan(
    ctx: SuperAdminAuthContext,
    tenantId: string,
    input: ExtendPlanInput,
  ) {
    const tenant = await tenantRepository.findById(tenantId);
    if (!tenant) throw new NotFoundError("Workspace not found");
    if (tenant.status === TenantStatus.DELETED) {
      throw new ValidationError("Cannot extend a deleted workspace");
    }

    const now = new Date();
    const useTrial =
      input.target === "trial" ||
      (input.target === "auto" && tenant.plan === TenantPlan.TRIAL);

    const existingEnd = useTrial ? tenant.trialEndsAt : tenant.subscriptionEndAt;
    const baseDate = existingEnd && existingEnd.getTime() > now.getTime() ? existingEnd : now;

    let nextEnd: Date;
    if (input.newEndDate) {
      const parsed = new Date(input.newEndDate);
      if (Number.isNaN(parsed.getTime())) {
        throw new ValidationError("Invalid end date");
      }
      nextEnd = parsed;
    } else if (input.extendDays) {
      nextEnd = new Date(baseDate.getTime() + input.extendDays * 86_400_000);
    } else {
      throw new ValidationError("Provide extendDays or newEndDate");
    }

    const updateData: Prisma.TenantUpdateInput = useTrial
      ? {
          trialStartAt: tenant.trialStartAt ?? now,
          trialEndsAt: nextEnd,
          status: TenantStatus.TRIAL,
          billingStatus: BillingStatus.TRIALING,
        }
      : {
          subscriptionStartAt: tenant.subscriptionStartAt ?? now,
          subscriptionEndAt: nextEnd,
          status: TenantStatus.ACTIVE,
          billingStatus: BillingStatus.ACTIVE,
          suspendedAt: null,
          reactivatedAt: now,
        };

    const updated = await tenantRepository.update(tenantId, updateData);

    await auditRepository.record({
      action: AuditAction.SUBSCRIPTION_RENEWED,
      userId: ctx.userId,
      tenantId,
      metadata: {
        type: "manual_plan_extension",
        target: useTrial ? "trial" : "subscription",
        extendDays: input.extendDays ?? null,
        previousEndAt: existingEnd?.toISOString() ?? null,
        nextEndAt: nextEnd.toISOString(),
        reason: input.reason ?? null,
      },
    });

    void notificationService.emitToTenant({
      tenantId,
      type: NotificationType.PLAN_CHANGED,
      level: NotificationLevel.INFO,
      title: `Your ${useTrial ? "trial" : "subscription"} was extended`,
      body: `An administrator extended your workspace access until ${nextEnd.toLocaleDateString()}.`,
      link: "/dashboard/subscription",
    });

    return {
      ok: true,
      target: useTrial ? "trial" : "subscription",
      endAt: nextEnd.toISOString(),
      tenant: updated,
    };
  },

  /**
   * Begin impersonating a tenant's owner. Returns a one-time token the caller
   * exchanges for a session (via signIn on the impersonate route).
   */
  async startImpersonation(ctx: SuperAdminAuthContext, tenantId: string) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, status: true },
    });
    if (!tenant) throw new NotFoundError("Workspace not found");
    if (tenant.status === TenantStatus.DELETED) throw new ValidationError("Workspace is deleted");

    const target =
      (await prisma.user.findFirst({
        where: { tenantId, role: UserRole.TENANT_OWNER, status: UserStatus.ACTIVE },
        orderBy: { createdAt: "asc" },
      })) ??
      (await prisma.user.findFirst({
        where: { tenantId, status: UserStatus.ACTIVE },
        orderBy: { createdAt: "asc" },
      }));

    if (!target) throw new ValidationError("No active user to impersonate in this workspace");

    const token = mintImpersonationToken(target.id, ctx.userId);

    await auditRepository.record({
      action: AuditAction.SUPER_ADMIN_IMPERSONATE_START,
      userId: ctx.userId,
      tenantId,
      metadata: { targetUserId: target.id, targetEmail: target.email },
    });

    return { token, targetUserId: target.id, targetEmail: target.email, tenantName: tenant.name };
  },
};
