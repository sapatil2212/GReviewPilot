/**
 * GET    /api/private/reports/[id] — full saved report payload
 * DELETE /api/private/reports/[id] — delete a saved report
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { reportService } from "@/server/services/report.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "report:read");
    const { id } = await params;
    const row = await reportService.get(ctx, id);
    return ok({
      id: row.id,
      kind: row.kind,
      title: row.title,
      payload: row.payload,
      createdAt: row.createdAt.toISOString(),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "report:generate");
    const { id } = await params;
    await reportService.remove(ctx, id);
    return ok({ deleted: true }, { message: "Report deleted" });
  } catch (err) {
    return handleError(err);
  }
}
