/**
 * QR Code service.
 *
 * Owns creation (with target-URL construction per type), updates,
 * deletion, listing, analytics, and the public scan-recording path.
 *
 * Every QR encodes {APP_URL}/q/{shortCode} so it's dynamic + trackable.
 */

import { AuditAction, Prisma, QrStatus, QrType } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { auditRepository } from "@/server/repositories/audit.repository";
import { locationRepository } from "@/server/repositories/location.repository";
import { qrRepository } from "@/server/repositories/qr.repository";
import { tenantRepository } from "@/server/repositories/tenant.repository";
import { buildGoogleReviewUrl } from "@/server/services/reviewGenerator.service";
import { resolveGoogleReviewTarget } from "@/server/services/google/reviewLink.service";
import { extractRequestContext } from "@/server/middleware/requestContext";
import { env } from "@/server/utils/env";
import { subscriptionService } from "@/server/services/subscription.service";
import {
  buildPagedResult,
  parsePagination,
} from "@/server/utils/pagination";
import {
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import type { AuthContext } from "@/server/auth/requireSession";
import type {
  CreateQrInput,
  ListQrQuery,
  UpdateQrInput,
} from "@/server/validators/qr.schema";

const SHORT_CODE_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // no ambiguous chars

function makeShortCode(len = 7): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += SHORT_CODE_ALPHABET[bytes[i]! % SHORT_CODE_ALPHABET.length];
  }
  return out;
}

async function uniqueShortCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = makeShortCode();
    if (!(await qrRepository.shortCodeExists(code))) return code;
  }
  return makeShortCode(10);
}

function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * The custom-target columns a resolved GOOGLE_REVIEW QR writes. Kept
 * together so `create` and `update` persist exactly the same set and a
 * re-point can't leave half the old business behind.
 */
interface CustomReviewTarget {
  customBusinessName: string | null;
  customCategory: string | null;
  customCity: string | null;
  customPlaceId: string | null;
  customReviewUrl: string;
}

interface ResolvedQrTarget {
  targetUrl: string;
  custom: CustomReviewTarget | null;
}

