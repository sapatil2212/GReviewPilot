/**
 * GET  /api/private/backup — list backup history
 * POST /api/private/backup — create + download a backup archive
 */

import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { backupService } from "@/server/services/backup.service";
import { AuditAction } from "@prisma/client";
import { auditRepository } from "@/server/repositories/audit.repository";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "backup:read");
    return ok(await backupService.list(ctx));
  } catch (err) {
    return handleError(err);
  }
}

export async function POST() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "backup:manage");

    const { archive, backupId } = await backupService.export(ctx);
    const json = JSON.stringify(archive, null, 2);
    const filename = `workspace-backup-${new Date().toISOString().slice(0, 10)}.json`;

    await auditRepository.record({
      action: AuditAction.BACKUP_DOWNLOADED,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      metadata: { backupId },
    });

    return new Response(json, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
