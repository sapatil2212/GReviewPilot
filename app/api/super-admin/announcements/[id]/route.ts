/**
 * DELETE /api/super-admin/announcements/[id] — remove a broadcast.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { platformService } from "@/server/services/platform.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireSuperAdminSession();
    const { id } = await params;
    await platformService.deleteAnnouncement(id);
    return ok({ deleted: true }, { message: "Deleted" });
  } catch (err) {
    return handleError(err);
  }
}
