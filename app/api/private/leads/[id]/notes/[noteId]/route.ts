/**
 * DELETE /api/private/leads/[id]/notes/[noteId] — delete a lead note.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { leadService } from "@/server/services/lead.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; noteId: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "lead:manage");
    const { noteId } = await params;
    await leadService.removeNote(ctx, noteId);
    return ok({ deleted: true }, { message: "Note deleted" });
  } catch (err) {
    return handleError(err);
  }
}
