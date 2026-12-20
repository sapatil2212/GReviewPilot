/**
 * GET /api/private/campaigns/[id]/qr — QR image + tracking URL for a QR campaign.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { campaignService } from "@/server/services/campaign.service";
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
    return ok(await campaignService.qrDataUrl(ctx, id));
  } catch (err) {
    return handleError(err);
  }
}
