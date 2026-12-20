/**
 * GET /api/private/leads/export — CSV of leads matching the current filters.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { leadService } from "@/server/services/lead.service";
import { leadFilterSchema } from "@/server/validators/lead.schema";
import { handleError } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "lead:manage");
    const url = new URL(req.url);
    const filter = leadFilterSchema.parse(Object.fromEntries(url.searchParams.entries()));
    const { filename, csv } = await leadService.exportCsv(ctx, filter);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
