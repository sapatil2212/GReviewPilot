/**
 * POST /api/super-admin/tenants/[id]/plan — override a workspace's plan.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { superAdminOpsService } from "@/server/services/superAdminOps.service";
import { setTenantPlanSchema } from "@/server/validators/platform.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSuperAdminSession();
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const { plan } = setTenantPlanSchema.parse(body);
    return ok(await superAdminOpsService.setTenantPlan(ctx, id, plan), { message: `Plan set to ${plan}` });
  } catch (err) {
    return handleError(err);
  }
}
