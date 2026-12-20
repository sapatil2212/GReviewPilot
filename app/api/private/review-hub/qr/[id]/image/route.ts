import type { NextRequest } from "next/server";
import { dashboard, qrImageResponse } from "@/server/review-hub/http";
import { getReviewQrForImage } from "@/server/review-hub/reviewQr.service";
import { siteOrigin } from "@/server/review-hub/origin";
import { reviewUrl } from "@/server/review-hub/qr";

export const runtime = "nodejs";

export async function GET(req: NextRequest, c: { params: Promise<{ id: string }> }) {
  return dashboard("qr:read", async (ctx) => {
    const { id } = await c.params;
    const qr = await getReviewQrForImage(ctx, id);
    return qrImageResponse(req, {
      url: reviewUrl(siteOrigin(req), qr.token),
      label: qr.label,
      fgColor: qr.fgColor,
      bgColor: qr.bgColor,
      includeLogo: qr.includeLogo,
      logoUrl: qr.business.logoUrl,
    });
  });
}