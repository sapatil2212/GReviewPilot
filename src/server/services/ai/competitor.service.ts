/**
 * Competitor intelligence.
 *
 * Owns the tracked-competitor list (CRUD) and the AI competitor-analysis
 * report. Competitor rating + review count are refreshed from the Places API
 * when a Place ID is known, so the comparison uses real public numbers.
 */

import { AiInsightKind, ReviewSource, type Competitor } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { placesGetNew } from "@/server/google/gateway/placesGateway";
import { placesApiEnabled } from "@/server/utils/env";
import { geminiService } from "@/server/services/ai/gemini.service";
import { getCachedInsight, saveInsight } from "./insightCache";
import { NotFoundError, ValidationError } from "@/server/utils/errors";
import { logger } from "@/server/utils/logger";
import type { AuthContext } from "@/server/auth/requireSession";

export interface CompetitorDto {
  id: string;
  name: string;
  placeId: string | null;
  address: string | null;
  city: string | null;
  primaryType: string | null;
  website: string | null;
  rating: number | null;
  reviewCount: number | null;
  note: string | null;
  lastFetchedAt: string | null;
  createdAt: string;
}

function toDto(c: Competitor): CompetitorDto {
  return {
    id: c.id,
    name: c.name,
    placeId: c.placeId,
    address: c.address,
    city: c.city,
    primaryType: c.primaryType,
    website: c.website,
    rating: c.rating ? Number(c.rating) : null,
    reviewCount: c.reviewCount,
    note: c.note,
    lastFetchedAt: c.lastFetchedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
  };
}

interface PlacesSnapshot {
  name?: string;
  address?: string | null;
  city?: string | null;
  primaryType?: string | null;
  website?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  raw?: unknown;
}

async function fetchPlace(placeId: string): Promise<PlacesSnapshot | null> {
  if (!placesApiEnabled) return null;
  const { data } = await placesGetNew<{
    displayName?: { text?: string };
    formattedAddress?: string;
    rating?: number;
    userRatingCount?: number;
    websiteUri?: string;
    primaryTypeDisplayName?: { text?: string };
    addressComponents?: Array<{ longText?: string; types?: string[] }>;
  }>({
    placeId,
    fieldMask:
      "id,displayName,formattedAddress,rating,userRatingCount,websiteUri,primaryTypeDisplayName,addressComponents",
  });
  if (!data) return null;
  const city =
    data.addressComponents?.find((c) => c.types?.includes("locality"))?.longText ?? null;
  return {
    name: data.displayName?.text,
    address: data.formattedAddress ?? null,
    city,
    primaryType: data.primaryTypeDisplayName?.text ?? null,
    website: data.websiteUri ?? null,
    rating: data.rating ?? null,
    reviewCount: data.userRatingCount ?? null,
    raw: data,
  };
}

