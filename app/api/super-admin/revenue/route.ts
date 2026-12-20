/**
 * GET /api/super-admin/revenue — modelled MRR/ARR, plan mix, tenant counts.
 */

import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { superAdminOpsService } from "@/server/services/superAdminOps.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireSuperAdminSession();
    return ok(await superAdminOpsService.revenue());
  } catch (err) {
    return handleError(err);
  }
}
