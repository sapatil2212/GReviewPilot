/**
 * DELETE /api/private/notifications/[id] — dismiss a single notification.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { notificationService } from "@/server/services/notification.service";
import { handleError, ok } from "@/server/utils/response";
import { NotFoundError } from "@/server/utils/errors";

export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "notification:manage");
    const { id } = await params;
    const res = await notificationService.remove(ctx, id);
    if (res.removed === 0) throw new NotFoundError("Notification not found");
    return ok({ ok: true }, { message: "Dismissed" });
  } catch (err) {
    return handleError(err);
  }
}
