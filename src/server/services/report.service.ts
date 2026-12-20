/**
 * Reports.
 *
 * Assembles point-in-time report snapshots from live workspace data (reviews,
 * analytics, Google performance, AI health) into a uniform section model that
 * renders identically to screen, PDF, and CSV. Snapshots are stored in
 * SavedReport so a report reproduces exactly what it showed when generated.
 */

import { AuditAction, ReportKind } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { analyticsService } from "@/server/services/analytics.service";
import { computeHealthSnapshot } from "@/server/services/ai/advancedInsights.service";
import { getCachedInsight } from "@/server/services/ai/insightCache";
import { auditRepository } from "@/server/repositories/audit.repository";
import { AiInsightKind } from "@prisma/client";
import { NotFoundError } from "@/server/utils/errors";
import { parsePagination, buildPagedResult } from "@/server/utils/pagination";
import type { AuthContext } from "@/server/auth/requireSession";

export type ReportSection =
  | { title: string; type: "kpis"; items: Array<{ label: string; value: string }> }
  | { title: string; type: "table"; columns: string[]; rows: string[][] }
  | { title: string; type: "text"; body: string }
  | { title: string; type: "list"; items: string[] };

export interface ReportPayload {
  title: string;
  kind: ReportKind;
  businessName: string;
  plan: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  sections: ReportSection[];
}

const KIND_TITLES: Record<ReportKind, string> = {
  BUSINESS: "Business Report",
  REVIEW: "Review Report",
  AI: "AI Insights Report",
  MONTHLY: "Monthly Report",
  EXECUTIVE: "Executive Summary",
  PERFORMANCE: "Performance Report",
};

async function reviewBreakdown(tenantId: string, from: Date, locationId?: string | null) {
  const base = { tenantId, ...(locationId ? { locationId } : {}) };
  const [dist, sentiment, byLocation] = await Promise.all([
    prisma.review.groupBy({ by: ["starRating"], where: base, _count: { _all: true } }),
    prisma.review.groupBy({ by: ["sentiment"], where: base, _count: { _all: true } }),
    prisma.review.groupBy({
      by: ["locationId"],
      where: { ...base, reviewCreatedAt: { gte: from } },
      _count: { _all: true },
      _avg: { starRating: true },
    }),
  ]);
  const locIds = byLocation.map((b) => b.locationId).filter((x): x is string => !!x);
  const locs = locIds.length
    ? await prisma.location.findMany({ where: { id: { in: locIds } }, select: { id: true, name: true, city: true } })
    : [];
  const nameById = new Map(locs.map((l) => [l.id, `${l.name}${l.city ? ` · ${l.city}` : ""}`]));
  return { dist, sentiment, byLocation, nameById };
}

