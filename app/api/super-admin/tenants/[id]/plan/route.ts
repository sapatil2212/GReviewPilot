/**
 * POST /api/super-admin/tenants/[id]/plan — override a workspace's plan,
 * or collect manual payment and activate/extend the plan.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { superAdminOpsService } from "@/server/services/superAdminOps.service";
import { setTenantPlanSchema } from "@/server/validators/platform.schema";
import { collectManualPaymentSchema } from "@/server/validators/superAdmin.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSuperAdminSession();
    const { id } = await params;
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;

    if (body && ("amount" in body || "paymentMethod" in body || "durationDays" in body)) {
      const input = collectManualPaymentSchema.parse(body);
      const result = await superAdminOpsService.collectPaymentAndActivate(ctx, id, input);
      return ok(result, {
        message: `Manual payment recorded & ${input.plan} activated for ${input.durationDays} days`,
      });
    }

    const { plan } = setTenantPlanSchema.parse(body);
    return ok(await superAdminOpsService.setTenantPlan(ctx, id, plan), {
      message: `Plan set to ${plan}`,
    });
  } catch (err) {
    return handleError(err);
  }
}
