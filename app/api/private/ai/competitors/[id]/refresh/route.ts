/**
 * POST /api/private/ai/competitors/[id]/refresh — re-fetch rating/reviews from Places.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { competitorService } from "@/server/services/ai/competitor.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "competitor:manage");
    const { id } = await params;
    const updated = await competitorService.refresh(ctx, id);
    return ok(updated, { message: "Competitor data refreshed" });
  } catch (err) {
    return handleError(err);
  }
}