export const reportService = {
  async build(
    ctx: AuthContext,
    kind: ReportKind,
    periodDays: number,
    locationId?: string | null,
  ): Promise<ReportPayload> {
    const now = new Date();
    const from = new Date(now.getTime() - periodDays * 86_400_000);
    const [tenant, overview, performance] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: ctx.tenantId }, select: { name: true, plan: true } }),
      analyticsService.overview(ctx, periodDays),
      analyticsService.performance(ctx, periodDays, locationId ?? undefined),
    ]);

    const sections: ReportSection[] = [];

    const overviewKpis: ReportSection = {
      title: "Overview",
      type: "kpis",
      items: [
        { label: "Total reviews", value: String(overview.totalReviews) },
        { label: "Average rating", value: overview.averageRating.toFixed(2) },
        { label: "Reply rate", value: `${overview.replyRate}%` },
        { label: "Pending replies", value: String(overview.pendingReplies) },
        { label: "New reviews (period)", value: `${overview.reviewGrowth.current} (${overview.reviewGrowth.pct >= 0 ? "+" : ""}${overview.reviewGrowth.pct}%)` },
        { label: "Active locations", value: String(overview.activeLocations) },
        { label: "Funnel conversion", value: `${overview.funnel.conversionPct}%` },
        { label: "QR scans", value: String(overview.qrScans) },
      ],
    };

    const performanceKpis: ReportSection | null = performance.connected
      ? {
          title: "Google Business performance",
          type: "kpis",
          items: [
            { label: "Profile views", value: performance.totals.profileViews.toLocaleString() },
            { label: "Calls", value: performance.totals.calls.toLocaleString() },
            { label: "Website clicks", value: performance.totals.websiteClicks.toLocaleString() },
            { label: "Direction requests", value: performance.totals.directionRequests.toLocaleString() },
          ],
        }
      : null;

    // Assemble by kind.
    if (kind === "REVIEW" || kind === "BUSINESS" || kind === "MONTHLY" || kind === "EXECUTIVE") {
      const rb = await reviewBreakdown(ctx.tenantId, from, locationId);
      sections.push(overviewKpis);
      if (kind !== "EXECUTIVE") {
        sections.push({
          title: "Rating distribution",
          type: "table",
          columns: ["Stars", "Count"],
          rows: [5, 4, 3, 2, 1].map((s) => [`${s}★`, String(rb.dist.find((d) => d.starRating === s)?._count._all ?? 0)]),
        });
        sections.push({
          title: "Sentiment",
          type: "table",
          columns: ["Sentiment", "Count"],
          rows: rb.sentiment.map((s) => [s.sentiment ?? "Unanalyzed", String(s._count._all)]),
        });
        sections.push({
          title: "Top locations (this period)",
          type: "table",
          columns: ["Location", "Reviews", "Avg rating"],
          rows: rb.byLocation
            .sort((a, b) => b._count._all - a._count._all)
            .slice(0, 10)
            .map((b) => [
              b.locationId ? (rb.nameById.get(b.locationId) ?? "—") : "Unassigned",
              String(b._count._all),
              b._avg.starRating ? b._avg.starRating.toFixed(2) : "—",
            ]),
        });
      }
    }

    if (kind === "PERFORMANCE") {
      if (performanceKpis) {
        sections.push(performanceKpis);
        sections.push({
          title: "Daily performance",
          type: "table",
          columns: ["Date", "Views", "Calls", "Website", "Directions"],
          rows: performance.series.map((s) => [s.bucket, String(s.impressions), String(s.calls), String(s.websiteClicks), String(s.directions)]),
        });
      } else {
        sections.push({
          title: "Google Business performance",
          type: "text",
          body: "No Google Business Profile is connected via OAuth, so performance metrics are unavailable. Connect Google to populate this report.",
        });
      }
    }

    if (kind === "BUSINESS" || kind === "MONTHLY") {
      if (performanceKpis) sections.push(performanceKpis);
    }

    if (kind === "AI" || kind === "EXECUTIVE") {
      const health = await computeHealthSnapshot(ctx.tenantId, periodDays, locationId);
      sections.push({
        title: "Business health score",
        type: "kpis",
        items: [
          { label: "Overall score", value: `${health.score}/100 (${health.grade})` },
          ...health.subscores.map((s) => ({ label: s.label, value: `${s.score}/100` })),
        ],
      });

      const cachedInsight = await getCachedInsight(ctx.tenantId, AiInsightKind.REVIEW_INSIGHTS, 90, locationId ?? null);
      const payload = cachedInsight?.payload as { summary?: string; actions?: Array<{ title: string }> } | undefined;
      if (payload?.summary) {
        sections.push({ title: "AI summary", type: "text", body: payload.summary });
      }
      if (payload?.actions?.length) {
        sections.push({ title: "Recommended actions", type: "list", items: payload.actions.map((a) => a.title) });
      }
      if (kind === "EXECUTIVE") {
        sections.unshift(overviewKpis);
        if (performanceKpis) sections.push(performanceKpis);
      }
    }

    return {
      title: KIND_TITLES[kind],
      kind,
      businessName: tenant?.name ?? "Business",
      plan: tenant?.plan ?? "TRIAL",
      periodLabel: periodDays >= 365 ? "Last 12 months" : `Last ${periodDays} days`,
      periodStart: from.toISOString(),
      periodEnd: now.toISOString(),
      generatedAt: now.toISOString(),
      sections,
    };
  },

  async generate(ctx: AuthContext, kind: ReportKind, periodDays: number, locationId?: string | null) {
    const payload = await this.build(ctx, kind, periodDays, locationId);
    const saved = await prisma.savedReport.create({
      data: {
        tenantId: ctx.tenantId,
        kind,
        title: payload.title,
        periodStart: new Date(payload.periodStart),
        periodEnd: new Date(payload.periodEnd),
        locationId: locationId ?? null,
        payload: payload as object,
        createdById: ctx.userId,
      },
    });
    await auditRepository.record({
      action: AuditAction.REPORT_GENERATED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { kind, periodDays },
    });
    return saved;
  },

  async list(ctx: AuthContext, query: URLSearchParams) {
    const pagination = parsePagination(query);
    const kindParam = query.get("kind");
    const kind = kindParam && kindParam in ReportKind ? (kindParam as ReportKind) : undefined;
    const where = { tenantId: ctx.tenantId, ...(kind ? { kind } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.savedReport.findMany({
        where,
        orderBy: { createdAt: "desc" },
        select: { id: true, kind: true, title: true, periodStart: true, periodEnd: true, createdAt: true },
        skip: (pagination.page - 1) * pagination.pageSize,
        take: pagination.pageSize,
      }),
      prisma.savedReport.count({ where }),
    ]);
    return buildPagedResult(
      items.map((r) => ({
        id: r.id,
        kind: r.kind,
        title: r.title,
        periodStart: r.periodStart.toISOString(),
        periodEnd: r.periodEnd.toISOString(),
        createdAt: r.createdAt.toISOString(),
      })),
      total,
      pagination,
    );
  },

  async get(ctx: AuthContext, id: string) {
    const row = await prisma.savedReport.findFirst({ where: { id, tenantId: ctx.tenantId } });
    if (!row) throw new NotFoundError("Report not found");
    return row;
  },

  async remove(ctx: AuthContext, id: string) {
    const res = await prisma.savedReport.deleteMany({ where: { id, tenantId: ctx.tenantId } });
    if (res.count === 0) throw new NotFoundError("Report not found");
  },
};
