/**
 * GET   /api/private/leads/[id] — lead detail (fields + notes)
 * PATCH /api/private/leads/[id] — status / assignee / follow-up / source
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { leadService } from "@/server/services/lead.service";
import { updateLeadSchema } from "@/server/validators/lead.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "site:lead:read");
    const { id } = await params;
    return ok(await leadService.get(ctx, id));
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "lead:manage");
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const input = updateLeadSchema.parse(body);
    return ok(await leadService.update(ctx, id, input), { message: "Lead updated" });
  } catch (err) {
    return handleError(err);
  }
}
