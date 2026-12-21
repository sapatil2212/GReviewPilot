import type { NextRequest } from "next/server";
import { dashboard, readJson, createLimit } from "@/server/review-hub/http";
import { createAllInOne, listAllInOne } from "@/server/review-hub/allInOne.service";
import { siteOrigin } from "@/server/review-hub/origin";
import { hubUrl } from "@/server/review-hub/qr";
import { allInOneBodySchema } from "@/server/validators/reviewHub.schema";
import { ok } from "@/server/utils/response";
import { subscriptionService } from "@/server/services/subscription.service";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return dashboard("qr:read", async (ctx) => {
    const origin = siteOrigin(req);
    const rows = await listAllInOne(ctx);
    return ok(rows.map((r) => ({ ...r, url: hubUrl(origin, r.token) })));
  });
}

export async function POST(req: NextRequest) {
  return dashboard("qr:manage", async (ctx) => {
    createLimit(ctx);
    await subscriptionService.assertWithinLimit(ctx, "qrCodes");
    const input = allInOneBodySchema.parse(await readJson(req));
    const { id, token } = await createAllInOne(ctx, input);
    return ok({ id, token, url: hubUrl(siteOrigin(req), token) }, { message: "QR code created", status: 201 });
  });
}
