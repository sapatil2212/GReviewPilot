/**
 * GET/POST /api/qr/review/[code]
 *
 * PUBLIC. Backs the AI review funnel for a QR code pointed at a business
 * that isn't connected to this workspace (no Location row, no OAuth link) —
 * the "custom" target on a Google-review QR.
 *
 * Same request/response contract as
 * /api/review/[tenantSlug]/[locationSlug] so both funnels are driven by the
 * one <ReviewFunnel /> component:
 *
 *   GET                            → business info + final googleReviewUrl
 *   POST { step }                   → funnel event
 *   POST { starRating, sessionId }  → AI review options
 *   POST { action: "feedback" }     → private feedback (1-3★ branch)
 *
 * Keyed on the QR's short code, which is what's actually printed. The scan
 * itself was already logged by /q/[code] before redirecting here.
 */

import { type NextRequest } from "next/server";
import { QrStatus, QrType } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { generateReviewOptions } from "@/server/services/reviewGenerator.service";
import { handleError, ok, fail } from "@/server/utils/response";
import { notificationService } from "@/server/services/notification.service";
import { z } from "zod";

export const runtime = "nodejs";

const generateSchema = z.object({
  starRating: z.coerce.number().int().min(1).max(5),
  hint: z.string().trim().max(100).optional(),
  sessionId: z.string().min(1).max(100),
  count: z.coerce.number().int().min(1).max(5).optional().default(3),
});

const trackSchema = z.object({
  step: z.enum([
    "PAGE_VIEW",
    "STAR_SELECTED",
    "REVIEW_GENERATED",
    "REVIEW_COPIED",
    "REDIRECTED_TO_GOOGLE",
  ]),
  starRating: z.coerce.number().int().min(1).max(5).optional(),
  sessionId: z.string().min(1).max(100),
});

const feedbackSchema = z.object({
  action: z.literal("feedback"),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(1).max(5000),
  customerName: z.string().trim().max(200).optional(),
  customerPhone: z.string().trim().max(30).optional(),
  customerEmail: z.string().trim().email().max(255).optional().or(z.literal("")),
  sessionId: z.string().min(1).max(100),
});

/**
 * Load the QR behind this funnel.
 *
 * Only an ACTIVE Google-review QR with a resolved `customReviewUrl` qualifies.
 * Anything else (paused, wrong type, location-backed) has no business being
 * served here, and we say "not available" rather than explaining which —
 * the caller is an anonymous customer, not the owner.
 */
async function loadCustomQr(code: string) {
  const qr = await prisma.qrCode.findUnique({
    where: { shortCode: code },
    select: {
      id: true,
      tenantId: true,
      status: true,
      type: true,
      customBusinessName: true,
      customCategory: true,
      customCity: true,
      customReviewUrl: true,
    },
  });
  if (
    !qr ||
    qr.status !== QrStatus.ACTIVE ||
    qr.type !== QrType.GOOGLE_REVIEW ||
    !qr.customReviewUrl
  ) {
    return null;
  }
  return qr;
}

function clientIp(req: NextRequest): string | null {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const qr = await loadCustomQr(code);
    if (!qr) {
      return fail("NOT_FOUND", "This review link isn't available", { status: 404 });
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: qr.tenantId },
      select: { logo: true, industry: true },
    });

    const name = qr.customBusinessName ?? "this business";

    return ok({
      business: {
        name,
        slug: code,
        logo: tenant?.logo ?? null,
        industry: tenant?.industry ?? null,
        description: null,
        category: qr.customCategory,
      },
      location: {
        id: qr.id,
        name,
        slug: code,
        city: qr.customCity ?? "",
        country: "",
      },
      // No local review history exists for an unconnected business, so the
      // funnel simply omits the rating trust badge.
      stats: { averageRating: null, totalReviews: 0 },
      googleReviewUrl: qr.customReviewUrl,
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const qr = await loadCustomQr(code);
    if (!qr) {
      return fail("NOT_FOUND", "This review link isn't available", { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const ipAddress = clientIp(req);

    // Private feedback (1-3★ branch). Attributed to the tenant that owns
    // the QR, with no locationId — there is no location behind it.
    if (body && typeof body === "object" && body.action === "feedback") {
      const input = feedbackSchema.parse(body);
      const createdFeedback = await prisma.privateFeedback.create({
        data: {
          tenantId: qr.tenantId,
          locationId: null,
          // The only handle back to which business this is about.
          sourceQrCodeId: qr.id,
          rating: input.rating,
          comment: input.comment,
          customerName: input.customerName || null,
          customerPhone: input.customerPhone || null,
          customerEmail: input.customerEmail || null,
          sessionId: input.sessionId,
          ipAddress,
        },
      });
      void notificationService.privateFeedback({
        tenantId: qr.tenantId,
        feedbackId: createdFeedback.id,
        rating: input.rating,
      });
      await prisma.reviewFunnelEvent.create({
        data: {
          tenantId: qr.tenantId,
          locationId: null,
          step: "PRIVATE_FEEDBACK",
          starRating: input.rating,
          sessionId: input.sessionId,
          ipAddress,
          userAgent: req.headers.get("user-agent"),
          metadata: { qrCodeId: qr.id, shortCode: code },
        },
      });
      return ok({ received: true });
    }

    // Funnel step tracking.
    if (body && typeof body === "object" && "step" in body) {
      const input = trackSchema.parse(body);
      await prisma.reviewFunnelEvent.create({
        data: {
          tenantId: qr.tenantId,
          locationId: null,
          step: input.step,
          starRating: input.starRating ?? null,
          sessionId: input.sessionId,
          ipAddress,
          userAgent: req.headers.get("user-agent"),
          referrer: req.headers.get("referer") ?? null,
          // Without a locationId these events would be indistinguishable
          // from each other in reporting; the short code is the only handle
          // back to which printed code produced them.
          metadata: { qrCodeId: qr.id, shortCode: code },
        },
      });
      return ok({ tracked: true });
    }

    // Generate flow.
    const input = generateSchema.parse(body);
    const result = await generateReviewOptions(
      {
        businessName: qr.customBusinessName ?? "this business",
        category: qr.customCategory,
        starRating: input.starRating,
        locationCity: qr.customCity,
        customerHint: input.hint,
        // The GeneratedReviewText uniqueness ledger is keyed on locationId,
        // which a custom target doesn't have. Options are still de-duplicated
        // within each batch; they just aren't remembered across scans.
        avoidTexts: null,
      },
      input.count,
    );

    await prisma.reviewFunnelEvent.create({
      data: {
        tenantId: qr.tenantId,
        locationId: null,
        step: "REVIEW_GENERATED",
        starRating: input.starRating,
        sessionId: input.sessionId,
        ipAddress,
        userAgent: req.headers.get("user-agent"),
        referrer: req.headers.get("referer") ?? null,
        metadata: { qrCodeId: qr.id, shortCode: code },
      },
    });

    return ok({
      options: result.options,
      starRating: input.starRating,
      source: result.source,
      googleReviewUrl: qr.customReviewUrl,
    });
  } catch (err) {
    return handleError(err);
  }
}