export const qrCodeService = {
  publicUrlFor(shortCode: string): string {
    return `${env.APP_URL}/q/${shortCode}`;
  },

  /**
   * The AI review funnel for a QR pointed at an unconnected business.
   *
   * Keyed on the short code rather than a slug: there is no Location (and
   * therefore no slug) behind a custom target, and the short code is
   * already unique, already printed on the QR, and already the thing the
   * scan was logged against.
   */
  customFunnelUrlFor(shortCode: string): string {
    return `${env.APP_URL}/qr/${shortCode}`;
  },

  async list(ctx: AuthContext, req: Request, filter: ListQrQuery) {
    const url = new URL(req.url);
    const pagination = parsePagination(url.searchParams);
    const { items, total } = await qrRepository.list({
      tenantId: ctx.tenantId,
      filter,
      pagination,
    });
    return buildPagedResult(
      items.map((q) => ({ ...q, publicUrl: this.publicUrlFor(q.shortCode) })),
      total,
      pagination,
    );
  },

  async getById(ctx: AuthContext, id: string) {
    const qr = await qrRepository.findByIdForTenant(id, ctx.tenantId);
    if (!qr) throw new NotFoundError("QR code not found");
    return { ...qr, publicUrl: this.publicUrlFor(qr.shortCode) };
  },

  async stats(ctx: AuthContext) {
    const [count, agg] = await qrRepository.statsForTenant(ctx.tenantId);
    return {
      totalCodes: count,
      totalScans: agg._sum.scanCount ?? 0,
      totalUniqueScans: agg._sum.uniqueScanCount ?? 0,
    };
  },

  async analytics(ctx: AuthContext, id: string) {
    const qr = await qrRepository.findByIdForTenant(id, ctx.tenantId);
    if (!qr) throw new NotFoundError("QR code not found");
    const data = await qrRepository.analytics(id, ctx.tenantId);
    return {
      qr: {
        id: qr.id,
        label: qr.label,
        type: qr.type,
        scanCount: qr.scanCount,
        uniqueScanCount: qr.uniqueScanCount,
        lastScannedAt: qr.lastScannedAt,
      },
      ...data,
    };
  },

  /**
   * Resolve where a QR should point, given its type + inputs.
   *
   * `shortCode` is needed up front because a custom Google-review target
   * sends scans to our own funnel at /qr/{shortCode} rather than straight
   * to Google.
   */
  async resolveTarget(
    ctx: AuthContext,
    input: CreateQrInput,
    shortCode: string,
  ): Promise<ResolvedQrTarget> {
    switch (input.type) {
      case QrType.GOOGLE_REVIEW: {
        if (input.reviewTarget === "CUSTOM") {
          const place = await resolveGoogleReviewTarget(
            input.customReviewLink!,
            "customReviewLink",
          );
          return {
            // Scans open our AI funnel, which drafts the review and then
            // hands the customer off to the business's Google review page.
            targetUrl: this.customFunnelUrlFor(shortCode),
            custom: {
              // Trust what the user typed over Google's display name — they
              // know which branch they're printing for. Google's name is the
              // fallback when the field was left blank.
              customBusinessName: input.customBusinessName ?? place.name ?? null,
              customCategory: input.customCategory ?? place.category ?? null,
              customCity: input.customCity ?? place.city ?? null,
              customPlaceId: place.placeId,
              customReviewUrl: place.reviewUrl,
            },
          };
        }

        const loc = await locationRepository.findByIdForTenant(
          input.locationId!,
          ctx.tenantId,
        );
        if (!loc) throw new ValidationError("Location not found");
        if (loc.googlePlaceId) {
          return { targetUrl: buildGoogleReviewUrl(loc.googlePlaceId), custom: null };
        }
        // Fall back to our review funnel URL when no Place ID yet.
        const tenant = await tenantRepository.findById(ctx.tenantId);
        return {
          targetUrl: `${env.APP_URL}/review/${tenant?.slug}/${loc.slug}`,
          custom: null,
        };
      }
      case QrType.WHATSAPP: {
        const text = input.whatsappMessage
          ? `?text=${encodeURIComponent(input.whatsappMessage)}`
          : "";
        return {
          targetUrl: `https://wa.me/${input.whatsappNumber}${text}`,
          custom: null,
        };
      }
      default:
        return { targetUrl: normalizeUrl(input.targetUrl!), custom: null };
    }
  },

  async create(ctx: AuthContext, input: CreateQrInput, req: Request) {
    await subscriptionService.assertWithinLimit(ctx, "qrCodes");
    // A custom Google-review target is deliberately location-less, so drop
    // any stale locationId the client may still be holding.
    const isCustomReview =
      input.type === QrType.GOOGLE_REVIEW && input.reviewTarget === "CUSTOM";
    const locationId = isCustomReview ? undefined : input.locationId;

    if (locationId) {
      const loc = await locationRepository.findByIdForTenant(
        locationId,
        ctx.tenantId,
      );
      if (!loc) throw new ValidationError("Location not found");
    }
    // Short code first: a custom target's URL embeds it.
    const shortCode = await uniqueShortCode();
    const resolved = await this.resolveTarget(ctx, input, shortCode);

    const qr = await qrRepository.create({
      tenant: { connect: { id: ctx.tenantId } },
      ...(locationId ? { location: { connect: { id: locationId } } } : {}),
      type: input.type,
      label: input.label,
      targetUrl: resolved.targetUrl,
      shortCode,
      darkColor: input.darkColor ?? null,
      lightColor: input.lightColor ?? null,
      ...(resolved.custom ?? {}),
      createdBy: { connect: { id: ctx.userId } },
    });

    const rc = extractRequestContext(req);
    await auditRepository.record({
      action: AuditAction.QR_CREATED,
      userId: ctx.userId,
      tenantId: ctx.tenantId,
      ipAddress: rc.ipAddress,
      metadata: { qrId: qr.id, type: input.type, shortCode },
    });

    return { ...qr, publicUrl: this.publicUrlFor(qr.shortCode) };
  },

  /**
   * Custom-target columns to write on update.
   *
   * The whole point of a dynamic QR is that a printed code can be
   * re-pointed, so a new link is re-resolved from scratch here — Place ID
   * and enrichment included — rather than patched field by field. Name,
   * category and city can also be corrected on their own without touching
   * the link.
   */
  async resolveCustomUpdate(
    existing: {
      type: QrType;
      shortCode: string;
      locationId: string | null;
      customReviewUrl: string | null;
    },
    input: UpdateQrInput,
  ): Promise<Prisma.QrCodeUpdateInput> {
    if (existing.type !== QrType.GOOGLE_REVIEW) return {};

    const touchesCustom =
      input.customReviewLink !== undefined ||
      input.customBusinessName !== undefined ||
      input.customCategory !== undefined ||
      input.customCity !== undefined;
    if (!touchesCustom) return {};

    if (input.customReviewLink === undefined) {
      // Metadata-only edit. Refuse it on a location-backed QR, where these
      // columns are meaningless and would just be dead data.
      if (!existing.customReviewUrl) {
        throw new ValidationError(
          "This QR points at one of your locations. Paste a Google review link to re-point it at another business.",
          { fields: { customReviewLink: "Required to re-point this QR" } },
        );
      }
      return {
        ...(input.customBusinessName !== undefined
          ? { customBusinessName: input.customBusinessName }
          : {}),
        ...(input.customCategory !== undefined
          ? { customCategory: input.customCategory }
          : {}),
        ...(input.customCity !== undefined ? { customCity: input.customCity } : {}),
      };
    }

    const place = await resolveGoogleReviewTarget(
      input.customReviewLink,
      "customReviewLink",
    );
    return {
      // Re-pointing a location-backed QR at an outside business: detach the
      // location so the two targets can never disagree.
      ...(existing.locationId ? { location: { disconnect: true } } : {}),
      targetUrl: this.customFunnelUrlFor(existing.shortCode),
      customBusinessName: input.customBusinessName ?? place.name ?? null,
      customCategory: input.customCategory ?? place.category ?? null,
      customCity: input.customCity ?? place.city ?? null,
      customPlaceId: place.placeId,
      customReviewUrl: place.reviewUrl,
    };
  },

  async update(ctx: AuthContext, id: string, input: UpdateQrInput, req: Request) {
    const existing = await qrRepository.findByIdForTenant(id, ctx.tenantId);
    if (!existing) throw new NotFoundError("QR code not found");

    if (input.locationId) {
      const loc = await locationRepository.findByIdForTenant(
        input.locationId,
        ctx.tenantId,
      );
      if (!loc) throw new ValidationError("Location not found");
    }

    const data: Prisma.QrCodeUpdateInput = {
      label: input.label,
      status: input.status,
      darkColor: input.darkColor,
      lightColor: input.lightColor,
      ...(input.targetUrl !== undefined
        ? { targetUrl: normalizeUrl(input.targetUrl) }
        : {}),
      ...(input.locationId !== undefined
        ? input.locationId === null
          ? { location: { disconnect: true } }
          : { location: { connect: { id: input.locationId } } }
        : {}),
      ...(await this.resolveCustomUpdate(existing, input)),
    };

    const updated = await qrRepository.update(id, data);
    const rc = extractRequestContext(req);
    await auditRepository.record({
      action: AuditAction.QR_UPDATED,
      userId: ctx.userId,
      tenantId: ctx.tenantId,
      ipAddress: rc.ipAddress,
      metadata: { qrId: id },
    });
    return { ...updated, publicUrl: this.publicUrlFor(updated.shortCode) };
  },

  async remove(ctx: AuthContext, id: string, req: Request) {
    const existing = await qrRepository.findByIdForTenant(id, ctx.tenantId);
    if (!existing) throw new NotFoundError("QR code not found");
    await qrRepository.delete(id);
    const rc = extractRequestContext(req);
    await auditRepository.record({
      action: AuditAction.QR_DELETED,
      userId: ctx.userId,
      tenantId: ctx.tenantId,
      ipAddress: rc.ipAddress,
      metadata: { qrId: id, label: existing.label },
    });
    return { deleted: id };
  },

  /**
   * Public scan handler. Returns the redirect target (or null if the QR
   * is missing/paused). Records the scan with device/country metadata.
   */
  async handleScan(
    shortCode: string,
    req: Request,
    sessionId: string | null,
  ): Promise<{ targetUrl: string } | null> {
    const qr = await qrRepository.findByShortCode(shortCode);
    if (!qr || qr.status !== QrStatus.ACTIVE) return null;

    const rc = extractRequestContext(req);
    const country = readCountry(req);
    let isUnique = true;
    if (sessionId) {
      isUnique = !(await qrRepository.sessionHasScanned(qr.id, sessionId));
    }

    // Best-effort — never block the redirect on a logging failure.
    try {
      await qrRepository.recordScan({
        qrCodeId: qr.id,
        tenantId: qr.tenantId,
        sessionId,
        isUnique,
        ipAddress: rc.ipAddress,
        userAgent: rc.userAgent,
        browser: rc.browser,
        os: rc.os,
        device: rc.device,
        country,
        referrer: req.headers.get("referer") ?? null,
      });
    } catch {
      /* swallow */
    }

    return { targetUrl: qr.targetUrl };
  },
};

/** ISO-2 country from common edge/CDN headers. */
function readCountry(req: Request): string | null {
  return (
    req.headers.get("cf-ipcountry") ||
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("x-country-code") ||
    null
  );
}
