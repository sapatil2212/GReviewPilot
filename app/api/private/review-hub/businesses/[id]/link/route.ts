import type { NextRequest } from "next/server";
import { dashboard } from "@/server/review-hub/http";
import { businessService } from "@/server/review-hub/business.service";
import { siteOrigin } from "@/server/review-hub/origin";
import { reviewUrl } from "@/server/review-hub/qr";
import { NotFoundError } from "@/server/utils/errors";
import { UUID_RE } from "@/lib/review-hub/constants";
import { ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest, c: { params: Promise<{ id: string }> }) {
  return dashboard("qr:read", async (ctx) => {
    const { id } = await c.params;
    if (!UUID_RE.test(id)) throw new NotFoundError("Business not found");
    const { token, hasGoogleLink } = await businessService.defaultLink(ctx, id);
    return ok({ url: reviewUrl(siteOrigin(req), token), hasGoogleLink });
  });
}