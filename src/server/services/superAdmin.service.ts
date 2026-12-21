/**
 * Super Admin Service — Complete Database Analytics, Telemetry & CRUD Engine.
 *
 * Provides database queries and administrative CRUD operations across all
 * tenants, users, locations, reviews, integrations, AI usage, sites, and audit logs.
 */

import { randomUUID } from "node:crypto";
import {
  AuditAction,
  BillingStatus,
  NotificationLevel,
  NotificationType,
  Prisma,
  ReviewStatus,
  SupportTicketStatus,
  TenantPlan,
  TenantStatus,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { auditRepository } from "@/server/repositories/audit.repository";
import { tenantService } from "@/server/services/tenant.service";
import { sessionService } from "@/server/services/session.service";
import { notificationService } from "@/server/services/notification.service";
import { env } from "@/server/utils/env";
import { hashPassword } from "@/server/utils/hash";
import { readTenantMeta } from "@/server/utils/trial";
import { ConflictError, NotFoundError, ValidationError } from "@/server/utils/errors";
import type {
  CreateTenantInput,
  CreateUserInput,
  UpdateTenantInput,
  UpdateUserInput,
} from "@/server/validators/superAdmin.schema";

export interface TenantQuery {
  search?: string;
  status?: TenantStatus;
  plan?: TenantPlan;
  page?: number;
  limit?: number;
}

export interface UserQuery {
  search?: string;
  status?: UserStatus;
  role?: UserRole;
  tenantId?: string;
  page?: number;
  limit?: number;
}

export interface ManualPaymentRecord {
  id: string;
  plan: TenantPlan;
  amount: number;
  currency: string;
  paymentMethod: string;
  referenceNumber?: string | null;
  durationDays: number;
  notes?: string | null;
  collectedById: string;
  collectedByEmail: string;
  collectedAt: string;
  periodStart: string;
  periodEnd: string;
}

export function extractManualPayments(metadata: unknown): ManualPaymentRecord[] {
  const meta = readTenantMeta(metadata);
  const raw = meta.manualPayments;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is ManualPaymentRecord => Boolean(item && typeof item === "object"));
}

function buildPlanDates(plan: TenantPlan, durationDays?: number) {
  const now = new Date();
  const days = durationDays ?? (plan === TenantPlan.TRIAL ? 7 : 30);
  const end = new Date(now.getTime() + days * 86_400_000);
  if (plan === TenantPlan.TRIAL) {
    return {
      billingStatus: BillingStatus.TRIALING,
      trialStartAt: now,
      trialEndsAt: end,
      subscriptionStartAt: null,
      subscriptionEndAt: null,
    };
  }
  return {
    billingStatus: BillingStatus.ACTIVE,
    trialStartAt: null,
    trialEndsAt: null,
    subscriptionStartAt: now,
    subscriptionEndAt: end,
  };
}

