/**
 * Advanced AI insights.
 *
 * A family of report generators that share one design (see reviewInsights):
 *   1. compute deterministic facts from the database — always works,
 *   2. optionally pass them through Gemini for a narrative,
 *   3. fall back to a heuristic narrative when AI is off/unavailable,
 *   4. cache the result in AiInsight, keyed by kind + period + location.
 *
 * Covered kinds: HEALTH_SCORE, ACTION_CENTER, BUSINESS_COACH, PHOTO_ANALYSIS,
 * MARKETING_CALENDAR, WEBSITE_AUDIT, REPUTATION_ALERT. Competitor intelligence
 * lives in competitor.service.ts (it owns CRUD + Places lookups).
 */

import {
  AiInsightKind,
  MediaCategory,
  NotificationLevel,
  NotificationType,
  PostStatus,
} from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { geminiService } from "@/server/services/ai/gemini.service";
import { notificationService } from "@/server/services/notification.service";
import {
  IMPRESSION_METRICS,
  locationMetricRepository,
} from "@/server/repositories/locationMetric.repository";
import { getCachedInsight, saveInsight } from "./insightCache";
import { logger } from "@/server/utils/logger";
import { PerformanceMetric } from "@prisma/client";

// ---------------------------------------------------------------------------
// Shared fact gathering
// ---------------------------------------------------------------------------

interface BusinessFacts {
  businessName: string;
  businessType: string | null;
  periodDays: number;
  totalReviews: number;
  averageRating: number;
  replyRate: number;
  reviewsThisPeriod: number;
  reviewsPrevPeriod: number;
  negativeUnanswered: number;
  ratingThisPeriod: number;
  ratingPrevPeriod: number;
  newFeedback: number;
  postsPublishedThisPeriod: number;
  qrScansThisPeriod: number;
  funnelViews: number;
  funnelRedirects: number;
  newLeads: number;
  profile: {
    filled: number;
    total: number;
    missing: string[];
  };
  performance: {
    hasData: boolean;
    profileViews: number;
    calls: number;
    websiteClicks: number;
    directionRequests: number;
  };
  media: {
    total: number;
    byCategory: Record<string, number>;
  };
  locationCount: number;
}

