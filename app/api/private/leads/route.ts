/**
 * GET /api/private/leads — workspace-wide lead inbox (across all sites/forms).
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { leadService } from "@/server/services/lead.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "site:lead:read");
    const url = new URL(req.url);
    return ok(await leadService.list(ctx, url.searchParams));
  } catch (err) {
    return handleError(err);
  }
}
