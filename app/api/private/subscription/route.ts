/**
 * GET /api/private/subscription — plan, limits, usage, billing status.
 */

import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { subscriptionService } from "@/server/services/subscription.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "subscription:read");
    return ok(await subscriptionService.getSummary(ctx));
  } catch (err) {
    return handleError(err);
  }
}
