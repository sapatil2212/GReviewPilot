/**
 * GET    /api/private/campaigns/[id] — campaign + recipients
 * PATCH  /api/private/campaigns/[id] — edit a draft campaign
 * DELETE /api/private/campaigns/[id] — delete a campaign
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { campaignService } from "@/server/services/campaign.service";
import { updateCampaignSchema } from "@/server/validators/campaign.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "campaign:read");
    const { id } = await params;
    return ok(await campaignService.get(ctx, id));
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
    requirePermission(ctx, "campaign:manage");
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const input = updateCampaignSchema.parse(body);
    return ok(await campaignService.update(ctx, id, input), { message: "Campaign updated" });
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
    requirePermission(ctx, "campaign:manage");
    const { id } = await params;
    await campaignService.remove(ctx, id);
    return ok({ deleted: true }, { message: "Campaign deleted" });
  } catch (err) {
    return handleError(err);
  }
}
