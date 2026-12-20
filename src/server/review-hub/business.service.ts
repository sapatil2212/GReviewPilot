/**
 * Review Hub: business management (dashboard side).
 * Tenant identity always comes from the caller's session context.
 * `db` is injectable so the rules can be unit-tested without a database.
 */
import type { Prisma, PrismaClient, RvBusiness } from "@prisma/client";
import { validateGoogleReviewUrl } from "@/lib/review-hub/google-url";
import {
  normalizeSocialLink,
  sanitizeSocialLinks,
  type SocialLink,
  type SocialPlatform,
  PLATFORM,
  isSocialPlatform,
} from "@/lib/review-hub/social-platforms";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import type { BusinessBody } from "@/server/validators/reviewHub.schema";
import { newPublicToken } from "./origin";
import { getDb } from "./db";

export interface TenantCtx {
  tenantId: string;
}

export interface BusinessDto {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  address: string | null;
  website: string | null;
  phone: string | null;
  logoUrl: string | null;
  services: string[];
  defaultLanguage: string;
  googleReviewUrl: string | null;
  socialLinks: SocialLink[];
  status: string;
  publicToken: string;
  createdAt: string;
}

function asStrings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

export function toBusinessDto(b: RvBusiness): BusinessDto {
  return {
    id: b.id,
    name: b.name,
    category: b.category,
    description: b.description,
    address: b.address,
    website: b.website,
    phone: b.phone,
    logoUrl: b.logoUrl,
    services: asStrings(b.services),
    defaultLanguage: b.defaultLanguage,
    googleReviewUrl: b.googleReviewUrl,
    socialLinks: sanitizeSocialLinks(b.socialLinks),
    status: b.status,
    publicToken: b.publicToken,
    createdAt: b.createdAt.toISOString(),
  };
}

/** Rejects duplicates and invalid links; returns the normalised list. */
export function checkSocialLinks(list: Array<{ platform: SocialPlatform; url: string }>): SocialLink[] {
  const seen = new Set<string>();
  const out: SocialLink[] = [];
  for (const item of list) {
    if (!isSocialPlatform(item.platform)) {
      throw new ValidationError("Unknown social platform", { field: "socialLinks" });
    }
    const label = PLATFORM[item.platform].label;
    if (seen.has(item.platform)) {
      const message = `Add only one ${label} link.`;
      throw new ValidationError(message, {
        field: "socialLinks",
        platform: item.platform,
        fields: { socialLinks: message, [`socialLinks.${item.platform}`]: message },
      });
    }
    seen.add(item.platform);
    const r = normalizeSocialLink(item.platform, item.url);
    if (r.error !== undefined) {
      throw new ValidationError(r.error, {
        field: "socialLinks",
        platform: item.platform,
        fields: { socialLinks: r.error, [`socialLinks.${item.platform}`]: r.error },
      });
    }
    out.push({ platform: item.platform, url: r.url });
  }
  return out;
}

function checkGoogleUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const r = validateGoogleReviewUrl(url);
  if (!r.valid || !r.normalized) {
    const message = r.reason ?? "Invalid Google review link";
    throw new ValidationError(message, { field: "googleReviewUrl", fields: { googleReviewUrl: message } });
  }
  return r.normalized;
}

