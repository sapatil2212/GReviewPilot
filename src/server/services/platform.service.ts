/**
 * Platform administration (super admin only, global — not tenant scoped).
 *
 *   - Settings:      key/value config (maintenance mode, signups, defaults).
 *   - Content (CMS): editable marketing-site blocks (announcements, FAQ, …).
 *   - Announcements: broadcasts that fan out to tenants' notification feeds.
 */

import {
  AuditAction,
  AnnouncementAudience,
  NotificationType,
  PlatformContentStatus,
  TenantStatus,
  TenantPlan,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { auditRepository } from "@/server/repositories/audit.repository";
import { notificationRepository } from "@/server/repositories/notification.repository";
import { NotFoundError } from "@/server/utils/errors";
import type { AuthContext } from "@/server/auth/requireSession";

/** Defaults so the settings screen renders before any row is written. */
const DEFAULT_SETTINGS: Record<string, unknown> = {
  maintenanceMode: false,
  allowSignups: true,
  defaultTrialDays: 7,
  supportEmail: "",
};

export const platformService = {
  // ---- Settings ----
  async getSettings() {
    const rows = await prisma.platformSetting.findMany();
    const values: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const r of rows) values[r.key] = r.value;
    return { settings: values };
  },

  async setSetting(ctx: AuthContext, key: string, value: Prisma.InputJsonValue) {
    const existing = await prisma.platformSetting.findUnique({ where: { key } });
    if (existing) {
      await prisma.platformSetting.update({ where: { key }, data: { value, updatedById: ctx.userId } });
    } else {
      await prisma.platformSetting.create({ data: { key, value, updatedById: ctx.userId } });
    }
    await auditRepository.record({
      action: AuditAction.PLATFORM_SETTING_UPDATED,
      userId: ctx.userId,
      metadata: { key },
    });
    return this.getSettings();
  },

  // ---- Content (marketing CMS) ----
  async listContent() {
    const rows = await prisma.platformContent.findMany({ orderBy: [{ type: "asc" }, { sortOrder: "asc" }] });
    return {
      items: rows.map((r) => ({
        id: r.id,
        key: r.key,
        title: r.title,
        type: r.type,
        body: r.body,
        status: r.status,
        sortOrder: r.sortOrder,
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  },

  async upsertContent(
    ctx: AuthContext,
    input: { key: string; title?: string; type?: string; body?: unknown; status?: PlatformContentStatus; sortOrder?: number },
  ) {
    const existing = await prisma.platformContent.findUnique({ where: { key: input.key } });
    const data = {
      title: input.title ?? null,
      type: input.type ?? "block",
      body: (input.body ?? {}) as Prisma.InputJsonValue,
      status: input.status ?? PlatformContentStatus.DRAFT,
      sortOrder: input.sortOrder ?? 0,
      updatedById: ctx.userId,
    };
    const row = existing
      ? await prisma.platformContent.update({ where: { key: input.key }, data })
      : await prisma.platformContent.create({ data: { key: input.key, ...data } });
    await auditRepository.record({
      action: AuditAction.PLATFORM_CONTENT_UPDATED,
      userId: ctx.userId,
      metadata: { key: input.key },
    });
    return row;
  },

  async deleteContent(id: string) {
    const res = await prisma.platformContent.deleteMany({ where: { id } });
    if (res.count === 0) throw new NotFoundError("Content not found");
  },

  /** Public read of published blocks — for the marketing site. */
  async publishedContent(type?: string) {
    const rows = await prisma.platformContent.findMany({
      where: { status: PlatformContentStatus.PUBLISHED, ...(type ? { type } : {}) },
      orderBy: { sortOrder: "asc" },
    });
    return rows.map((r) => ({ key: r.key, title: r.title, type: r.type, body: r.body }));
  },

  // ---- Announcements (broadcast to tenant notification feeds) ----
  async listAnnouncements() {
    const rows = await prisma.platformAnnouncement.findMany({ orderBy: { createdAt: "desc" } });
    return {
      items: rows.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        level: a.level,
        audience: a.audience,
        publishedAt: a.publishedAt?.toISOString() ?? null,
        expiresAt: a.expiresAt?.toISOString() ?? null,
        deliveredCount: a.deliveredCount,
        createdAt: a.createdAt.toISOString(),
      })),
    };
  },

  async createAnnouncement(
    ctx: AuthContext,
    input: { title: string; body: string; level?: "INFO" | "SUCCESS" | "WARNING" | "CRITICAL"; audience?: AnnouncementAudience; expiresAt?: string },
  ) {
    return prisma.platformAnnouncement.create({
      data: {
        title: input.title,
        body: input.body,
        level: input.level ?? "INFO",
        audience: input.audience ?? AnnouncementAudience.ALL,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        createdById: ctx.userId,
      },
    });
  },

  async publishAnnouncement(ctx: AuthContext, id: string) {
    const announcement = await prisma.platformAnnouncement.findUnique({ where: { id } });
    if (!announcement) throw new NotFoundError("Announcement not found");

    const where: Prisma.TenantWhereInput =
      announcement.audience === AnnouncementAudience.ALL
        ? { status: { not: TenantStatus.DELETED } }
        : announcement.audience === AnnouncementAudience.ACTIVE
          ? { status: TenantStatus.ACTIVE }
          : announcement.audience === AnnouncementAudience.TRIAL
            ? { plan: TenantPlan.TRIAL, status: { not: TenantStatus.DELETED } }
            : { plan: { not: TenantPlan.TRIAL }, status: TenantStatus.ACTIVE };

    const tenants = await prisma.tenant.findMany({ where, select: { id: true } });
    const dedupeKey = `announcement:${id}`;
    await notificationRepository.createManyForTenants(
      tenants.map((t) => ({
        tenantId: t.id,
        userId: null,
        type: NotificationType.ANNOUNCEMENT,
        level: announcement.level,
        title: announcement.title,
        body: announcement.body,
        dedupeKey,
      })),
    );

    await prisma.platformAnnouncement.update({
      where: { id },
      data: { publishedAt: new Date(), deliveredCount: tenants.length },
    });
    await auditRepository.record({
      action: AuditAction.PLATFORM_ANNOUNCEMENT_PUBLISHED,
      userId: ctx.userId,
      metadata: { announcementId: id, delivered: tenants.length },
    });
    return { delivered: tenants.length };
  },

  async deleteAnnouncement(id: string) {
    const res = await prisma.platformAnnouncement.deleteMany({ where: { id } });
    if (res.count === 0) throw new NotFoundError("Announcement not found");
  },
};
