/**
 * GET /api/private/notifications/unread-count — lightweight poll for the bell.
 */

import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { notificationService } from "@/server/services/notification.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "notification:read");
    const data = await notificationService.unreadCount(ctx);
    return ok(data);
  } catch (err) {
    return handleError(err);
  }
}
