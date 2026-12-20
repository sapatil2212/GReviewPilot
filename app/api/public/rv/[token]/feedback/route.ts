import type { NextRequest } from "next/server";
import { assertSameOrigin, assertToken, publicRateLimit } from "@/server/review-hub/guards";
import { feedback, resolvePublicTarget } from "@/server/review-hub/public.service";
import { feedbackSchema } from "@/server/validators/reviewHub.schema";
import { NotFoundError } from "@/server/utils/errors";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(req: NextRequest, c: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await c.params;
    assertToken(token);
    assertSameOrigin(req);
    publicRateLimit(req, "feedback", 20);
    const body = feedbackSchema.parse(await req.json().catch(() => null));
    const target = await resolvePublicTarget(token);
    if (!target) throw new NotFoundError("Not found");
    return ok(await feedback(target, body));
  } catch (err) {
    return handleError(err);
  }
}