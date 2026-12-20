/**
 * POST /api/super-admin/support/[id]/reply — super admin replies to a ticket.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { supportService } from "@/server/services/support.service";
import { replyTicketSchema } from "@/server/validators/support.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSuperAdminSession();
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const input = replyTicketSchema.parse(body);
    return ok(await supportService.replyAsAdmin(ctx, id, input.body), { message: "Reply sent" });
  } catch (err) {
    return handleError(err);
  }
}
