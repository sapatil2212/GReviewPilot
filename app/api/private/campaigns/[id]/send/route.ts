/**
 * POST /api/private/campaigns/[id]/send — send (email) or prepare (sms/whatsapp/qr).
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { requirePermission } from "@/server/permissions/permissions";
import { campaignService } from "@/server/services/campaign.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSession();
    requirePermission(ctx, "campaign:manage");
    const { id } = await params;
    const result = await campaignService.send(ctx, id);
    return ok(result, { message: `Campaign processed: ${result.sent} sent, ${result.failed} failed` });
  } catch (err) {
    return handleError(err);
  }
}
