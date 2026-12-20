/**
 * Super-admin operational actions: revenue analytics, tenant plan overrides,
 * and impersonation. Scoped to the platform, not a single tenant.
 */

import {
  AuditAction,
  NotificationLevel,
  NotificationType,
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
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import type { SuperAdminAuthContext } from "@/server/auth/requireSuperAdmin";

/** Estimated monthly price per plan (platform currency). Revenue is modelled,
 *  not billed — there is no payment gateway. */
const PLAN_PRICE: Record<TenantPlan, number> = {
  TRIAL: 0,
  STARTER: 0,
  GROWTH: 4999,
  SCALE: 14999,
  ENTERPRISE: 49999,
};

export const superAdminOpsService = {
  async revenue() {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const [byPlan, statusCounts, newThisMonth] = await Promise.all([
      prisma.tenant.groupBy({ by: ["plan"], _count: { _all: true }, where: { status: { not: TenantStatus.DELETED } } }),
      prisma.tenant.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.tenant.count({ where: { createdAt: { gte: monthStart } } }),
    ]);

    // MRR from active, paying tenants only.
    const payingByPlan = await prisma.tenant.groupBy({
      by: ["plan"],
      _count: { _all: true },
      where: { status: TenantStatus.ACTIVE, plan: { not: TenantPlan.TRIAL } },
    });
    const mrr = payingByPlan.reduce((sum, row) => sum + PLAN_PRICE[row.plan] * row._count._all, 0);

    const statusMap = Object.fromEntries(statusCounts.map((s) => [s.status, s._count._all]));

    return {
      mrr,
      arr: mrr * 12,
      currency: "INR",
      newThisMonth,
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
      billingStatus: paid ? "ACTIVE" : "TRIALING",
      ...(paid ? { subscriptionStartAt: now, subscriptionEndAt: new Date(now.getTime() + 30 * 86_400_000) } : {}),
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
   * Begin impersonating a tenant's owner. Returns a one-time token the caller
   * exchanges for a session (via signIn on the impersonate route).
   */
  async startImpersonation(ctx: SuperAdminAuthContext, tenantId: string) {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, status: true } });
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