export const superAdminService = {
  // ============================================================
  // GLOBAL PLATFORM STATS & SYSTEM HEALTH
  // ============================================================
  async getPlatformStats() {
    const startTime = Date.now();
    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 86_400_000);

    const [
      totalTenants,
      tenantsByStatus,
      tenantsByPlan,
      totalUsers,
      usersByStatus,
      usersByRole,
      totalLocations,
      totalReviews,
      reviewsBySentiment,
      repliedReviewsCount,
      totalGoogleAccounts,
      googleAccountsByStatus,
      totalPosts,
      totalQrCodes,
      totalQrScans,
      totalSites,
      sitesBySslStatus,
      aiReplyCount,
      openSupportTickets,
      totalCampaigns,
      expiringSoonCount,
    ] = await Promise.all([
      prisma.tenant.count(),
      prisma.tenant.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.tenant.groupBy({
        by: ["plan"],
        _count: { _all: true },
      }),
      prisma.user.count(),
      prisma.user.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.user.groupBy({
        by: ["role"],
        _count: { _all: true },
      }),
      prisma.location.count({ where: { deletedAt: null } }),
      prisma.review.count(),
      prisma.review.groupBy({
        by: ["sentiment"],
        _count: { _all: true },
      }),
      prisma.review.count({
        where: { status: ReviewStatus.REPLIED },
      }),
      prisma.googleAccount.count(),
      prisma.googleAccount.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.googlePost.count(),
      prisma.qrCode.count(),
      prisma.qrScan.count(),
      prisma.site.count(),
      prisma.siteDomain.groupBy({
        by: ["sslStatus"],
        _count: { _all: true },
      }),
      prisma.aiReplyDraft.count(),
      prisma.supportTicket.count({
        where: { status: { in: [SupportTicketStatus.OPEN, SupportTicketStatus.PENDING] } },
      }),
      prisma.reviewCampaign.count(),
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

    const dbLatencyMs = Date.now() - startTime;

    const ratingBreakdown = await prisma.review.groupBy({
      by: ["starRating"],
      _count: { _all: true },
    });

    return {
      dbLatencyMs,
      overview: {
        totalTenants,
        totalUsers,
        totalLocations,
        totalReviews,
        repliedReviewsCount,
        totalGoogleAccounts,
        totalPosts,
        totalQrCodes,
        totalQrScans,
        totalSites,
        totalAiReplies: aiReplyCount,
        openSupportTickets,
        totalCampaigns,
        expiringSoonCount,
      },
      tenantsByStatus: tenantsByStatus.reduce((acc, curr) => {
        acc[curr.status] = curr._count._all;
        return acc;
      }, {} as Record<string, number>),
      tenantsByPlan: tenantsByPlan.reduce((acc, curr) => {
        acc[curr.plan] = curr._count._all;
        return acc;
      }, {} as Record<string, number>),
      usersByStatus: usersByStatus.reduce((acc, curr) => {
        acc[curr.status] = curr._count._all;
        return acc;
      }, {} as Record<string, number>),
      usersByRole: usersByRole.reduce((acc, curr) => {
        acc[curr.role] = curr._count._all;
        return acc;
      }, {} as Record<string, number>),
      reviewsBySentiment: reviewsBySentiment.reduce((acc, curr) => {
        acc[curr.sentiment || "NEUTRAL"] = curr._count._all;
        return acc;
      }, {} as Record<string, number>),
      googleAccountsByStatus: googleAccountsByStatus.reduce((acc, curr) => {
        acc[curr.status] = curr._count._all;
        return acc;
      }, {} as Record<string, number>),
      ratingBreakdown: ratingBreakdown.map((r) => ({
        stars: r.starRating,
        count: r._count._all,
      })),
      sslStatusBreakdown: sitesBySslStatus.reduce((acc, curr) => {
        acc[curr.sslStatus] = curr._count._all;
        return acc;
      }, {} as Record<string, number>),
      systemServices: {
        database: { status: "OPERATIONAL", latencyMs: dbLatencyMs },
        smtp: { status: env.EMAIL_HOST ? "CONFIGURED" : "NOT_CONFIGURED", host: env.EMAIL_HOST },
        geminiAi: { status: env.GEMINI_API_KEY ? "OPERATIONAL" : "DISABLED", model: env.GEMINI_MODEL },
        googleOauth: { status: env.GOOGLE_CLIENT_ID ? "CONFIGURED" : "NOT_CONFIGURED" },
        sslProvisioning: { mode: env.SSL_PROVISIONING },
      },
    };
  },

  // ============================================================
  // WORKSPACE (TENANT) CRUD & MANUAL ONBOARDING
  // ============================================================
  async getTenants(query: TenantQuery = {}) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 15));
    const skip = (page - 1) * limit;

    const where: Prisma.TenantWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }
    if (query.plan) {
      where.plan = query.plan;
    }
    if (query.search) {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q } },
        { slug: { contains: q } },
        { businessEmail: { contains: q } },
        { phone: { contains: q } },
        { users: { some: { email: { contains: q } } } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.tenant.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          users: {
            where: { role: UserRole.TENANT_OWNER },
            take: 1,
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              lastLoginAt: true,
            },
          },
          _count: {
            select: {
              users: true,
              locations: true,
              reviews: true,
              googleAccounts: true,
            },
          },
        },
      }),
      prisma.tenant.count({ where }),
    ]);

    return {
      items: items.map((tenant) => {
        const manualPayments = extractManualPayments(tenant.metadata);
        return {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          businessEmail: tenant.businessEmail,
          phone: tenant.phone,
          website: tenant.website,
          industry: tenant.industry,
          status: tenant.status,
          plan: tenant.plan,
          billingStatus: tenant.billingStatus,
          trialStartAt: tenant.trialStartAt?.toISOString() ?? null,
          trialEndsAt: tenant.trialEndsAt?.toISOString() ?? null,
          subscriptionStartAt: tenant.subscriptionStartAt?.toISOString() ?? null,
          subscriptionEndAt: tenant.subscriptionEndAt?.toISOString() ?? null,
          createdAt: tenant.createdAt.toISOString(),
          manualPaymentsCount: manualPayments.length,
          lastPayment: manualPayments[0] ?? null,
          owner: tenant.users[0]
            ? {
                id: tenant.users[0].id,
                name: `${tenant.users[0].firstName} ${tenant.users[0].lastName}`.trim(),
                email: tenant.users[0].email,
                lastLoginAt: tenant.users[0].lastLoginAt?.toISOString() ?? null,
              }
            : null,
          counts: tenant._count,
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getTenantDetail(tenantId: string) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        users: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            role: true,
            status: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            users: true,
            locations: true,
            reviews: true,
            googleAccounts: true,
            qrCodes: true,
            sites: true,
          },
        },
      },
    });
    if (!tenant) throw new NotFoundError("Workspace not found");

    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      businessEmail: tenant.businessEmail,
      phone: tenant.phone,
      website: tenant.website,
      industry: tenant.industry,
      status: tenant.status,
      plan: tenant.plan,
      billingStatus: tenant.billingStatus,
      trialStartAt: tenant.trialStartAt?.toISOString() ?? null,
      trialEndsAt: tenant.trialEndsAt?.toISOString() ?? null,
      subscriptionStartAt: tenant.subscriptionStartAt?.toISOString() ?? null,
      subscriptionEndAt: tenant.subscriptionEndAt?.toISOString() ?? null,
      createdAt: tenant.createdAt.toISOString(),
      manualPayments: extractManualPayments(tenant.metadata),
      users: tenant.users.map((u) => ({
        ...u,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
      })),
      counts: tenant._count,
    };
  },

  async createTenant(
    input: CreateTenantInput,
    actor: { userId: string; email: string },
  ) {
    if (input.owner) {
      const existingUser = await prisma.user.findUnique({
        where: { email: input.owner.email.toLowerCase() },
        select: { id: true },
      });
      if (existingUser) {
        throw new ConflictError("EMAIL_ALREADY_EXISTS", "A user with this owner email already exists");
      }
    }

    const slug = input.slug
      ? await tenantService.generateUniqueSlug(input.slug)
      : await tenantService.generateUniqueSlug(input.name);

    const now = new Date();
    const days = input.durationDays ?? (input.plan === TenantPlan.TRIAL ? 7 : 30);
    const planDates = buildPlanDates(input.plan, days);
    const periodEnd = planDates.subscriptionEndAt ?? planDates.trialEndsAt ?? new Date(now.getTime() + days * 86_400_000);

    const metadata: Record<string, unknown> = {
      onboardedBySuperAdmin: true,
      onboardedByUserId: actor.userId,
      onboardedAt: now.toISOString(),
    };

    if (input.manualPayment) {
      const payment: ManualPaymentRecord = {
        id: randomUUID(),
        plan: input.plan,
        amount: input.manualPayment.amount,
        currency: input.manualPayment.currency.toUpperCase(),
        paymentMethod: input.manualPayment.paymentMethod,
        referenceNumber: input.manualPayment.referenceNumber ?? null,
        durationDays: days,
        notes: input.manualPayment.notes ?? null,
        collectedById: actor.userId,
        collectedByEmail: actor.email,
        collectedAt: now.toISOString(),
        periodStart: now.toISOString(),
        periodEnd: periodEnd.toISOString(),
      };
      metadata.manualPayments = [payment];
    }

    const passwordHash = input.owner ? await hashPassword(input.owner.password) : null;

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: input.name,
          slug,
          businessEmail: input.businessEmail ?? input.owner?.email ?? null,
          phone: input.phone ?? input.owner?.phone ?? null,
          website: input.website ?? null,
          industry: input.industry ?? null,
          plan: input.plan,
          status: input.status,
          ...planDates,
          metadata: metadata as Prisma.InputJsonValue,
        },
      });

      let owner = null;
      if (input.owner && passwordHash) {
        owner = await tx.user.create({
          data: {
            tenantId: tenant.id,
            firstName: input.owner.firstName,
            lastName: input.owner.lastName,
            email: input.owner.email.toLowerCase(),
            passwordHash,
            phone: input.owner.phone ?? input.phone ?? null,
            role: UserRole.TENANT_OWNER,
            status: UserStatus.ACTIVE,
            emailVerified: now,
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            role: true,
          },
        });
      }

      return { tenant, owner };
    });

    await auditRepository.record({
      action: AuditAction.WORKSPACE_CREATED,
      userId: actor.userId,
      tenantId: created.tenant.id,
      metadata: {
        createdBySuperAdmin: true,
        plan: input.plan,
        status: input.status,
        ownerEmail: created.owner?.email ?? null,
        manualPaymentAmount: input.manualPayment?.amount ?? null,
      },
    });

    return created;
  },

  async updateTenant(tenantId: string, input: UpdateTenantInput, actorUserId: string) {
    const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) throw new NotFoundError("Workspace not found");

    if (existing.slug === "system-admin" && input.status === TenantStatus.DELETED) {
      throw new ValidationError("Cannot delete the system admin workspace");
    }

    const nextSlug =
      input.slug && input.slug !== existing.slug
        ? await tenantService.generateUniqueSlug(input.slug, tenantId)
        : undefined;

    const data: Prisma.TenantUpdateInput = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(nextSlug ? { slug: nextSlug } : {}),
      ...(input.businessEmail !== undefined ? { businessEmail: input.businessEmail } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.website !== undefined ? { website: input.website } : {}),
      ...(input.industry !== undefined ? { industry: input.industry } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.plan !== undefined ? { plan: input.plan } : {}),
      ...(input.billingStatus !== undefined ? { billingStatus: input.billingStatus } : {}),
      ...(input.subscriptionEndAt !== undefined
        ? { subscriptionEndAt: input.subscriptionEndAt ? new Date(input.subscriptionEndAt) : null }
        : {}),
      ...(input.trialEndsAt !== undefined
        ? { trialEndsAt: input.trialEndsAt ? new Date(input.trialEndsAt) : null }
        : {}),
      ...(input.status === TenantStatus.SUSPENDED ? { suspendedAt: new Date() } : {}),
      ...(input.status === TenantStatus.ACTIVE ? { reactivatedAt: new Date(), suspendedAt: null } : {}),
    };

    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data,
    });

    if (input.status === TenantStatus.SUSPENDED || input.status === TenantStatus.DELETED) {
      await prisma.userSession.updateMany({
        where: { tenantId, isActive: true },
        data: { isActive: false, revokedAt: new Date(), revokedReason: `TENANT_${input.status}` },
      });
    }

    await auditRepository.record({
      action:
        input.status === TenantStatus.SUSPENDED
          ? AuditAction.TENANT_SUSPENDED
          : AuditAction.WORKSPACE_UPDATED,
      userId: actorUserId,
      tenantId,
      metadata: {
        updatedFields: Object.keys(input),
        statusChange: input.status ?? null,
        planChange: input.plan ?? null,
      },
    });

    return updated;
  },

  async deleteTenant(tenantId: string, actorUserId: string, hardDelete = false) {
    const existing = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!existing) throw new NotFoundError("Workspace not found");
    if (existing.slug === "system-admin") {
      throw new ValidationError("Cannot delete the system admin workspace");
    }

    await prisma.userSession.updateMany({
      where: { tenantId, isActive: true },
      data: { isActive: false, revokedAt: new Date(), revokedReason: "TENANT_DELETED" },
    });

    if (hardDelete) {
      await auditRepository.record({
        action: AuditAction.WORKSPACE_UPDATED,
        userId: actorUserId,
        metadata: { hardDeletedTenantId: tenantId, tenantName: existing.name },
      });
      await prisma.tenant.delete({ where: { id: tenantId } });
      return { deleted: true, mode: "hard" as const };
    }

    const meta = readTenantMeta(existing.metadata);
    meta.deletedAt = new Date().toISOString();
    meta.deletedByUserId = actorUserId;

    await prisma.$transaction([
      prisma.user.updateMany({
        where: { tenantId, status: { not: UserStatus.DELETED } },
        data: { status: UserStatus.DELETED },
      }),
      prisma.tenant.update({
        where: { id: tenantId },
        data: {
          status: TenantStatus.DELETED,
          metadata: meta as Prisma.InputJsonValue,
        },
      }),
    ]);

    await auditRepository.record({
      action: AuditAction.WORKSPACE_UPDATED,
      userId: actorUserId,
      tenantId,
      metadata: { statusChange: TenantStatus.DELETED, softDeleted: true },
    });

    return { deleted: true, mode: "soft" as const };
  },

  async updateTenantStatus(tenantId: string, status: TenantStatus, actorUserId: string) {
    return this.updateTenant(tenantId, { status }, actorUserId);
  },

  async updateTenantPlan(tenantId: string, plan: TenantPlan, actorUserId: string) {
    return this.updateTenant(
      tenantId,
      {
        plan,
        ...(plan !== TenantPlan.TRIAL
          ? { status: TenantStatus.ACTIVE, billingStatus: BillingStatus.ACTIVE }
          : {}),
      },
      actorUserId,
    );
  },

  // ============================================================
  // USER DIRECTORY CRUD & MANUAL ONBOARDING
  // ============================================================
  async getUsers(query: UserQuery = {}) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 15));
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }
    if (query.role) {
      where.role = query.role;
    }
    if (query.tenantId) {
      where.tenantId = query.tenantId;
    }
    if (query.search) {
      const q = query.search.trim();
      where.OR = [
        { firstName: { contains: q } },
        { lastName: { contains: q } },
        { email: { contains: q } },
        { phone: { contains: q } },
        { tenant: { name: { contains: q } } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              plan: true,
              status: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => ({
        id: u.id,
        tenantId: u.tenantId,
        firstName: u.firstName,
        lastName: u.lastName,
        name: `${u.firstName} ${u.lastName}`.trim(),
        email: u.email,
        phone: u.phone,
        role: u.role,
        status: u.status,
        emailVerified: u.emailVerified?.toISOString() ?? null,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        failedLoginCount: u.failedLoginCount,
        lockedUntil: u.lockedUntil?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
        tenant: u.tenant,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async createUser(input: CreateUserInput, actorUserId: string) {
    const email = input.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new ConflictError("EMAIL_ALREADY_EXISTS", "A user with this email already exists");
    }

    const passwordHash = await hashPassword(input.password);
    const now = new Date();

    let targetTenantId = input.tenantId;

    if (!input.newWorkspace) {
      if (!targetTenantId) {
        throw new ValidationError("Select an existing workspace or create a new one");
      }
      const tenantExists = await prisma.tenant.findUnique({
        where: { id: targetTenantId },
        select: { id: true },
      });
      if (!tenantExists) throw new NotFoundError("Selected workspace not found");
    }

    const newSlug = input.newWorkspace
      ? await tenantService.generateUniqueSlug(input.newWorkspace.name)
      : null;

    const user = await prisma.$transaction(async (tx) => {
      if (input.newWorkspace && newSlug) {
        const plan = input.newWorkspace.plan;
        const planDates = buildPlanDates(plan, input.newWorkspace.durationDays);
        const createdTenant = await tx.tenant.create({
          data: {
            name: input.newWorkspace.name,
            slug: newSlug,
            businessEmail: email,
            phone: input.newWorkspace.phone ?? input.phone ?? null,
            website: input.newWorkspace.website ?? null,
            industry: input.newWorkspace.industry ?? null,
            plan,
            status: plan === TenantPlan.TRIAL ? TenantStatus.TRIAL : TenantStatus.ACTIVE,
            ...planDates,
            metadata: {
              onboardedBySuperAdmin: true,
              onboardedByUserId: actorUserId,
              onboardedAt: now.toISOString(),
            },
          },
        });
        targetTenantId = createdTenant.id;
      }

      return tx.user.create({
        data: {
          tenantId: targetTenantId!,
          firstName: input.firstName,
          lastName: input.lastName,
          email,
          passwordHash,
          phone: input.phone ?? null,
          role: input.role,
          status: input.status,
          emailVerified: now,
        },
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              plan: true,
              status: true,
            },
          },
        },
      });
    });

    await auditRepository.record({
      action: AuditAction.USER_INVITED,
      userId: actorUserId,
      tenantId: user.tenantId,
      metadata: {
        createdBySuperAdmin: true,
        targetUserId: user.id,
        targetEmail: user.email,
        role: user.role,
        createdNewWorkspace: Boolean(input.newWorkspace),
      },
    });

    return user;
  },

  async updateUser(userId: string, input: UpdateUserInput, actorUserId: string) {
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundError("User not found");

    const envSuperEmail = (env.SUPER_ADMIN_USER || "").toLowerCase();
    if (existing.email.toLowerCase() === envSuperEmail) {
      if (input.role && input.role !== UserRole.SUPER_ADMIN) {
        throw new ValidationError("Cannot change the primary Super Admin's role");
      }
      if (input.status && input.status !== UserStatus.ACTIVE) {
        throw new ValidationError("Cannot deactivate the primary Super Admin");
      }
    }

    if (userId === actorUserId && input.status && input.status !== UserStatus.ACTIVE) {
      throw new ValidationError("You cannot block or delete your own active session account");
    }

    if (input.email && input.email.toLowerCase() !== existing.email.toLowerCase()) {
      const dupe = await prisma.user.findUnique({
        where: { email: input.email.toLowerCase() },
        select: { id: true },
      });
      if (dupe) {
        throw new ConflictError("EMAIL_ALREADY_EXISTS", "Another user already uses this email");
      }
    }

    if (input.tenantId && input.tenantId !== existing.tenantId) {
      const t = await prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true } });
      if (!t) throw new NotFoundError("Target workspace not found");
    }

    const passwordHash = input.newPassword ? await hashPassword(input.newPassword) : undefined;
    const shouldUnlock = input.unlock || input.status === UserStatus.ACTIVE;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.email !== undefined ? { email: input.email.toLowerCase() } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.tenantId !== undefined ? { tenantId: input.tenantId } : {}),
        ...(passwordHash ? { passwordHash } : {}),
        ...(shouldUnlock ? { failedLoginCount: 0, lockedUntil: null } : {}),
      },
      include: {
        tenant: {
          select: { id: true, name: true, slug: true, plan: true, status: true },
        },
      },
    });

    if (
      input.status === UserStatus.BLOCKED ||
      input.status === UserStatus.DELETED ||
      Boolean(passwordHash)
    ) {
      await sessionService.revokeAllForUser(
        userId,
        passwordHash ? "SUPER_ADMIN_PASSWORD_RESET" : `USER_${input.status}`,
      );
    }

    await auditRepository.record({
      action:
        input.status === UserStatus.BLOCKED
          ? AuditAction.USER_BLOCKED
          : input.role && input.role !== existing.role
            ? AuditAction.ROLE_CHANGED
            : AuditAction.USER_UPDATED,
      userId: actorUserId,
      tenantId: updated.tenantId,
      metadata: {
        targetUserId: userId,
        updatedFields: Object.keys(input).filter((k) => k !== "newPassword"),
        passwordReset: Boolean(passwordHash),
      },
    });

    return updated;
  },

  async deleteUser(userId: string, actorUserId: string, hardDelete = false) {
    if (userId === actorUserId) {
      throw new ValidationError("You cannot delete your own account");
    }
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) throw new NotFoundError("User not found");

    const envSuperEmail = (env.SUPER_ADMIN_USER || "").toLowerCase();
    if (existing.email.toLowerCase() === envSuperEmail) {
      throw new ValidationError("Cannot delete the primary Super Admin account");
    }

    await sessionService.revokeAllForUser(userId, "USER_DELETED_BY_SUPER_ADMIN");

    if (hardDelete) {
      await auditRepository.record({
        action: AuditAction.USER_REMOVED,
        userId: actorUserId,
        tenantId: existing.tenantId,
        metadata: { hardDeletedUserId: userId, email: existing.email },
      });
      await prisma.user.delete({ where: { id: userId } });
      return { deleted: true, mode: "hard" as const };
    }

    await prisma.user.update({
      where: { id: userId },
      data: { status: UserStatus.DELETED },
    });

    await auditRepository.record({
      action: AuditAction.USER_REMOVED,
      userId: actorUserId,
      tenantId: existing.tenantId,
      metadata: { softDeletedUserId: userId, email: existing.email },
    });

    return { deleted: true, mode: "soft" as const };
  },

  async updateUserStatus(userId: string, status: UserStatus, actorUserId: string) {
    return this.updateUser(userId, { status }, actorUserId);
  },

  // ============================================================
  // AUDIT LOGS
  // ============================================================
  async getAuditLogs(query: { search?: string; action?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 40));
    const skip = (page - 1) * limit;
    const where: Prisma.AuditLogWhereInput = {};

    if (query.action) {
      where.action = query.action as AuditAction;
    }
    if (query.search) {
      const q = query.search.trim();
      where.OR = [
        { user: { email: { contains: q } } },
        { tenant: { name: { contains: q } } },
        { ipAddress: { contains: q } },
      ];
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      items: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  // ============================================================
  // TIME SERIES ANALYTICS & GROWTH TRENDS
  // ============================================================
  async getAnalyticsTrends() {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [recentTenants, recentReviews, recentSignups] = await Promise.all([
      prisma.tenant.findMany({
        where: { createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true, plan: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.review.findMany({
        where: { createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true, starRating: true, status: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.user.findMany({
        where: { createdAt: { gte: thirtyDaysAgo } },
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const dateMap = new Map<string, { tenants: number; reviews: number; users: number }>();

    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().split("T")[0]!;
      dateMap.set(key, { tenants: 0, reviews: 0, users: 0 });
    }

    recentTenants.forEach((t) => {
      const key = t.createdAt.toISOString().split("T")[0]!;
      if (dateMap.has(key)) {
        dateMap.get(key)!.tenants += 1;
      }
    });

    recentReviews.forEach((r) => {
      const key = r.createdAt.toISOString().split("T")[0]!;
      if (dateMap.has(key)) {
        dateMap.get(key)!.reviews += 1;
      }
    });

    recentSignups.forEach((u) => {
      const key = u.createdAt.toISOString().split("T")[0]!;
      if (dateMap.has(key)) {
        dateMap.get(key)!.users += 1;
      }
    });

    const timeSeries = Array.from(dateMap.entries()).map(([date, counts]) => ({
      date,
      tenants: counts.tenants,
      reviews: counts.reviews,
      users: counts.users,
    }));

    return {
      timeSeries,
      totals30Days: {
        newTenants: recentTenants.length,
        newReviews: recentReviews.length,
        newUsers: recentSignups.length,
      },
    };
  },

  async emitTenantNotice(tenantId: string, title: string, body: string) {
    await notificationService.emitToTenant({
      tenantId,
      type: NotificationType.PLAN_CHANGED,
      level: NotificationLevel.INFO,
      title,
      body,
      link: "/dashboard/subscription",
    });
  },
};
