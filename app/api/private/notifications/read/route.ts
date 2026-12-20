/**
 * POST /api/private/notifications/read — mark notifications read.
 * Body: { ids?: string[] } to mark specific ones, or { all: true } for the feed.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { notificationService } from "@/server/services/notification.service";
import { markReadSchema } from "@/server/validators/notification.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "notification:manage");
    const body = (await req.json().catch(() => null)) ?? {};
    const input = markReadSchema.parse(body);

    const data =
      input.all || !input.ids || input.ids.length === 0
        ? await notificationService.markAllRead(ctx)
        : await notificationService.markRead(ctx, input.ids);

    return ok(data);
  } catch (err) {
    return handleError(err);
  }
}
