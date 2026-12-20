/**
 * GET  /api/private/notifications        — paged notification feed (+ unread count)
 * POST /api/private/notifications/read is a separate route; this file also
 *      exposes DELETE to clear read notifications.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { notificationService } from "@/server/services/notification.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "notification:read");
    const url = new URL(req.url);
    const data = await notificationService.list(ctx, url.searchParams);
    return ok(data);
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "notification:manage");
    const data = await notificationService.clearRead(ctx);
    return ok(data, { message: "Cleared read notifications" });
  } catch (err) {
    return handleError(err);
  }
}
