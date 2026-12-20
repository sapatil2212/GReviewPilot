/**
 * POST /api/private/leads/[id]/notes — add a note to a lead.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { leadService } from "@/server/services/lead.service";
import { addLeadNoteSchema } from "@/server/validators/lead.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "lead:manage");
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const input = addLeadNoteSchema.parse(body);
    return ok(await leadService.addNote(ctx, id, input.body), { message: "Note added" });
  } catch (err) {
    return handleError(err);
  }
}