export const competitorService = {
  async list(ctx: AuthContext): Promise<{ items: CompetitorDto[]; total: number }> {
    const rows = await prisma.competitor.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: "desc" },
    });
    return { items: rows.map(toDto), total: rows.length };
  },

  async create(
    ctx: AuthContext,
    input: {
      name: string;
      placeId?: string;
      city?: string;
      address?: string;
      rating?: number;
      reviewCount?: number;
      website?: string;
      primaryType?: string;
      note?: string;
    },
  ): Promise<CompetitorDto> {
    const count = await prisma.competitor.count({ where: { tenantId: ctx.tenantId } });
    if (count >= 25) {
      throw new ValidationError("You can track up to 25 competitors.");
    }

    let snapshot: PlacesSnapshot | null = null;
    if (input.placeId) {
      snapshot = await fetchPlace(input.placeId).catch((err) => {
        logger.warn("competitor Places fetch failed", {
          err: err instanceof Error ? err.message : String(err),
        });
        return null;
      });
    }

    const created = await prisma.competitor.create({
      data: {
        tenantId: ctx.tenantId,
        name: snapshot?.name ?? input.name,
        placeId: input.placeId ?? null,
        address: snapshot?.address ?? input.address ?? null,
        city: snapshot?.city ?? input.city ?? null,
        primaryType: snapshot?.primaryType ?? input.primaryType ?? null,
        website: snapshot?.website ?? input.website ?? null,
        rating: snapshot?.rating ?? input.rating ?? null,
        reviewCount: snapshot?.reviewCount ?? input.reviewCount ?? null,
        note: input.note ?? null,
        raw: (snapshot?.raw as object) ?? undefined,
        lastFetchedAt: snapshot ? new Date() : null,
        createdById: ctx.userId,
      },
    });
    return toDto(created);
  },

  async refresh(ctx: AuthContext, id: string): Promise<CompetitorDto> {
    const existing = await prisma.competitor.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!existing) throw new NotFoundError("Competitor not found");
    if (!existing.placeId || !placesApiEnabled) {
      throw new ValidationError(
        "This competitor has no Place ID, or Places API is not configured.",
      );
    }
    const snapshot = await fetchPlace(existing.placeId);
    if (!snapshot) throw new ValidationError("Could not fetch competitor data from Google.");
    const updated = await prisma.competitor.update({
      where: { id },
      data: {
        name: snapshot.name ?? existing.name,
        address: snapshot.address ?? existing.address,
        city: snapshot.city ?? existing.city,
        primaryType: snapshot.primaryType ?? existing.primaryType,
        website: snapshot.website ?? existing.website,
        rating: snapshot.rating ?? existing.rating,
        reviewCount: snapshot.reviewCount ?? existing.reviewCount,
        raw: (snapshot.raw as object) ?? undefined,
        lastFetchedAt: new Date(),
      },
    });
    return toDto(updated);
  },

  async remove(ctx: AuthContext, id: string): Promise<void> {
    const res = await prisma.competitor.deleteMany({
      where: { id, tenantId: ctx.tenantId },
    });
    if (res.count === 0) throw new NotFoundError("Competitor not found");
  },

  getCachedAnalysis(tenantId: string, periodDays: number) {
    return getCachedInsight(tenantId, AiInsightKind.COMPETITOR, periodDays, null);
  },

  /** Build the comparison report (tenant vs tracked competitors) + AI narrative. */
  async analysis(ctx: AuthContext, periodDays: number) {
    const [tenant, competitors, avgAgg, googleReviewCount] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: ctx.tenantId }, select: { name: true, industry: true } }),
      prisma.competitor.findMany({ where: { tenantId: ctx.tenantId }, orderBy: { rating: "desc" } }),
      prisma.review.aggregate({ where: { tenantId: ctx.tenantId }, _avg: { starRating: true } }),
      prisma.review.count({ where: { tenantId: ctx.tenantId, source: ReviewSource.GOOGLE } }),
    ]);

    const you = {
      name: tenant?.name ?? "You",
      isYou: true,
      rating: avgAgg._avg.starRating ? Number(avgAgg._avg.starRating.toFixed(2)) : null,
      reviewCount: googleReviewCount,
    };
    const rivals = competitors.map((c) => ({
      name: c.name,
      isYou: false,
      rating: c.rating ? Number(c.rating) : null,
      reviewCount: c.reviewCount,
    }));

    const ranking = [you, ...rivals]
      .filter((r) => r.rating !== null)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    const yourRatingRank = ranking.findIndex((r) => r.isYou) + 1;

    const byReviews = [you, ...rivals]
      .filter((r) => r.reviewCount !== null)
      .sort((a, b) => (b.reviewCount ?? 0) - (a.reviewCount ?? 0));
    const yourVolumeRank = byReviews.findIndex((r) => r.isYou) + 1;

    let narrative: { summary: string; opportunities: string[]; threats: string[] } | null = null;
    if (geminiService.isEnabled() && rivals.length > 0) {
      try {
        narrative = await geminiService.generateJson(
          `You are a competitive-intelligence analyst for local businesses.\n` +
            `Your business: ${JSON.stringify(you)}. Competitors: ${JSON.stringify(rivals)}.\n` +
            `Return JSON { "summary": string (2-3 sentences on positioning), "opportunities": string[] (max 4 ways to gain ground), "threats": string[] (max 4 risks) }.`,
          {
            systemInstruction: "Be specific and actionable. JSON only.",
            temperature: 0.5,
            maxOutputTokens: 900,
          },
        );
      } catch (err) {
        logger.warn("competitor AI narrative failed", {
          err: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const payload = {
      you,
      competitors: rivals,
      ranking: {
        byRating: ranking,
        byReviews,
        yourRatingRank: yourRatingRank || null,
        yourVolumeRank: yourVolumeRank || null,
        totalCompared: ranking.length,
      },
      summary:
        narrative?.summary ??
        (rivals.length === 0
          ? "Add competitors to benchmark your rating and review volume against your local market."
          : `You rank #${yourRatingRank || "?"} of ${ranking.length} by rating in your tracked set.`),
      opportunities: narrative?.opportunities ?? heuristicOpportunities(you, rivals),
      threats: narrative?.threats ?? [],
      placesEnabled: placesApiEnabled,
    };

    return saveInsight({
      tenantId: ctx.tenantId,
      kind: AiInsightKind.COMPETITOR,
      periodDays,
      locationId: null,
      payload,
      source: narrative ? "ai" : "heuristic",
      sampleSize: rivals.length,
      userId: ctx.userId,
    });
  },
};

function heuristicOpportunities(
  you: { rating: number | null; reviewCount: number | null },
  rivals: Array<{ rating: number | null; reviewCount: number | null }>,
): string[] {
  const out: string[] = [];
  const maxRivalReviews = Math.max(0, ...rivals.map((r) => r.reviewCount ?? 0));
  if ((you.reviewCount ?? 0) < maxRivalReviews) {
    out.push(
      `A competitor has ${maxRivalReviews} reviews vs your ${you.reviewCount ?? 0}. Launch a review campaign to close the gap.`,
    );
  }
  const maxRivalRating = Math.max(0, ...rivals.map((r) => r.rating ?? 0));
  if ((you.rating ?? 0) < maxRivalRating) {
    out.push(
      `Top competitor rating is ${maxRivalRating}★ vs your ${you.rating ?? 0}★. Focus on service quality and replying to feedback.`,
    );
  }
  if (out.length === 0) out.push("You lead your tracked competitors — keep the momentum with consistent activity.");
  return out;
}