async function gatherFacts(
  tenantId: string,
  periodDays: number,
  locationId?: string | null,
): Promise<BusinessFacts> {
  const now = Date.now();
  const from = new Date(now - periodDays * 86_400_000);
  const prevFrom = new Date(now - 2 * periodDays * 86_400_000);
  const locFilter = locationId ? { locationId } : {};
  const base = { tenantId, ...locFilter };

  const [
    tenant,
    profile,
    totalReviews,
    avgAgg,
    repliedCount,
    negativeUnanswered,
    curAgg,
    prevAgg,
    newFeedback,
    postsPublished,
    qrScans,
    funnelViews,
    funnelRedirects,
    newLeads,
    mediaGroups,
    locationCount,
    activeLocationSample,
  ] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tenantId } }),
    prisma.businessProfile.findUnique({ where: { tenantId } }),
    prisma.review.count({ where: base }),
    prisma.review.aggregate({ where: base, _avg: { starRating: true } }),
    prisma.review.count({ where: { ...base, replies: { some: { deletedAt: null } } } }),
    prisma.review.count({
      where: {
        ...base,
        starRating: { lte: 3 },
        replies: { none: { deletedAt: null } },
        isArchived: false,
      },
    }),
    prisma.review.aggregate({
      where: { ...base, reviewCreatedAt: { gte: from } },
      _avg: { starRating: true },
      _count: { _all: true },
    }),
    prisma.review.aggregate({
      where: { ...base, reviewCreatedAt: { gte: prevFrom, lt: from } },
      _avg: { starRating: true },
      _count: { _all: true },
    }),
    prisma.privateFeedback.count({ where: { ...base, createdAt: { gte: from } } }),
    prisma.googlePost.count({
      where: { tenantId, status: PostStatus.PUBLISHED, publishedAt: { gte: from }, ...locFilter },
    }),
    prisma.qrScan.count({ where: { tenantId, createdAt: { gte: from } } }),
    prisma.reviewFunnelEvent.count({
      where: { tenantId, step: "PAGE_VIEW", createdAt: { gte: from }, ...locFilter },
    }),
    prisma.reviewFunnelEvent.count({
      where: { tenantId, step: "REDIRECTED_TO_GOOGLE", createdAt: { gte: from }, ...locFilter },
    }),
    prisma.siteFormSubmission.count({
      where: { tenantId, createdAt: { gte: from }, status: { not: "SPAM" } },
    }),
    prisma.mediaAsset.groupBy({
      by: ["category"],
      where: { tenantId, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.location.count({ where: { tenantId, deletedAt: null } }),
    prisma.location.findFirst({
      where: { tenantId, deletedAt: null },
      select: { workingHours: true, phone: true },
    }),
  ]);

  const perfTotals = await locationMetricRepository.totalsByMetric({
    tenantId,
    from,
    to: new Date(),
    locationId: locationId ?? undefined,
  });
  const perfSum = (metrics: PerformanceMetric[]) =>
    perfTotals
      .filter((r) => metrics.includes(r.metric))
      .reduce((a, r) => a + (r._sum.value ?? 0), 0);

  // Profile completeness — the fields a strong listing should carry.
  const checks: Array<[string, boolean]> = [
    ["Logo", Boolean(tenant?.logo)],
    ["Phone", Boolean(tenant?.phone)],
    ["Website", Boolean(tenant?.website)],
    ["Business address", Boolean(tenant?.address)],
    ["Business description", Boolean(profile?.description)],
    ["Primary category", Boolean(profile?.primaryCategoryId)],
    ["At least one location", locationCount > 0],
    ["Working hours", Boolean(activeLocationSample?.workingHours)],
    ["Location phone", Boolean(activeLocationSample?.phone)],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);

  const byCategory: Record<string, number> = {};
  for (const g of mediaGroups) byCategory[g.category] = g._count._all;
  const mediaTotal = mediaGroups.reduce((a, g) => a + g._count._all, 0);

  const perfProfileViews = perfSum(IMPRESSION_METRICS);
  const perfCalls = perfSum([PerformanceMetric.CALL_CLICKS]);
  const perfWebsite = perfSum([PerformanceMetric.WEBSITE_CLICKS]);
  const perfDirections = perfSum([PerformanceMetric.BUSINESS_DIRECTION_REQUESTS]);

  return {
    businessName: tenant?.name ?? "this business",
    businessType: tenant?.industry ?? profile?.shortDescription ?? null,
    periodDays,
    totalReviews,
    averageRating: avgAgg._avg.starRating ? Number(avgAgg._avg.starRating.toFixed(2)) : 0,
    replyRate: totalReviews > 0 ? Math.round((repliedCount / totalReviews) * 100) : 0,
    reviewsThisPeriod: curAgg._count._all,
    reviewsPrevPeriod: prevAgg._count._all,
    negativeUnanswered,
    ratingThisPeriod: curAgg._avg.starRating ? Number(curAgg._avg.starRating.toFixed(2)) : 0,
    ratingPrevPeriod: prevAgg._avg.starRating ? Number(prevAgg._avg.starRating.toFixed(2)) : 0,
    newFeedback,
    postsPublishedThisPeriod: postsPublished,
    qrScansThisPeriod: qrScans,
    funnelViews,
    funnelRedirects,
    newLeads,
    profile: { filled: checks.length - missing.length, total: checks.length, missing },
    performance: {
      hasData: perfTotals.length > 0,
      profileViews: perfProfileViews,
      calls: perfCalls,
      websiteClicks: perfWebsite,
      directionRequests: perfDirections,
    },
    media: { total: mediaTotal, byCategory },
    locationCount,
  };
}

function clamp(n: number, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function letterGrade(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 55) return "D";
  return "F";
}

// ---------------------------------------------------------------------------
// AI narrative helper — one JSON pass, gracefully optional.
// ---------------------------------------------------------------------------

