/**
 * GET  /api/private/support — the tenant's support tickets
 * POST /api/private/support — open a new ticket
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { supportService } from "@/server/services/support.service";
import { createTicketSchema } from "@/server/validators/support.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "support:read");
    const url = new URL(req.url);
    return ok(await supportService.listForTenant(ctx, url.searchParams));
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "support:manage");
    const body = await req.json().catch(() => null);
    const input = createTicketSchema.parse(body);
    return ok(await supportService.createForTenant(ctx, input), { message: "Ticket created" });
  } catch (err) {
    return handleError(err);
  }
}
