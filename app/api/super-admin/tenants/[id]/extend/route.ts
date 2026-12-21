/**
 * POST /api/super-admin/tenants/[id]/extend — manually extend a tenant's
 * subscription or trial end date.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { superAdminOpsService } from "@/server/services/superAdminOps.service";
import { extendPlanSchema } from "@/server/validators/superAdmin.schema";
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
    const input = extendPlanSchema.parse(body);

    const result = await superAdminOpsService.extendTenantPlan(ctx, id, input);
    return ok(result, { message: "Workspace plan extended successfully" });
  } catch (err) {
    return handleError(err);
  }
}