async function aiJson<T>(
  systemInstruction: string,
  prompt: string,
): Promise<T | null> {
  if (!geminiService.isEnabled()) return null;
  try {
    return await geminiService.generateJson<T>(prompt, {
      systemInstruction,
      temperature: 0.5,
      maxOutputTokens: 1200,
    });
  } catch (err) {
    logger.warn("advanced insight AI pass failed — using heuristic", {
      err: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// ===========================================================================
// HEALTH SCORE
// ===========================================================================

export interface HealthScorePayload {
  score: number;
  grade: string;
  subscores: Array<{ key: string; label: string; score: number; weight: number; detail: string }>;
  summary: string;
  strengths: string[];
  risks: string[];
  actions: Array<{ title: string; detail: string; priority: "high" | "medium" | "low" }>;
  facts: BusinessFacts;
}

function computeHealth(f: BusinessFacts) {
  const reputation = clamp((f.averageRating / 5) * 100);
  const responsiveness = clamp(f.replyRate);
  const volume = clamp(Math.min(100, (f.reviewsThisPeriod / Math.max(1, f.periodDays / 30)) * 20));
  const visibility = f.performance.hasData
    ? clamp(Math.min(100, (f.performance.profileViews / Math.max(1, f.periodDays)) * 2))
    : 60; // neutral when no Performance data yet
  const completeness = clamp((f.profile.filled / f.profile.total) * 100);
  const activity = clamp(
    Math.min(100, f.postsPublishedThisPeriod * 15 + Math.min(50, f.qrScansThisPeriod)),
  );

  const subscores = [
    { key: "reputation", label: "Reputation (rating)", score: reputation, weight: 30, detail: `${f.averageRating.toFixed(2)}★ average across ${f.totalReviews} reviews` },
    { key: "responsiveness", label: "Responsiveness", score: responsiveness, weight: 20, detail: `${f.replyRate}% of reviews answered` },
    { key: "volume", label: "Review momentum", score: volume, weight: 15, detail: `${f.reviewsThisPeriod} new reviews this period` },
    { key: "visibility", label: "Search visibility", score: visibility, weight: 15, detail: f.performance.hasData ? `${f.performance.profileViews.toLocaleString()} profile views` : "Connect Google for visibility data" },
    { key: "completeness", label: "Profile completeness", score: completeness, weight: 10, detail: `${f.profile.filled}/${f.profile.total} profile items complete` },
    { key: "activity", label: "Marketing activity", score: activity, weight: 10, detail: `${f.postsPublishedThisPeriod} posts, ${f.qrScansThisPeriod} QR scans` },
  ];
  const score = clamp(
    subscores.reduce((a, s) => a + s.score * (s.weight / 100), 0),
  );
  return { score, subscores };
}

// ===========================================================================
// Public API
// ===========================================================================

export const advancedInsightsService = {
  getCached(tenantId: string, kind: AiInsightKind, periodDays: number, locationId?: string | null) {
    return getCachedInsight(tenantId, kind, periodDays, locationId ?? null);
  },

  // ---- HEALTH SCORE ----
  async healthScore(tenantId: string, userId: string, periodDays: number, locationId?: string | null) {
    const facts = await gatherFacts(tenantId, periodDays, locationId);
    const { score, subscores } = computeHealth(facts);

    let narrative: Pick<HealthScorePayload, "summary" | "strengths" | "risks" | "actions"> | null = null;
    if (facts.totalReviews > 0 || facts.performance.hasData) {
      narrative = await aiJson(
        "You are a local-business growth advisor. Be concrete and specific. Return JSON only.",
        `Business: ${facts.businessName}. Health score ${score}/100.\n` +
          `Signals: ${JSON.stringify({ ...facts, subscores })}.\n` +
          `Return JSON { "summary": string (2-3 sentences), "strengths": string[] (max 4), "risks": string[] (max 4), "actions": [{ "title": string, "detail": string, "priority": "high"|"medium"|"low" }] (max 5, ordered by impact) }.`,
      );
    }

    const heuristic = heuristicHealth(facts, score);
    const payload: HealthScorePayload = {
      score,
      grade: letterGrade(score),
      subscores,
      facts,
      summary: narrative?.summary ?? heuristic.summary,
      strengths: narrative?.strengths ?? heuristic.strengths,
      risks: narrative?.risks ?? heuristic.risks,
      actions: narrative?.actions ?? heuristic.actions,
    };

    return saveInsight({
      tenantId,
      kind: AiInsightKind.HEALTH_SCORE,
      periodDays,
      locationId,
      payload,
      source: narrative ? "ai" : "heuristic",
      sampleSize: facts.totalReviews,
      userId,
    });
  },

  // ---- ACTION CENTER ----
  async actionCenter(tenantId: string, userId: string, periodDays: number, locationId?: string | null) {
    const facts = await gatherFacts(tenantId, periodDays, locationId);
    const actions = buildActionItems(facts);

    let intro: string | null = null;
    if (geminiService.isEnabled() && actions.length > 0) {
      const r = await aiJson<{ summary: string }>(
        "You are an operations assistant for a local business. One tight paragraph. JSON only.",
        `These are the open actions for ${facts.businessName}: ${JSON.stringify(actions.map((a) => a.title))}. Return JSON { "summary": string } — a 2 sentence briefing on what to prioritize today.`,
      );
      intro = r?.summary ?? null;
    }

    const payload = {
      summary:
        intro ??
        (actions.length === 0
          ? "Nothing needs your attention right now — everything is handled."
          : `You have ${actions.length} open item${actions.length === 1 ? "" : "s"}. Start with the high-priority ones.`),
      actions,
      counts: {
        high: actions.filter((a) => a.priority === "high").length,
        medium: actions.filter((a) => a.priority === "medium").length,
        low: actions.filter((a) => a.priority === "low").length,
      },
    };

    return saveInsight({
      tenantId,
      kind: AiInsightKind.ACTION_CENTER,
      periodDays,
      locationId,
      payload,
      source: intro ? "ai" : "heuristic",
      sampleSize: actions.length,
      userId,
    });
  },

  // ---- BUSINESS COACH ----
  async businessCoach(tenantId: string, userId: string, periodDays: number, locationId?: string | null) {
    const facts = await gatherFacts(tenantId, periodDays, locationId);
    const { score } = computeHealth(facts);

    const narrative = await aiJson<{
      summary: string;
      plays: Array<{ title: string; why: string; how: string; effort: "low" | "medium" | "high"; impact: "low" | "medium" | "high" }>;
    }>(
      "You are a seasoned local-business growth coach. Give practical, prioritized weekly plays. JSON only.",
      `Business: ${facts.businessName} (${facts.businessType ?? "unknown type"}). Health ${score}/100.\n` +
        `Signals: ${JSON.stringify(facts)}.\n` +
        `Return JSON { "summary": string (motivating, specific, 2-3 sentences), "plays": [{ "title": string, "why": string, "how": string, "effort": "low"|"medium"|"high", "impact": "low"|"medium"|"high" }] (4-6 plays ordered by impact/effort ratio) }.`,
    );

    const payload = narrative ?? heuristicCoach(facts, score);

    return saveInsight({
      tenantId,
      kind: AiInsightKind.BUSINESS_COACH,
      periodDays,
      locationId,
      payload,
      source: narrative ? "ai" : "heuristic",
      sampleSize: facts.totalReviews,
      userId,
    });
  },

  // ---- PHOTO ANALYSIS (coverage-based) ----
  async photoAnalysis(tenantId: string, userId: string, periodDays: number, locationId?: string | null) {
    const facts = await gatherFacts(tenantId, periodDays, locationId);
    const c = facts.media.byCategory;
    const coverage = [
      { key: "LOGO", label: "Logo", have: (c[MediaCategory.LOGO] ?? 0), target: 1 },
      { key: "COVER", label: "Cover photo", have: (c[MediaCategory.COVER] ?? 0), target: 1 },
      { key: "BUSINESS_PHOTO", label: "Business photos", have: (c[MediaCategory.BUSINESS_PHOTO] ?? 0), target: 5 },
      { key: "GALLERY", label: "Gallery images", have: (c[MediaCategory.GALLERY] ?? 0), target: 8 },
    ].map((x) => ({ ...x, ok: x.have >= x.target }));

    const gaps = coverage.filter((x) => !x.ok);
    const narrative = await aiJson<{ summary: string; recommendations: string[] }>(
      "You advise local businesses on visual merchandising for Google Business Profiles. JSON only.",
      `Business: ${facts.businessName} (${facts.businessType ?? "unknown"}). Photo coverage: ${JSON.stringify(coverage)}.\n` +
        `Return JSON { "summary": string (2 sentences), "recommendations": string[] (max 6 concrete photo ideas tailored to the business type) }.`,
    );

    const payload = {
      totalPhotos: facts.media.total,
      coverage,
      summary:
        narrative?.summary ??
        (gaps.length === 0
          ? "Your photo coverage looks complete. Keep it fresh with seasonal updates."
          : `You're missing ${gaps.length} recommended photo type${gaps.length === 1 ? "" : "s"}. Listings with more photos get more views and calls.`),
      recommendations:
        narrative?.recommendations ??
        gaps.map((g) => `Add ${g.target - g.have} more ${g.label.toLowerCase()} (${g.have}/${g.target}).`),
      note: "Coverage-based analysis. Deep visual quality scoring requires a vision model.",
    };

    return saveInsight({
      tenantId,
      kind: AiInsightKind.PHOTO_ANALYSIS,
      periodDays,
      locationId,
      payload,
      source: narrative ? "ai" : "heuristic",
      sampleSize: facts.media.total,
      userId,
    });
  },

  // ---- MARKETING CALENDAR ----
  async marketingCalendar(tenantId: string, userId: string, periodDays: number, locationId?: string | null) {
    const facts = await gatherFacts(tenantId, periodDays, locationId);
    const monthName = new Date().toLocaleString("en", { month: "long" });

    const narrative = await aiJson<{
      summary: string;
      items: Array<{ week: number; channel: string; type: string; title: string; idea: string }>;
    }>(
      "You are a local marketing planner. Produce a concrete 4-week content calendar. JSON only.",
      `Business: ${facts.businessName} (${facts.businessType ?? "local business"}). Current month: ${monthName}.\n` +
        `Return JSON { "summary": string, "items": [{ "week": 1-4, "channel": "Google Post"|"Instagram"|"Facebook"|"Email"|"WhatsApp"|"Review campaign", "type": string, "title": string, "idea": string }] (8-12 items spread across 4 weeks, seasonally relevant) }.`,
    );

    const payload = narrative ?? heuristicCalendar(facts, monthName);

    return saveInsight({
      tenantId,
      kind: AiInsightKind.MARKETING_CALENDAR,
      periodDays,
      locationId,
      payload,
      source: narrative ? "ai" : "heuristic",
      sampleSize: 0,
      userId,
    });
  },

  // ---- WEBSITE AUDIT ----
  async websiteAudit(tenantId: string, userId: string, periodDays: number, locationId?: string | null) {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { website: true, name: true, industry: true } });
    const url = normalizeUrl(tenant?.website ?? null);

    const signals = await auditWebsite(url);
    const narrative = signals.reachable
      ? await aiJson<{ summary: string; issues: Array<{ title: string; detail: string; severity: "high" | "medium" | "low" }>; wins: string[] }>(
          "You are a web/SEO auditor for local businesses. Be specific and prioritized. JSON only.",
          `Site: ${url}. Extracted signals: ${JSON.stringify(signals)}.\n` +
            `Return JSON { "summary": string (2-3 sentences), "issues": [{ "title": string, "detail": string, "severity": "high"|"medium"|"low" }] (max 6), "wins": string[] (things done well, max 4) }.`,
        )
      : null;

    const payload = {
      url,
      reachable: signals.reachable,
      signals,
      summary:
        narrative?.summary ??
        (!url
          ? "No website is set on your business profile. Add one to run an audit."
          : signals.reachable
            ? `We scanned ${url}. Review the checklist below to improve local SEO and conversions.`
            : `We couldn't reach ${url}. Check that it's live and publicly accessible.`),
      issues: narrative?.issues ?? heuristicWebsiteIssues(url, signals),
      wins: narrative?.wins ?? [],
    };

    return saveInsight({
      tenantId,
      kind: AiInsightKind.WEBSITE_AUDIT,
      periodDays,
      locationId,
      payload,
      source: narrative ? "ai" : "heuristic",
      sampleSize: signals.reachable ? 1 : 0,
      userId,
    });
  },

  // ---- REPUTATION SCAN (+ optional alert notification) ----
  async reputationScan(tenantId: string, userId: string, periodDays: number, locationId?: string | null) {
    const facts = await gatherFacts(tenantId, periodDays, locationId);
    const risks = buildReputationRisks(facts);
    const severity: "critical" | "warning" | "ok" =
      risks.some((r) => r.severity === "high")
        ? "critical"
        : risks.length > 0
          ? "warning"
          : "ok";

    const payload = {
      severity,
      risks,
      ratingTrend: {
        current: facts.ratingThisPeriod,
        previous: facts.ratingPrevPeriod,
        delta: Number((facts.ratingThisPeriod - facts.ratingPrevPeriod).toFixed(2)),
      },
      negativeUnanswered: facts.negativeUnanswered,
      newFeedback: facts.newFeedback,
      summary:
        severity === "ok"
          ? "No reputation risks detected in this period."
          : `${risks.length} reputation risk${risks.length === 1 ? "" : "s"} detected. Act on the high-severity items first.`,
    };

    const saved = await saveInsight({
      tenantId,
      kind: AiInsightKind.REPUTATION_ALERT,
      periodDays,
      locationId,
      payload,
      source: "heuristic",
      sampleSize: facts.totalReviews,
      userId,
    });

    // Surface high-severity risks in the notification feed (deduped per day).
    if (severity === "critical") {
      void notificationService.emitToTenant({
        tenantId,
        type: NotificationType.AI_REPUTATION_ALERT,
        level: NotificationLevel.CRITICAL,
        title: "Reputation needs attention",
        body: risks.find((r) => r.severity === "high")?.detail ?? payload.summary,
        link: "/dashboard/growth",
        dedupeKey: `reputation:${tenantId}:${new Date().toISOString().slice(0, 10)}`,
      });
    }

    return saved;
  },
};

// ---------------------------------------------------------------------------
// Heuristic fallbacks + builders
// ---------------------------------------------------------------------------

function heuristicHealth(f: BusinessFacts, score: number) {
  const strengths: string[] = [];
  const risks: string[] = [];
  const actions: HealthScorePayload["actions"] = [];

  if (f.averageRating >= 4.3) strengths.push(`Strong ${f.averageRating.toFixed(1)}★ average rating.`);
  if (f.replyRate >= 80) strengths.push(`You reply to ${f.replyRate}% of reviews.`);
  if (f.performance.hasData && f.performance.profileViews > 0)
    strengths.push(`${f.performance.profileViews.toLocaleString()} profile views this period.`);

  if (f.replyRate < 70) {
    risks.push(`Only ${f.replyRate}% of reviews are answered.`);
    actions.push({ title: "Reply to unanswered reviews", detail: "A high reply rate improves ranking and trust. Aim for 90%+.", priority: "high" });
  }
  if (f.negativeUnanswered > 0) {
    risks.push(`${f.negativeUnanswered} negative reviews have no response.`);
    actions.push({ title: "Respond to negative reviews", detail: `Address the ${f.negativeUnanswered} unanswered 1-3★ reviews to limit damage.`, priority: "high" });
  }
  if (f.profile.missing.length > 0) {
    risks.push(`Profile incomplete: ${f.profile.missing.slice(0, 3).join(", ")}.`);
    actions.push({ title: "Complete your business profile", detail: `Add: ${f.profile.missing.join(", ")}.`, priority: "medium" });
  }
  if (f.postsPublishedThisPeriod === 0) {
    actions.push({ title: "Start posting to Google", detail: "Regular posts keep your profile active and improve visibility.", priority: "medium" });
  }

  return {
    summary: `Your business health is ${score}/100 (${letterGrade(score)}). ${
      score >= 80 ? "You're in good shape — focus on staying consistent." : "There are clear opportunities to improve below."
    }`,
    strengths: strengths.length ? strengths : ["Keep building — the fundamentals are in place."],
    risks: risks.length ? risks : ["No major risks detected."],
    actions,
  };
}

function buildActionItems(f: BusinessFacts) {
  const items: Array<{ title: string; detail: string; priority: "high" | "medium" | "low"; link: string }> = [];
  if (f.negativeUnanswered > 0)
    items.push({ title: `Respond to ${f.negativeUnanswered} negative review${f.negativeUnanswered === 1 ? "" : "s"}`, detail: "Unanswered low-star reviews hurt trust and ranking.", priority: "high", link: "/dashboard/reviews?status=NEW" });
  if (f.newFeedback > 0)
    items.push({ title: `Follow up on ${f.newFeedback} private feedback`, detail: "Reach out before it becomes a public review.", priority: "high", link: "/dashboard/reviews/feedback" });
  if (f.newLeads > 0)
    items.push({ title: `Contact ${f.newLeads} new lead${f.newLeads === 1 ? "" : "s"}`, detail: "Speed to lead is the biggest driver of conversion.", priority: "high", link: "/dashboard/requests" });
  if (f.replyRate < 90 && f.totalReviews > 0)
    items.push({ title: "Improve your reply rate", detail: `Currently ${f.replyRate}%. Answer remaining reviews.`, priority: "medium", link: "/dashboard/reviews" });
  if (f.profile.missing.length > 0)
    items.push({ title: "Complete your profile", detail: `Missing: ${f.profile.missing.join(", ")}.`, priority: "medium", link: "/dashboard/business" });
  if (f.postsPublishedThisPeriod === 0)
    items.push({ title: "Publish a Google Post", detail: "Keep your listing active with a weekly post.", priority: "low", link: "/dashboard/posts" });
  return items;
}

function heuristicCoach(f: BusinessFacts, score: number) {
  const plays: Array<{ title: string; why: string; how: string; effort: "low" | "medium" | "high"; impact: "low" | "medium" | "high" }> = [];
  if (f.replyRate < 90)
    plays.push({ title: "Answer every review this week", why: "Response rate is a ranking and trust signal.", how: "Use AI reply drafts to clear the backlog in one sitting.", effort: "low", impact: "high" });
  if (f.reviewsThisPeriod < 5)
    plays.push({ title: "Launch a review request campaign", why: "Fresh reviews drive ranking and conversion.", how: "Send a QR or SMS campaign to recent customers.", effort: "medium", impact: "high" });
  if (f.postsPublishedThisPeriod < 2)
    plays.push({ title: "Post weekly to Google", why: "Active profiles rank better and convert more.", how: "Use AI post generation for 4 weeks of content.", effort: "low", impact: "medium" });
  if (f.profile.missing.length)
    plays.push({ title: "Complete your profile", why: "Complete profiles get 7x more clicks.", how: `Add: ${f.profile.missing.join(", ")}.`, effort: "low", impact: "medium" });
  return {
    summary: `Your health score is ${score}/100. Focus this week on the highest-impact, lowest-effort plays below to move the needle.`,
    plays,
  };
}

function heuristicCalendar(f: BusinessFacts, monthName: string) {
  const chan = ["Google Post", "Instagram", "Review campaign", "Email"];
  const items = Array.from({ length: 8 }).map((_, i) => ({
    week: Math.floor(i / 2) + 1,
    channel: chan[i % chan.length],
    type: i % 2 === 0 ? "Promotion" : "Engagement",
    title: `${monthName} idea ${i + 1} for ${f.businessName}`,
    idea:
      i % 2 === 0
        ? "Highlight a popular product/service with a limited-time offer."
        : "Share a customer story or behind-the-scenes moment to build trust.",
  }));
  return { summary: `A starter ${monthName} calendar. Connect AI (Gemini) for tailored, seasonal ideas.`, items };
}

function buildReputationRisks(f: BusinessFacts) {
  const risks: Array<{ title: string; detail: string; severity: "high" | "medium" | "low" }> = [];
  const ratingDrop = f.ratingPrevPeriod - f.ratingThisPeriod;
  if (f.ratingPrevPeriod > 0 && ratingDrop >= 0.3)
    risks.push({ title: "Rating is dropping", detail: `Average fell from ${f.ratingPrevPeriod.toFixed(2)}★ to ${f.ratingThisPeriod.toFixed(2)}★ vs the previous period.`, severity: "high" });
  if (f.negativeUnanswered >= 3)
    risks.push({ title: "Unanswered negative reviews", detail: `${f.negativeUnanswered} negative reviews have no reply.`, severity: "high" });
  else if (f.negativeUnanswered > 0)
    risks.push({ title: "Unanswered negative review", detail: `${f.negativeUnanswered} negative review awaiting a response.`, severity: "medium" });
  if (f.newFeedback >= 3)
    risks.push({ title: "Private complaints piling up", detail: `${f.newFeedback} private feedback submissions this period.`, severity: "medium" });
  if (f.replyRate < 50 && f.totalReviews > 5)
    risks.push({ title: "Low response rate", detail: `Only ${f.replyRate}% of reviews are answered.`, severity: "medium" });
  return risks;
}

// ---------------------------------------------------------------------------
// Website audit helpers
// ---------------------------------------------------------------------------

function normalizeUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

interface WebsiteSignals {
  reachable: boolean;
  https: boolean;
  status: number | null;
  title: string | null;
  titleLength: number;
  metaDescription: string | null;
  metaDescriptionLength: number;
  h1Count: number;
  hasViewport: boolean;
  hasPhoneLink: boolean;
  hasSchemaOrg: boolean;
  wordCount: number;
}

async function auditWebsite(url: string | null): Promise<WebsiteSignals> {
  const empty: WebsiteSignals = {
    reachable: false, https: false, status: null, title: null, titleLength: 0,
    metaDescription: null, metaDescriptionLength: 0, h1Count: 0, hasViewport: false,
    hasPhoneLink: false, hasSchemaOrg: false, wordCount: 0,
  };
  if (!url) return empty;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "GReviewPilotBot/1.0 (+website-audit)" },
    }).finally(() => clearTimeout(timer));

    const html = (await res.text()).slice(0, 500_000);
    const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? null;
    const metaDesc =
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(html)?.[1]?.trim() ??
      /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i.exec(html)?.[1]?.trim() ??
      null;
    const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length;
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
    const wordCount = (text.match(/\b\w+\b/g) ?? []).length;

    return {
      reachable: res.ok,
      https: url.startsWith("https://"),
      status: res.status,
      title,
      titleLength: title?.length ?? 0,
      metaDescription: metaDesc,
      metaDescriptionLength: metaDesc?.length ?? 0,
      h1Count,
      hasViewport: /<meta[^>]+name=["']viewport["']/i.test(html),
      hasPhoneLink: /href=["']tel:/i.test(html),
      hasSchemaOrg: /application\/ld\+json/i.test(html) || /itemtype=["'][^"']*schema\.org/i.test(html),
      wordCount,
    };
  } catch {
    return empty;
  }
}

function heuristicWebsiteIssues(url: string | null, s: WebsiteSignals) {
  const issues: Array<{ title: string; detail: string; severity: "high" | "medium" | "low" }> = [];
  if (!url) return issues;
  if (!s.reachable) {
    issues.push({ title: "Site not reachable", detail: "The site did not respond with a success status.", severity: "high" });
    return issues;
  }
  if (!s.https) issues.push({ title: "No HTTPS", detail: "Serve the site over HTTPS for trust and SEO.", severity: "high" });
  if (!s.title || s.titleLength < 10) issues.push({ title: "Weak page title", detail: "Add a descriptive <title> of 30-60 characters with your business + location.", severity: "medium" });
  if (!s.metaDescription) issues.push({ title: "Missing meta description", detail: "Add a 120-160 character meta description to improve click-through.", severity: "medium" });
  if (s.h1Count === 0) issues.push({ title: "No H1 heading", detail: "Add a clear H1 describing the business.", severity: "medium" });
  if (!s.hasViewport) issues.push({ title: "Not mobile-optimized", detail: "Add a viewport meta tag for responsive rendering.", severity: "high" });
  if (!s.hasPhoneLink) issues.push({ title: "No click-to-call", detail: "Add a tel: link so mobile visitors can call in one tap.", severity: "low" });
  if (!s.hasSchemaOrg) issues.push({ title: "No structured data", detail: "Add LocalBusiness schema.org markup for rich results.", severity: "low" });
  if (s.wordCount < 200) issues.push({ title: "Thin content", detail: "Add more descriptive content about your services and location.", severity: "low" });
  return issues;
}

/**
 * Deterministic health snapshot (no AI, no caching) — for reports and any
 * caller that wants the score without spending an AI call or writing AiInsight.
 */
export async function computeHealthSnapshot(
  tenantId: string,
  periodDays: number,
  locationId?: string | null,
) {
  const facts = await gatherFacts(tenantId, periodDays, locationId ?? null);
  const { score, subscores } = computeHealth(facts);
  return { score, grade: letterGrade(score), subscores, facts };
}
