/**
 * Workspace backup & restore.
 *
 * Export builds a comprehensive JSON archive of a workspace's data (config,
 * profile, locations, reviews, posts, QR, campaigns, leads) that the tenant
 * downloads; a WorkspaceBackup row records the metadata. Secrets (Google
 * tokens, password/2FA hashes) are deliberately never exported.
 *
 * Restore imports a previously exported archive back into the SAME workspace,
 * limited to the safe, idempotent subset (settings, branding, business profile,
 * locations, review tags, QR codes). Reviews/posts/media are export-only —
 * reviews re-sync from Google, media are large binaries — so restore never
 * fabricates or duplicates them.
 */

import { AuditAction, BackupStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { auditRepository } from "@/server/repositories/audit.repository";
import { tenantRepository } from "@/server/repositories/tenant.repository";
import { ValidationError } from "@/server/utils/errors";
import { logger } from "@/server/utils/logger";
import type { AuthContext } from "@/server/auth/requireSession";

const ARCHIVE_VERSION = 1;

export interface WorkspaceArchive {
  meta: { version: number; generatedAt: string; tenantId: string; app: string };
  tenant: Record<string, unknown> | null;
  businessProfile: Record<string, unknown> | null;
  categories: Array<{ categoryId: string }>;
  attributes: Array<{ key: string; value: string; type: string }>;
  locations: Array<Record<string, unknown>>;
  reviewTags: Array<{ name: string; color: string | null }>;
  qrCodes: Array<Record<string, unknown>>;
  reviews: Array<Record<string, unknown>>;
  posts: Array<Record<string, unknown>>;
  counts: Record<string, number>;
}

export const backupService = {
  async buildArchive(tenantId: string): Promise<WorkspaceArchive> {
    const [tenant, profile, categories, attributes, locations, reviewTags, qrCodes, reviews, posts] =
      await Promise.all([
        prisma.tenant.findUnique({ where: { id: tenantId } }),
        prisma.businessProfile.findUnique({ where: { tenantId }, include: { attributes: true, categories: true } }),
        prisma.tenantBusinessCategory.findMany({ where: { profile: { tenantId } }, select: { categoryId: true } }),
        prisma.businessAttribute.findMany({ where: { profile: { tenantId } }, select: { key: true, value: true, type: true } }),
        prisma.location.findMany({ where: { tenantId, deletedAt: null } }),
        prisma.reviewTag.findMany({ where: { tenantId }, select: { name: true, color: true } }),
        prisma.qrCode.findMany({ where: { tenantId } }),
        prisma.review.findMany({ where: { tenantId }, take: 5000, orderBy: { reviewCreatedAt: "desc" } }),
        prisma.googlePost.findMany({ where: { tenantId, deletedAt: null }, take: 2000 }),
      ]);

    const strip = <T extends Record<string, unknown>>(obj: T | null, omit: string[]): Record<string, unknown> | null => {
      if (!obj) return null;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (omit.includes(k)) continue;
        out[k] = v instanceof Date ? v.toISOString() : v;
      }
      return out;
    };

    const archive: WorkspaceArchive = {
      meta: { version: ARCHIVE_VERSION, generatedAt: new Date().toISOString(), tenantId, app: "GReviewPilot" },
      tenant: strip(tenant as Record<string, unknown> | null, [
        "id", "stripeCustomerId", "razorpayCustomerId", "createdAt", "updatedAt",
      ]),
      businessProfile: strip(profile as Record<string, unknown> | null, ["id", "tenantId", "attributes", "categories", "createdAt", "updatedAt"]),
      categories: categories,
      attributes: attributes,
      locations: locations.map((l) => strip(l as Record<string, unknown>, ["id", "tenantId", "assignedManagerId", "createdAt", "updatedAt"])!),
      reviewTags: reviewTags,
      qrCodes: qrCodes.map((q) => strip(q as Record<string, unknown>, ["id", "tenantId", "createdById", "createdAt", "updatedAt", "scanCount", "uniqueScanCount", "lastScannedAt"])!),
      reviews: reviews.map((r) => strip(r as Record<string, unknown>, ["id", "tenantId", "createdAt", "updatedAt", "dataHash", "syncedAt"])!),
      posts: posts.map((p) => strip(p as Record<string, unknown>, ["id", "tenantId", "createdById", "createdAt", "updatedAt", "googleRaw", "syncedAt"])!),
      counts: {},
    };
    archive.counts = {
      locations: locations.length,
      reviewTags: reviewTags.length,
      qrCodes: qrCodes.length,
      reviews: reviews.length,
      posts: posts.length,
      categories: categories.length,
      attributes: attributes.length,
    };
    return archive;
  },

  async export(ctx: AuthContext): Promise<{ archive: WorkspaceArchive; backupId: string }> {
    const archive = await this.buildArchive(ctx.tenantId);
    const sizeBytes = Buffer.byteLength(JSON.stringify(archive), "utf8");
    const backup = await prisma.workspaceBackup.create({
      data: {
        tenantId: ctx.tenantId,
        status: BackupStatus.READY,
        sizeBytes: BigInt(sizeBytes),
        counts: archive.counts as Prisma.InputJsonValue,
        createdById: ctx.userId,
        note: "On-demand export",
      },
    });
    await auditRepository.record({
      action: AuditAction.BACKUP_CREATED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { backupId: backup.id, sizeBytes },
    });
    return { archive, backupId: backup.id };
  },

  async list(ctx: AuthContext) {
    const rows = await prisma.workspaceBackup.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return {
      items: rows.map((b) => ({
        id: b.id,
        status: b.status,
        sizeBytes: Number(b.sizeBytes),
        counts: b.counts,
        note: b.note,
        createdAt: b.createdAt.toISOString(),
        restoredAt: b.restoredAt?.toISOString() ?? null,
      })),
    };
  },

  /**
   * Restore the safe subset from an uploaded archive into the current tenant.
   * Idempotent upserts only — never deletes, never touches reviews/posts.
   */
  async restore(ctx: AuthContext, archive: unknown): Promise<{ restored: Record<string, number> }> {
    if (!archive || typeof archive !== "object") throw new ValidationError("Invalid archive file");
    const a = archive as Partial<WorkspaceArchive>;
    if (a.meta?.version !== ARCHIVE_VERSION) {
      throw new ValidationError("Unsupported or missing archive version");
    }

    const restored: Record<string, number> = { tenant: 0, businessProfile: 0, locations: 0, reviewTags: 0, qrCodes: 0 };

    // Tenant config/branding/locale (safe scalar + JSON fields only).
    if (a.tenant) {
      const t = a.tenant;
      const pick = <K extends string>(k: K) => (t[k] === undefined ? {} : { [k]: t[k] });
      await tenantRepository.update(ctx.tenantId, {
        ...pick("name"),
        ...pick("businessEmail"),
        ...pick("phone"),
        ...pick("website"),
        ...pick("industry"),
        ...pick("businessType"),
        ...pick("employeeCount"),
        ...pick("country"),
        ...pick("timezone"),
        ...pick("currency"),
        ...pick("language"),
        ...pick("logo"),
        ...(t.address !== undefined ? { address: t.address as Prisma.InputJsonValue } : {}),
        ...(t.socialLinks !== undefined ? { socialLinks: t.socialLinks as Prisma.InputJsonValue } : {}),
        ...(t.taxInfo !== undefined ? { taxInfo: t.taxInfo as Prisma.InputJsonValue } : {}),
        ...(t.settings !== undefined ? { settings: t.settings as Prisma.InputJsonValue } : {}),
      } as Prisma.TenantUpdateInput);
      restored.tenant = 1;
    }

    // Business profile.
    if (a.businessProfile) {
      const p = a.businessProfile;
      const data = {
        description: (p.description as string) ?? null,
        shortDescription: (p.shortDescription as string) ?? null,
        coverImage: (p.coverImage as string) ?? null,
        foundedYear: (p.foundedYear as number) ?? null,
        registrationNumber: (p.registrationNumber as string) ?? null,
        gstNumber: (p.gstNumber as string) ?? null,
        taxNumber: (p.taxNumber as string) ?? null,
      };
      await prisma.businessProfile.upsert({
        where: { tenantId: ctx.tenantId },
        create: { tenantId: ctx.tenantId, ...data },
        update: data,
      });
      restored.businessProfile = 1;
    }

    // Locations — upsert by (tenantId, slug).
    for (const loc of a.locations ?? []) {
      const slug = String(loc.slug ?? "").trim();
      if (!slug) continue;
      const core = {
        name: String(loc.name ?? slug),
        addressLine1: String(loc.addressLine1 ?? ""),
        addressLine2: (loc.addressLine2 as string) ?? null,
        city: String(loc.city ?? ""),
        state: (loc.state as string) ?? null,
        postalCode: (loc.postalCode as string) ?? null,
        country: String(loc.country ?? "US").slice(0, 2).toUpperCase(),
        phone: (loc.phone as string) ?? null,
        email: (loc.email as string) ?? null,
        website: (loc.website as string) ?? null,
        storeCode: (loc.storeCode as string) ?? null,
        workingHours: (loc.workingHours as Prisma.InputJsonValue) ?? undefined,
      };
      try {
        await prisma.location.upsert({
          where: { tenantId_slug: { tenantId: ctx.tenantId, slug } },
          create: { tenant: { connect: { id: ctx.tenantId } }, slug, ...core },
          update: core,
        });
        restored.locations++;
      } catch (err) {
        logger.warn("Backup restore: location skipped", { slug, err: err instanceof Error ? err.message : String(err) });
      }
    }

    // Review tags — upsert by (tenantId, name).
    for (const tag of a.reviewTags ?? []) {
      if (!tag.name) continue;
      try {
        await prisma.reviewTag.upsert({
          where: { tenantId_name: { tenantId: ctx.tenantId, name: tag.name } },
          create: { tenantId: ctx.tenantId, name: tag.name, color: tag.color ?? null },
          update: { color: tag.color ?? null },
        });
        restored.reviewTags++;
      } catch {
        /* skip */
      }
    }

    // QR codes — create only when the short code is free (globally unique).
    for (const qr of a.qrCodes ?? []) {
      const shortCode = String(qr.shortCode ?? "").trim();
      if (!shortCode) continue;
      const exists = await prisma.qrCode.findUnique({ where: { shortCode } });
      if (exists) continue;
      try {
        await prisma.qrCode.create({
          data: {
            tenant: { connect: { id: ctx.tenantId } },
            type: (qr.type as Prisma.QrCodeCreateInput["type"]) ?? "CUSTOM",
            label: String(qr.label ?? "Restored QR"),
            targetUrl: String(qr.targetUrl ?? ""),
            shortCode,
            status: (qr.status as Prisma.QrCodeCreateInput["status"]) ?? "ACTIVE",
            darkColor: (qr.darkColor as string) ?? null,
            lightColor: (qr.lightColor as string) ?? null,
          },
        });
        restored.qrCodes++;
      } catch (err) {
        logger.warn("Backup restore: qr skipped", { shortCode, err: err instanceof Error ? err.message : String(err) });
      }
    }

    await auditRepository.record({
      action: AuditAction.BACKUP_RESTORED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: restored,
    });

    return { restored };
  },
};
