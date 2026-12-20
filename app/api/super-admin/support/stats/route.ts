/**
 * GET /api/super-admin/support/stats — open/pending/resolved counts.
 */

import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { supportService } from "@/server/services/support.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireSuperAdminSession();
    return ok(await supportService.adminStats());
  } catch (err) {
    return handleError(err);
  }
}
