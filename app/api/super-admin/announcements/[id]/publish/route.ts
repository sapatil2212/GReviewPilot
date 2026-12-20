/**
 * POST /api/super-admin/announcements/[id]/publish — fan out to tenant feeds.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { platformService } from "@/server/services/platform.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSuperAdminSession();
    const { id } = await params;
    const result = await platformService.publishAnnouncement(ctx, id);
    return ok(result, { message: `Delivered to ${result.delivered} workspaces` });
  } catch (err) {
    return handleError(err);
  }
}
