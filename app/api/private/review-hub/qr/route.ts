import type { NextRequest } from "next/server";
import { dashboard, readJson, createLimit } from "@/server/review-hub/http";
import { createReviewQr, listReviewQr } from "@/server/review-hub/reviewQr.service";
import { siteOrigin } from "@/server/review-hub/origin";
import { reviewUrl } from "@/server/review-hub/qr";
import { reviewQrBodySchema } from "@/server/validators/reviewHub.schema";
import { ok } from "@/server/utils/response";
import { subscriptionService } from "@/server/services/subscription.service";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return dashboard("qr:read", async (ctx) => {
    const origin = siteOrigin(req);
    const rows = await listReviewQr(ctx);
    return ok(rows.map((r) => ({ ...r, url: reviewUrl(origin, r.token) })));
  });
}

export async function POST(req: NextRequest) {
  return dashboard("qr:manage", async (ctx) => {
    createLimit(ctx);
    await subscriptionService.assertWithinLimit(ctx, "qrCodes");
    const input = reviewQrBodySchema.parse(await readJson(req));
    const { id, token } = await createReviewQr(ctx, input);
    return ok({ id, token, url: reviewUrl(siteOrigin(req), token) }, { message: "QR code created", status: 201 });
  });
}