export const businessService = {
  async list(ctx: TenantCtx, db?: PrismaClient): Promise<BusinessDto[]> {
    const rows = await (await getDb(db)).rvBusiness.findMany({
      where: { tenantId: ctx.tenantId, deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toBusinessDto);
  },

  async get(ctx: TenantCtx, id: string, db?: PrismaClient): Promise<BusinessDto> {
    const row = await (await getDb(db)).rvBusiness.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
    });
    if (!row) throw new NotFoundError("Business not found");
    return toBusinessDto(row);
  },

  async create(ctx: TenantCtx, input: BusinessBody, db?: PrismaClient): Promise<BusinessDto> {
    const socialLinks = checkSocialLinks(input.socialLinks ?? []);
    const googleReviewUrl = checkGoogleUrl(input.googleReviewUrl);
    const row = await (await getDb(db)).rvBusiness.create({
      data: {
        tenantId: ctx.tenantId,
        name: input.name,
        category: input.category ?? null,
        description: input.description ?? null,
        address: input.address ?? null,
        website: input.website ?? null,
        phone: input.phone ?? null,
        logoUrl: input.logoUrl ?? null,
        services: input.services ?? [],
        defaultLanguage: input.defaultLanguage,
        googleReviewUrl,
        socialLinks: socialLinks as unknown as Prisma.InputJsonValue,
        status: input.status,
        publicToken: newPublicToken(),
      },
    });
    return toBusinessDto(row);
  },

  async update(
    ctx: TenantCtx,
    id: string,
    input: Partial<BusinessBody>,
    db?: PrismaClient,
  ): Promise<BusinessDto> {
    const client = await getDb(db);
    const existing = await client.rvBusiness.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundError("Business not found");

    const data: Record<string, unknown> = {};
    for (const key of [
      "name", "category", "description", "address", "website", "phone",
      "logoUrl", "defaultLanguage", "status",
    ] as const) {
      if (input[key] !== undefined) data[key] = input[key];
    }
    if (input.services !== undefined) data.services = input.services;
    if (input.socialLinks !== undefined) data.socialLinks = checkSocialLinks(input.socialLinks);
    if (input.googleReviewUrl !== undefined) data.googleReviewUrl = checkGoogleUrl(input.googleReviewUrl);

    const row = await client.rvBusiness.update({ where: { id }, data });
    return toBusinessDto(row);
  },

  /** Soft delete. Printed QR codes of this business start returning 404. */
  async remove(ctx: TenantCtx, id: string, db?: PrismaClient): Promise<void> {
    const client = await getDb(db);
    const existing = await client.rvBusiness.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) throw new NotFoundError("Business not found");
    const now = new Date();
    const gone = { deletedAt: now, status: "inactive" };
    await client.$transaction([
      client.rvBusiness.update({ where: { id }, data: gone }),
      client.rvQrCode.updateMany({ where: { businessId: id, tenantId: ctx.tenantId, deletedAt: null }, data: gone }),
      client.rvAllInOneQr.updateMany({ where: { businessId: id, tenantId: ctx.tenantId, deletedAt: null }, data: gone }),
    ]);
  },

  async defaultLink(ctx: TenantCtx, id: string, db?: PrismaClient): Promise<{ token: string; hasGoogleLink: boolean }> {
    const row = await (await getDb(db)).rvBusiness.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      select: { publicToken: true, googleReviewUrl: true },
    });
    if (!row) throw new NotFoundError("Business not found");
    return { token: row.publicToken, hasGoogleLink: Boolean(row.googleReviewUrl) };
  },

  /** Prefill values from the workspace profile (name, category, website, socials). */
  async fromSetup(ctx: TenantCtx, db?: PrismaClient) {
    const t = await (await getDb(db)).tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { name: true, industry: true, website: true, phone: true, socialLinks: true, language: true },
    });
    if (!t) throw new NotFoundError("Workspace not found");
    const src = (t.socialLinks && typeof t.socialLinks === "object" ? t.socialLinks : {}) as Record<string, unknown>;
    const alias: Record<string, SocialPlatform> = { twitter: "x" };
    const candidates: Array<{ platform: SocialPlatform; url: string }> = [];
    for (const [k, v] of Object.entries(src)) {
      const p = alias[k] ?? k;
      if (isSocialPlatform(p) && typeof v === "string" && v.trim()) candidates.push({ platform: p, url: v });
    }
    return {
      name: t.name,
      category: t.industry,
      website: t.website,
      phone: t.phone,
      socialLinks: sanitizeSocialLinks(candidates),
    };
  },
};