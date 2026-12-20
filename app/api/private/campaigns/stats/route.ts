/**
 * GET /api/private/campaigns/stats — aggregate campaign performance.
 */

import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { campaignService } from "@/server/services/campaign.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "campaign:read");
    return ok(await campaignService.stats(ctx));
  } catch (err) {
    return handleError(err);
  }
}
