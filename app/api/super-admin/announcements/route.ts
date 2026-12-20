/**
 * GET  /api/super-admin/announcements — list broadcasts
 * POST /api/super-admin/announcements — create a broadcast (draft)
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { platformService } from "@/server/services/platform.service";
import { createAnnouncementSchema } from "@/server/validators/platform.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireSuperAdminSession();
    return ok(await platformService.listAnnouncements());
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSuperAdminSession();
    const body = await req.json().catch(() => null);
    const input = createAnnouncementSchema.parse(body);
    const created = await platformService.createAnnouncement(ctx, input);
    return ok({ id: created.id }, { message: "Announcement created" });
  } catch (err) {
    return handleError(err);
  }
}
