/**
 * GET /api/private/support/[id] — a ticket thread (tenant-scoped).
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { supportService } from "@/server/services/support.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "support:read");
    const { id } = await params;
    return ok(await supportService.getForTenant(ctx, id));
  } catch (err) {
    return handleError(err);
  }
}
