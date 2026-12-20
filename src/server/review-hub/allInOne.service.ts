/**
 * Review Hub: all-in-one QR (/l/<token>).
 */
import type { PrismaClient } from "@prisma/client";
import { isValidToken, UUID_RE } from "@/lib/review-hub/constants";
import { sanitizeSocialLinks, sortSocialLinks, type SocialLink } from "@/lib/review-hub/social-platforms";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import type { AllInOneBody } from "@/server/validators/reviewHub.schema";
import { newPublicToken } from "./origin";
import { getDb } from "./db";
import { resolveBookingTarget } from "./booking";
import type { TenantCtx } from "./business.service";

export type MissingSection = "booking" | "review" | "social";

function fieldError(field: string, message: string): ValidationError {
  return new ValidationError(message, { field, fields: { [field]: message } });
}

export async function createAllInOne(
  ctx: TenantCtx,
  input: AllInOneBody,
  db?: PrismaClient,
): Promise<{ id: string; token: string }> {
  const client = await getDb(db);
  const business = await client.rvBusiness.findFirst({
    where: { id: input.businessId, tenantId: ctx.tenantId, deletedAt: null },
  });
  if (!business) throw new NotFoundError("Business not found");

  if (input.includeLogo && !business.logoUrl) {
    throw fieldError("includeLogo", "Add a logo to this business, or turn off “Include logo”.");
  }
  if (input.showReview && !business.googleReviewUrl) {
    throw fieldError(
      "showReview",
      "Add the Google review link to this business, or turn off the review section.",
    );
  }
  if (input.showSocial && sanitizeSocialLinks(business.socialLinks).length === 0) {
    throw fieldError(
      "showSocial",
      "Add at least one social link to this business, or turn off the Follow us section.",
    );
  }
  if (input.showBooking && !(await resolveBookingTarget(ctx.tenantId))) {
    throw fieldError("showBooking", "Booking is not available yet. Turn off the booking section.");
  }

  const row = await client.rvAllInOneQr.create({
    data: {
      tenantId: ctx.tenantId,
      businessId: business.id,
      label: input.label,
      token: newPublicToken(),
      showBooking: input.showBooking,
      showReview: input.showReview,
      showSocial: input.showSocial,
      fgColor: input.fgColor,
      bgColor: input.bgColor,
      includeLogo: input.includeLogo,
    },
  });
  return { id: row.id, token: row.token };
}

export interface AllInOneRowDto {
  id: string;
  label: string;
  token: string;
  showBooking: boolean;
  showReview: boolean;
  showSocial: boolean;
  fgColor: string;
  bgColor: string;
  includeLogo: boolean;
  scans: number;
  lastScanAt: string | null;
  createdAt: string;
  business: { id: string; name: string; active: boolean };
  socialCount: number;
  missing: MissingSection[];
}

export async function listAllInOne(ctx: TenantCtx, db?: PrismaClient): Promise<AllInOneRowDto[]> {
  const client = await getDb(db);
  const [rows, booking] = await Promise.all([
    client.rvAllInOneQr.findMany({
      where: { tenantId: ctx.tenantId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: { business: true },
    }),
    resolveBookingTarget(ctx.tenantId),
  ]);
  return rows.map((r) => {
    const socialCount = sanitizeSocialLinks(r.business.socialLinks).length;
    const missing: MissingSection[] = [];
    if (r.showBooking && !booking) missing.push("booking");
    if (r.showReview && !r.business.googleReviewUrl) missing.push("review");
    if (r.showSocial && socialCount === 0) missing.push("social");
    return {
      id: r.id,
      label: r.label,
      token: r.token,
      showBooking: r.showBooking,
      showReview: r.showReview,
      showSocial: r.showSocial,
      fgColor: r.fgColor,
      bgColor: r.bgColor,
      includeLogo: r.includeLogo,
      scans: r.scanCount,
      lastScanAt: r.lastScanAt ? r.lastScanAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      business: { id: r.business.id, name: r.business.name, active: r.business.status === "active" && !r.business.deletedAt },
      socialCount,
      missing,
    };
  });
}

export async function allInOneOptions(ctx: TenantCtx) {
  const booking = await resolveBookingTarget(ctx.tenantId);
  return { booking: booking ? { name: booking.name, url: booking.url } : null };
}

export async function removeAllInOne(ctx: TenantCtx, id: string, db?: PrismaClient): Promise<void> {
  if (!UUID_RE.test(id)) throw new NotFoundError("QR code not found");
  const client = await getDb(db);
  const res = await client.rvAllInOneQr.updateMany({
    where: { id, tenantId: ctx.tenantId, deletedAt: null },
    data: { deletedAt: new Date(), status: "inactive" },
  });
  if (res.count === 0) throw new NotFoundError("QR code not found");
}

export async function getAllInOneForImage(ctx: TenantCtx, id: string, db?: PrismaClient) {
  if (!UUID_RE.test(id)) throw new NotFoundError("QR code not found");
  const row = await (await getDb(db)).rvAllInOneQr.findFirst({
    where: { id, tenantId: ctx.tenantId, deletedAt: null },
    include: { business: { select: { logoUrl: true } } },
  });
  if (!row) throw new NotFoundError("QR code not found");
  return row;
}

export interface PublicAllInOne {
  business: { name: string; category: string | null; description: string | null; logoUrl: string | null };
  bookingUrl: string | null;
  reviewUrl: string | null;
  socialLinks: SocialLink[];
}

/**
 * Called from the server component. Returns null (the page 404s) for an
 * invalid token, a missing/inactive/deleted QR or an inactive/deleted business.
 * The tenant is taken from the QR row, never from input.
 */
export async function publicAllInOne(token: string, db?: PrismaClient): Promise<PublicAllInOne | null> {
  if (!isValidToken(token)) return null;
  const client = await getDb(db);
  const qr = await client.rvAllInOneQr.findFirst({
    where: { token, status: "active", deletedAt: null },
    include: { business: true },
  });
  if (!qr) return null;
  const b = qr.business;
  if (!b || b.deletedAt || b.status !== "active") return null;

  // Never let analytics break the page.
  try {
    await client.rvAllInOneQr.update({
      where: { id: qr.id },
      data: { scanCount: { increment: 1 }, lastScanAt: new Date() },
    });
  } catch {
    /* ignore */
  }

  const booking = qr.showBooking ? await resolveBookingTarget(qr.tenantId) : null;
  return {
    business: { name: b.name, category: b.category, description: b.description, logoUrl: b.logoUrl },
    bookingUrl: booking ? booking.url : null,
    reviewUrl: qr.showReview && b.googleReviewUrl ? `/rv/${b.publicToken}` : null,
    socialLinks: qr.showSocial ? sortSocialLinks(sanitizeSocialLinks(b.socialLinks)) : [],
  };
}