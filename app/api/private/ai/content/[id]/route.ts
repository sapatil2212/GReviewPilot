/**
 * PATCH  /api/private/ai/content/[id] — pin / unpin
 * DELETE /api/private/ai/content/[id] — remove from the library
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { aiContentService } from "@/server/services/ai/aiContent.service";
import { contentPatchSchema } from "@/server/validators/content.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:content:generate");
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const input = contentPatchSchema.parse(body);
    return ok(await aiContentService.setPinned(ctx, id, input.pinned));
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "ai:content:generate");
    const { id } = await params;
    await aiContentService.remove(ctx, id);
    return ok({ deleted: true }, { message: "Deleted" });
  } catch (err) {
    return handleError(err);
  }
}
