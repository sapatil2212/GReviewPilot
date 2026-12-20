/**
 * GET /api/private/leads/stats — inbox counts + available sources.
 */

import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { leadService } from "@/server/services/lead.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "site:lead:read");
    return ok(await leadService.stats(ctx));
  } catch (err) {
    return handleError(err);
  }
}
