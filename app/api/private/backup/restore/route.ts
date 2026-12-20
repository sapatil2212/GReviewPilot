/**
 * POST /api/private/backup/restore — restore a JSON archive into this workspace.
 *
 * Accepts the JSON body that the export endpoint produces. Restores the safe
 * subset (config, profile, locations, tags, QR codes) without touching reviews
 * or media binaries.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { backupService } from "@/server/services/backup.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "backup:restore");
    const archive = await req.json().catch(() => null);
    const result = await backupService.restore(ctx, archive);
    return ok(result, { message: "Workspace data restored" });
  } catch (err) {
    return handleError(err);
  }
}
