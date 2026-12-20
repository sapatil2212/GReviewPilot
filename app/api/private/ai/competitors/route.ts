/**
 * GET  /api/private/ai/competitors — list tracked competitors
 * POST /api/private/ai/competitors — add a competitor (optionally by Place ID)
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { competitorService } from "@/server/services/ai/competitor.service";
import { competitorCreateSchema } from "@/server/validators/insights.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:insights:read");
    return ok(await competitorService.list(ctx));
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "competitor:manage");
    const body = await req.json().catch(() => null);
    const input = competitorCreateSchema.parse(body);
    const created = await competitorService.create(ctx, input);
    return ok(created, { message: "Competitor added" });
  } catch (err) {
    return handleError(err);
  }
}
