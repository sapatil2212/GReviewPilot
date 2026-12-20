/**
 * GET  /api/private/ai/insights/[kind]  — cached advanced-AI report (or null)
 * POST /api/private/ai/insights/[kind]  — (re)generate the report
 *
 * kind ∈ health-score | action-center | business-coach | photo-analysis |
 *        marketing-calendar | website-audit | reputation
 *
 * Query/body: periodDays (default 90), locationId (optional).
 */

import type { NextRequest } from "next/server";
import { AiInsightKind } from "@prisma/client";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { advancedInsightsService } from "@/server/services/ai/advancedInsights.service";
import { serializeInsight } from "@/server/services/ai/insightCache";
import { insightGenerateSchema } from "@/server/validators/insights.schema";
import { handleError, ok } from "@/server/utils/response";
import { NotFoundError } from "@/server/utils/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

type GenerateFn = (
  tenantId: string,
  userId: string,
  periodDays: number,
  locationId?: string | null,
) => Promise<{ id: string }>;

const KIND_MAP: Record<string, { kind: AiInsightKind; generate: GenerateFn }> = {
  "health-score": { kind: AiInsightKind.HEALTH_SCORE, generate: advancedInsightsService.healthScore },
  "action-center": { kind: AiInsightKind.ACTION_CENTER, generate: advancedInsightsService.actionCenter },
  "business-coach": { kind: AiInsightKind.BUSINESS_COACH, generate: advancedInsightsService.businessCoach },
  "photo-analysis": { kind: AiInsightKind.PHOTO_ANALYSIS, generate: advancedInsightsService.photoAnalysis },
  "marketing-calendar": { kind: AiInsightKind.MARKETING_CALENDAR, generate: advancedInsightsService.marketingCalendar },
  "website-audit": { kind: AiInsightKind.WEBSITE_AUDIT, generate: advancedInsightsService.websiteAudit },
  reputation: { kind: AiInsightKind.REPUTATION_ALERT, generate: advancedInsightsService.reputationScan },
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ kind: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:insights:read");
    const { kind } = await params;
    const entry = KIND_MAP[kind];
    if (!entry) throw new NotFoundError("Unknown insight kind");

    const url = new URL(req.url);
    const { periodDays, locationId } = insightGenerateSchema.parse({
      periodDays: url.searchParams.get("periodDays") ?? undefined,
      locationId: url.searchParams.get("locationId") ?? undefined,
    });

    const cached = await advancedInsightsService.getCached(
      ctx.tenantId,
      entry.kind,
      periodDays,
      locationId ?? null,
    );
    return ok({ report: cached ? serializeInsight(cached) : null });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ kind: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:insights:generate");
    const { kind } = await params;
    const entry = KIND_MAP[kind];
    if (!entry) throw new NotFoundError("Unknown insight kind");

    const body = (await req.json().catch(() => null)) ?? {};
    const { periodDays, locationId } = insightGenerateSchema.parse(body);

    const saved = await entry.generate(
      ctx.tenantId,
      ctx.userId,
      periodDays,
      locationId ?? null,
    );
    // Re-read to serialize consistently.
    const row = await advancedInsightsService.getCached(
      ctx.tenantId,
      entry.kind,
      periodDays,
      locationId ?? null,
    );
    return ok(
      { report: row ? serializeInsight(row) : null, id: saved.id },
      { message: "Report generated" },
    );
  } catch (err) {
    return handleError(err);
  }
}
