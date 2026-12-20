/**
 * Review Hub: public customer journey (/rv/<token>).
 * The token is the only credential. The tenant always comes from the token's
 * own database row, never from client input.
 */
import type { PrismaClient } from "@prisma/client";
import { isValidToken, MAX_REVIEW_CHARS, type EventType } from "@/lib/review-hub/constants";
import { validateGoogleReviewUrl } from "@/lib/review-hub/google-url";
import { profileFor } from "@/lib/review-hub/business-profiles";
import { sanitizeSocialLinks, sortSocialLinks, type SocialLink } from "@/lib/review-hub/social-platforms";
import { ConflictError, RateLimitError, ValidationError } from "@/server/utils/errors";
import type { z } from "zod";
import type { approveSchema, eventSchema, FeedbackBody } from "@/server/validators/reviewHub.schema";
import { getDb } from "./db";
import { generateDrafts, ReviewAiError, transformDraft, type AiDeps, type DraftResult } from "./ai.service";
import { enqueueAutomationJob } from "./automation";

export interface PublicTarget {
  tenantId: string;
  business: {
    id: string;
    name: string;
    category: string | null;
    description: string | null;
    logoUrl: string | null;
    defaultLanguage: string;
    googleReviewUrl: string | null;
    services: string[];
    socialLinks: SocialLink[];
  };
  qr: { id: string; campaignId: string | null } | null;
  campaign: { id: string; name: string } | null;
}

function asStrings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

type BusinessRow = {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  logoUrl: string | null;
  defaultLanguage: string;
  googleReviewUrl: string | null;
  services: unknown;
  socialLinks: unknown;
  status: string;
  deletedAt: Date | null;
};

function shapeBusiness(b: BusinessRow): PublicTarget["business"] {
  return {
    id: b.id,
    name: b.name,
    category: b.category,
    description: b.description,
    logoUrl: b.logoUrl,
    defaultLanguage: b.defaultLanguage,
    googleReviewUrl: b.googleReviewUrl,
    services: asStrings(b.services),
    socialLinks: sortSocialLinks(sanitizeSocialLinks(b.socialLinks)),
  };
}

/**
 * Resolves a token to a review QR (active, campaign active) or a business
 * public token. Returns null (-> 404) when anything is missing, inactive or
 * soft-deleted.
 */
export async function resolvePublicTarget(token: string, db?: PrismaClient): Promise<PublicTarget | null> {
  if (!isValidToken(token)) return null;
  const client = await getDb(db);

  const qr = await client.rvQrCode.findFirst({
    where: { token, status: "active", deletedAt: null },
    include: { business: true, campaign: true },
  });
  if (qr) {
    const b = qr.business;
    if (!b || b.deletedAt || b.status !== "active") return null;
    if (qr.campaign && (qr.campaign.deletedAt || qr.campaign.status !== "active")) return null;
    return {
      tenantId: qr.tenantId,
      business: shapeBusiness(b),
      qr: { id: qr.id, campaignId: qr.campaignId },
      campaign: qr.campaign ? { id: qr.campaign.id, name: qr.campaign.name } : null,
    };
  }

  const b = await client.rvBusiness.findFirst({
    where: { publicToken: token, status: "active", deletedAt: null },
  });
  if (!b) return null;
  return { tenantId: b.tenantId, business: shapeBusiness(b), qr: null, campaign: null };
}

export function publicConfig(t: PublicTarget) {
  return {
    business: {
      name: t.business.name,
      category: t.business.category,
      description: t.business.description,
      logoUrl: t.business.logoUrl,
      defaultLanguage: t.business.defaultLanguage,
    },
    campaign: t.campaign ? { name: t.campaign.name } : null,
    googleConfigured: Boolean(t.business.googleReviewUrl && validateGoogleReviewUrl(t.business.googleReviewUrl).valid),
    socialLinks: t.business.socialLinks,
    services: t.business.services.slice(0, 8),
    // Tap-to-select phrases that fit this kind of business. Same set
    // structure for every rating; the customer chooses what is true.
    highlights: profileFor(t.business).highlights,
    maxChars: MAX_REVIEW_CHARS,
  };
}

// ---------- AI ----------
export function aiDailyCap(): number {
  const n = Number(process.env.REVIEW_AI_DAILY_CAP);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 300;
}

async function enforceDailyCap(t: PublicTarget, client: PrismaClient): Promise<void> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const used = await client.rvAiRequest.count({
    where: { businessId: t.business.id, tenantId: t.tenantId, createdAt: { gte: since } },
  });
  if (used >= aiDailyCap()) {
    throw new RateLimitError("Our review helper is busy right now. Please write your review below or try again later.", 3600);
  }
}

async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch {
    return undefined;
  }
}

