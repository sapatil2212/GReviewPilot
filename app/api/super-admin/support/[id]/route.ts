/**
 * GET /api/super-admin/support/[id] — a ticket thread (any workspace).
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { supportService } from "@/server/services/support.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireSuperAdminSession();
    const { id } = await params;
    return ok(await supportService.getAny(id));
  } catch (err) {
    return handleError(err);
  }
}
