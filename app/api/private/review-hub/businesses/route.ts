import type { NextRequest } from "next/server";
import { dashboard, readJson } from "@/server/review-hub/http";
import { businessService } from "@/server/review-hub/business.service";
import { businessBodySchema } from "@/server/validators/reviewHub.schema";
import { siteOrigin } from "@/server/review-hub/origin";
import { reviewUrl } from "@/server/review-hub/qr";
import { ok } from "@/server/utils/response";
import { subscriptionService } from "@/server/services/subscription.service";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return dashboard("qr:read", async (ctx) => {
    const origin = siteOrigin(req);
    const rows = await businessService.list(ctx);
    return ok(rows.map((b) => ({ ...b, reviewUrl: reviewUrl(origin, b.publicToken) })));
  });
}

export async function POST(req: NextRequest) {
  return dashboard("qr:manage", async (ctx) => {
    const input = businessBodySchema.parse(await readJson(req));
    await subscriptionService.assertSocialLinksWithinLimit(ctx, input.socialLinks?.length ?? 0);
    return ok(await businessService.create(ctx, input), { message: "Business created", status: 201 });
  });
}
