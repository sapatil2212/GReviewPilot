/**
 * POST /api/private/campaigns/[id]/recipients — add recipients to a campaign.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { campaignService } from "@/server/services/campaign.service";
import { addRecipientsSchema } from "@/server/validators/campaign.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "campaign:manage");
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const input = addRecipientsSchema.parse(body);
    return ok(await campaignService.addRecipients(ctx, id, input.recipients), { message: "Recipients added" });
  } catch (err) {
    return handleError(err);
  }
}
