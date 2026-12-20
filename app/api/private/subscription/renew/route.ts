/**
 * POST /api/private/subscription/renew — extend the subscription period.
 */

import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { subscriptionService } from "@/server/services/subscription.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "subscription:manage");
    return ok(await subscriptionService.renew(ctx), { message: "Subscription renewed" });
  } catch (err) {
    return handleError(err);
  }
}
