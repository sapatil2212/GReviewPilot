/**
 * Platform admin validators (settings, CMS content, announcements) + super-admin ops.
 */

import { AnnouncementAudience, PlatformContentStatus, TenantPlan } from "@prisma/client";
import { z } from "zod";

export const setSettingSchema = z.object({
  key: z.string().trim().min(1).max(150),
  value: z.any(),
});

export const upsertContentSchema = z.object({
  key: z.string().trim().min(1).max(150),
  title: z.string().trim().max(300).optional(),
  type: z.string().trim().max(60).optional(),
  body: z.any(),
  status: z.nativeEnum(PlatformContentStatus).optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(5000),
  level: z.enum(["INFO", "SUCCESS", "WARNING", "CRITICAL"]).optional(),
  audience: z.nativeEnum(AnnouncementAudience).optional(),
  expiresAt: z.string().datetime().optional(),
});

export const setTenantPlanSchema = z.object({
  plan: z.nativeEnum(TenantPlan),
});

export const impersonateSchema = z.object({
  tenantId: z.string().cuid(),
});
