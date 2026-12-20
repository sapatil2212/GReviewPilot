import type { NextRequest } from "next/server";
import { assertToken, publicRateLimit } from "@/server/review-hub/guards";
import { publicConfig, resolvePublicTarget } from "@/server/review-hub/public.service";
import { NotFoundError } from "@/server/utils/errors";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(req: NextRequest, c: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await c.params;
    publicRateLimit(req, "get", 120);
    assertToken(token);
    const target = await resolvePublicTarget(token);
    if (!target) throw new NotFoundError("Not found");
    const res = ok(publicConfig(target));
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err) {
    return handleError(err);
  }
}