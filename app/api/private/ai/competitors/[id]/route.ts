/**
 * DELETE /api/private/ai/competitors/[id]      — stop tracking a competitor
 * POST   /api/private/ai/competitors/[id]/refresh (see ./refresh) refreshes data
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { competitorService } from "@/server/services/ai/competitor.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "competitor:manage");
    const { id } = await params;
    await competitorService.remove(ctx, id);
    return ok({ deleted: true }, { message: "Competitor removed" });
  } catch (err) {
    return handleError(err);
  }
}
