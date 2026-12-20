/**
 * GET  /api/private/campaigns — list review campaigns
 * POST /api/private/campaigns — create a campaign (optionally with recipients)
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { campaignService } from "@/server/services/campaign.service";
import { createCampaignSchema } from "@/server/validators/campaign.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "campaign:read");
    const url = new URL(req.url);
    return ok(await campaignService.list(ctx, url.searchParams));
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "campaign:manage");
    const body = await req.json().catch(() => null);
    const input = createCampaignSchema.parse(body);
    return ok(await campaignService.create(ctx, input), { message: "Campaign created" });
  } catch (err) {
    return handleError(err);
  }
}
