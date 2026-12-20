/**
 * Review Hub: review-only QR codes (/rv/<token>).
 */
import type { PrismaClient } from "@prisma/client";
import { UUID_RE } from "@/lib/review-hub/constants";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import type { ReviewQrBody } from "@/server/validators/reviewHub.schema";
import type { z } from "zod";
import type { reviewQrPatchSchema } from "@/server/validators/reviewHub.schema";
import { newPublicToken } from "./origin";
import { getDb } from "./db";
import type { TenantCtx } from "./business.service";

function fieldError(field: string, message: string): ValidationError {
  return new ValidationError(message, { field, fields: { [field]: message } });
}

export interface ReviewQrDto {
  id: string;
  label: string;
  token: string;
  placement: string | null;
  fgColor: string;
  bgColor: string;
  includeLogo: boolean;
  status: string;
  campaignId: string | null;
  scans: number;
  opens: number;
  createdAt: string;
  business: { id: string; name: string; active: boolean; hasGoogleLink: boolean };
}

export async function createReviewQr(
  ctx: TenantCtx,
  input: ReviewQrBody,
  db?: PrismaClient,
): Promise<{ id: string; token: string }> {
  const client = await getDb(db);
  const business = await client.rvBusiness.findFirst({
    where: { id: input.businessId, tenantId: ctx.tenantId, deletedAt: null },
  });
  if (!business) throw new NotFoundError("Business not found");
  if (!business.googleReviewUrl) {
    throw fieldError("businessId", "Add the Google review link to this business before creating a review QR.");
  }
  if (input.includeLogo && !business.logoUrl) {
    throw fieldError("includeLogo", "Add a logo to this business, or turn off “Include logo”.");
  }
  if (input.campaignId) {
    const c = await client.rvCampaign.findFirst({
      where: { id: input.campaignId, tenantId: ctx.tenantId, businessId: business.id, deletedAt: null },
      select: { id: true },
    });
    if (!c) throw fieldError("campaignId", "Campaign not found for this business.");
  }
  const row = await client.rvQrCode.create({
    data: {
      tenantId: ctx.tenantId,
      businessId: business.id,
      campaignId: input.campaignId ?? null,
      label: input.label,
      placement: input.placement ?? null,
      token: newPublicToken(),
      fgColor: input.fgColor,
      bgColor: input.bgColor,
      includeLogo: input.includeLogo,
    },
  });
  return { id: row.id, token: row.token };
}

export async function listReviewQr(ctx: TenantCtx, db?: PrismaClient): Promise<ReviewQrDto[]> {
  const client = await getDb(db);
  const rows = await client.rvQrCode.findMany({
    where: { tenantId: ctx.tenantId, deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { business: true },
  });
  const counts = new Map<string, { scans: number; opens: number }>();
  if (rows.length) {
    try {
      const grouped = await client.rvEvent.groupBy({
        by: ["qrCodeId", "eventType"],
        where: {
          tenantId: ctx.tenantId,
          qrCodeId: { in: rows.map((r) => r.id) },
          eventType: { in: ["page_view", "google_opened"] },
        },
        _count: { _all: true },
      });
      for (const g of grouped) {
        if (!g.qrCodeId) continue;
        const c = counts.get(g.qrCodeId) ?? { scans: 0, opens: 0 };
        if (g.eventType === "page_view") c.scans = g._count._all;
        else c.opens = g._count._all;
        counts.set(g.qrCodeId, c);
      }
    } catch {
      /* analytics must not break the list */
    }
  }
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    token: r.token,
    placement: r.placement,
    fgColor: r.fgColor,
    bgColor: r.bgColor,
    includeLogo: r.includeLogo,
    status: r.status,
    campaignId: r.campaignId,
    scans: counts.get(r.id)?.scans ?? 0,
    opens: counts.get(r.id)?.opens ?? 0,
    createdAt: r.createdAt.toISOString(),
    business: {
      id: r.business.id,
      name: r.business.name,
      active: r.business.status === "active" && !r.business.deletedAt,
      hasGoogleLink: Boolean(r.business.googleReviewUrl),
    },
  }));
}

export async function updateReviewQr(
  ctx: TenantCtx,
  id: string,
  patch: z.infer<typeof reviewQrPatchSchema>,
  db?: PrismaClient,
): Promise<void> {
  if (!UUID_RE.test(id)) throw new NotFoundError("QR code not found");
  const client = await getDb(db);
  const row = await client.rvQrCode.findFirst({
    where: { id, tenantId: ctx.tenantId, deletedAt: null },
    include: { business: { select: { logoUrl: true } } },
  });
  if (!row) throw new NotFoundError("QR code not found");
  if (patch.includeLogo && !row.business.logoUrl) {
    throw fieldError("includeLogo", "Add a logo to this business, or turn off “Include logo”.");
  }
  await client.rvQrCode.update({ where: { id }, data: patch });
}

export async function removeReviewQr(ctx: TenantCtx, id: string, db?: PrismaClient): Promise<void> {
  if (!UUID_RE.test(id)) throw new NotFoundError("QR code not found");
  const res = await (await getDb(db)).rvQrCode.updateMany({
    where: { id, tenantId: ctx.tenantId, deletedAt: null },
    data: { deletedAt: new Date(), status: "inactive" },
  });
  if (res.count === 0) throw new NotFoundError("QR code not found");
}

export async function getReviewQrForImage(ctx: TenantCtx, id: string, db?: PrismaClient) {
  if (!UUID_RE.test(id)) throw new NotFoundError("QR code not found");
  const row = await (await getDb(db)).rvQrCode.findFirst({
    where: { id, tenantId: ctx.tenantId, deletedAt: null },
    include: { business: { select: { logoUrl: true } } },
  });
  if (!row) throw new NotFoundError("QR code not found");
  return row;
}