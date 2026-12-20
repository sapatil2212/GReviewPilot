/**
 * GET /api/super-admin/support — all tickets across workspaces.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { supportService } from "@/server/services/support.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdminSession();
    const url = new URL(req.url);
    return ok(await supportService.listAll(url.searchParams));
  } catch (err) {
    return handleError(err);
  }
}
