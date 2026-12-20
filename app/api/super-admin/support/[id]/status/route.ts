/**
 * POST /api/super-admin/support/[id]/status — change a ticket's status.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { supportService } from "@/server/services/support.service";
import { ticketStatusSchema } from "@/server/validators/support.schema";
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
    const { status } = ticketStatusSchema.parse(body);
    return ok(await supportService.setStatus(ctx, id, status), { message: "Status updated" });
  } catch (err) {
    return handleError(err);
  }
}
