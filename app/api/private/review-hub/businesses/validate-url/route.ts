import type { NextRequest } from "next/server";
import { dashboard, readJson } from "@/server/review-hub/http";
import { validateGoogleReviewUrl } from "@/lib/review-hub/google-url";
import { validateUrlSchema } from "@/server/validators/reviewHub.schema";
import { ok } from "@/server/utils/response";

export const runtime = "nodejs";

/** Pure string validation. The URL is never fetched. */
export async function POST(req: NextRequest) {
  return dashboard("qr:read", async () => {
    const { url } = validateUrlSchema.parse(await readJson(req));
    return ok(validateGoogleReviewUrl(url));
  });
}