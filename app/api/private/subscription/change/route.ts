/**
 * POST /api/private/subscription/change — upgrade or downgrade the plan.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { subscriptionService } from "@/server/services/subscription.service";
import { changePlanSchema } from "@/server/validators/subscription.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "subscription:manage");
    const body = await req.json().catch(() => null);
    const input = changePlanSchema.parse(body);
    return ok(await subscriptionService.changePlan(ctx, input.plan), {
      message: `Switched to the ${input.plan} plan`,
    });
  } catch (err) {
    return handleError(err);
  }
}
