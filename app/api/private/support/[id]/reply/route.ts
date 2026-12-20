/**
 * POST /api/private/support/[id]/reply — tenant replies to their ticket.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { supportService } from "@/server/services/support.service";
import { replyTicketSchema } from "@/server/validators/support.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "support:manage");
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const input = replyTicketSchema.parse(body);
    return ok(await supportService.replyForTenant(ctx, id, input.body), { message: "Reply sent" });
  } catch (err) {
    return handleError(err);
  }
}
