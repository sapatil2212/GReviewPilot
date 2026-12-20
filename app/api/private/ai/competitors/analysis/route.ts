/**
 * GET  /api/private/ai/competitors/analysis — cached competitor report (or null)
 * POST /api/private/ai/competitors/analysis — (re)generate the comparison
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { competitorService } from "@/server/services/ai/competitor.service";
import { serializeInsight } from "@/server/services/ai/insightCache";
import { insightGenerateSchema } from "@/server/validators/insights.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:insights:read");
    const url = new URL(req.url);
    const { periodDays } = insightGenerateSchema.parse({
      periodDays: url.searchParams.get("periodDays") ?? undefined,
    });
    const cached = await competitorService.getCachedAnalysis(ctx.tenantId, periodDays);
    return ok({ report: cached ? serializeInsight(cached) : null });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:insights:generate");
    const body = (await req.json().catch(() => null)) ?? {};
    const { periodDays } = insightGenerateSchema.parse(body);
    const saved = await competitorService.analysis(ctx, periodDays);
    return ok({ report: serializeInsight(saved) }, { message: "Competitor analysis generated" });
  } catch (err) {
    return handleError(err);
  }
}