export async function feedback(
  t: PublicTarget,
  body: FeedbackBody,
  db?: PrismaClient,
  deps: AiDeps = {},
): Promise<{ drafts: string[] }> {
  const client = await getDb(db);
  await enforceDailyCap(t, client);

  const kind = body.mode;
  const inputChars = body.mode === "generate" ? body.feedback.length : body.text.length;
  let result: DraftResult;
  try {
    result =
      body.mode === "generate"
        ? await generateDrafts(
            {
              business: {
                id: t.business.id,
                name: t.business.name,
                category: t.business.category,
                description: t.business.description,
                services: t.business.services,
              },
              rating: body.rating,
              language: body.language,
              feedback: body.feedback,
            },
            deps,
          )
        : await transformDraft(
            { kind: body.mode, text: body.text, language: body.language, rating: body.rating },
            deps,
          );
  } catch (err) {
    // Failed calls still record what the provider billed (e.g. a truncated answer).
    const usage = err instanceof ReviewAiError ? err.usage : { inputTokens: 0, outputTokens: 0 };
    await safe(() =>
      client.rvAiRequest.create({
        data: {
          tenantId: t.tenantId,
          businessId: t.business.id,
          qrCodeId: t.qr?.id ?? null,
          kind,
          language: body.language,
          rating: body.rating,
          inputChars,
          success: false,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          tokensUsed: usage.inputTokens + usage.outputTokens,
          model: err instanceof ReviewAiError ? err.model : null,
          // Error kind only (auth, credits, rate_limit, ...). Never provider text.
          error: (err instanceof ReviewAiError ? err.kind : err instanceof Error ? err.name : "error").slice(0, 300),
        },
      }),
    );
    throw err;
  }

  await safe(() =>
    client.rvAiRequest.create({
      data: {
        tenantId: t.tenantId,
        businessId: t.business.id,
        qrCodeId: t.qr?.id ?? null,
        kind,
        language: body.language,
        rating: body.rating,
        inputChars,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        tokensUsed: result.usage.inputTokens + result.usage.outputTokens,
        model: result.model,
        // A fallback to the customer's own words is not an AI success.
        success: !result.fallback,
        error: result.fallback ? `fallback:${result.fallback}`.slice(0, 300) : null,
        outputCount: result.fallback ? 0 : result.drafts.length,
      },
    }),
  );
  if (body.mode === "generate") {
    if (!result.fallback) {
      await recordEvent(t, { visitorId: body.visitorId, eventType: "ai_generated", rating: body.rating, language: body.language }, client, true);
    }
    if (body.feedback.trim()) {
      await recordEvent(t, { visitorId: body.visitorId, eventType: "feedback_submitted", rating: body.rating, language: body.language }, client, true);
    }
  }
  return { drafts: result.drafts };
}

// ---------- approve ----------
export async function approve(
  t: PublicTarget,
  body: z.infer<typeof approveSchema>,
  db?: PrismaClient,
): Promise<{ jobId: string | null; googleUrl: string }> {
  if (!t.business.googleReviewUrl) {
    throw new ConflictError("CONFLICT", "This business has not set up its Google review link yet.");
  }
  const g = validateGoogleReviewUrl(t.business.googleReviewUrl);
  if (!g.valid || !g.normalized) {
    throw new ConflictError("CONFLICT", "This business has not set up its Google review link yet.");
  }
  const client = await getDb(db);
  const approval = await client.rvApproval.create({
    data: {
      tenantId: t.tenantId,
      businessId: t.business.id,
      campaignId: t.qr?.campaignId ?? null,
      qrCodeId: t.qr?.id ?? null,
      visitorId: body.visitorId,
      rating: body.rating,
      language: body.language,
      feedbackText: body.feedback || null,
      finalText: body.finalText,
      edited: body.edited,
    },
  });
  await recordEvent(t, { visitorId: body.visitorId, eventType: "draft_approved", rating: body.rating, language: body.language }, client, true);
  const job = await safe(() =>
    enqueueAutomationJob({
      tenantId: t.tenantId,
      businessId: t.business.id,
      qrCodeId: t.qr?.id ?? null,
      approvalId: approval.id,
    }),
  );
  return { jobId: job?.jobId ?? null, googleUrl: g.normalized };
}

// ---------- events ----------
const PAGE_VIEW_DEDUPE_MS = 30 * 60 * 1000;

export async function recordEvent(
  t: PublicTarget,
  e: Omit<z.infer<typeof eventSchema>, "jobId" | "eventType"> & { eventType: EventType; jobId?: string },
  db?: PrismaClient,
  internal = false,
): Promise<{ recorded: boolean }> {
  if (!internal && e.eventType === "social_opened") {
    const shown = e.platform && t.business.socialLinks.some((l) => l.platform === e.platform);
    if (!shown) throw new ValidationError("Unknown link");
  }
  try {
    const client = await getDb(db);
    if (e.eventType === "page_view") {
      const dup = await client.rvEvent.findFirst({
        where: {
          tenantId: t.tenantId,
          businessId: t.business.id,
          qrCodeId: t.qr?.id ?? null,
          visitorId: e.visitorId,
          eventType: "page_view",
          createdAt: { gte: new Date(Date.now() - PAGE_VIEW_DEDUPE_MS) },
        },
        select: { id: true },
      });
      if (dup) return { recorded: false };
    }
    await client.rvEvent.create({
      data: {
        tenantId: t.tenantId,
        businessId: t.business.id,
        campaignId: t.qr?.campaignId ?? null,
        qrCodeId: t.qr?.id ?? null,
        visitorId: e.visitorId,
        eventType: e.eventType,
        language: e.language ?? null,
        rating: e.rating ?? null,
        platform: e.eventType === "social_opened" ? (e.platform ?? null) : null,
      },
    });
    return { recorded: true };
  } catch {
    // Analytics must never break the customer journey.
    return { recorded: false };
  }
}