import type { NextRequest } from "next/server";
import { dashboard, readJson } from "@/server/review-hub/http";
import { businessService } from "@/server/review-hub/business.service";
import { businessPatchSchema } from "@/server/validators/reviewHub.schema";
import { NotFoundError } from "@/server/utils/errors";
import { UUID_RE } from "@/lib/review-hub/constants";
import { ok } from "@/server/utils/response";
import { subscriptionService } from "@/server/services/subscription.service";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

async function idOf(c: Ctx): Promise<string> {
  const { id } = await c.params;
  if (!UUID_RE.test(id)) throw new NotFoundError("Business not found");
  return id;
}

export async function GET(_req: NextRequest, c: Ctx) {
  return dashboard("qr:read", async (ctx) => ok(await businessService.get(ctx, await idOf(c))));
}

export async function PATCH(req: NextRequest, c: Ctx) {
  return dashboard("qr:manage", async (ctx) => {
    const id = await idOf(c);
    const input = businessPatchSchema.parse(await readJson(req));
    if (input.socialLinks !== undefined) {
      await subscriptionService.assertSocialLinksWithinLimit(ctx, input.socialLinks.length);
    }
    return ok(await businessService.update(ctx, id, input), { message: "Business updated" });
  });
}

export async function DELETE(_req: NextRequest, c: Ctx) {
  return dashboard("qr:manage", async (ctx) => {
    await businessService.remove(ctx, await idOf(c));
    return ok({ deleted: true }, { message: "Business deleted" });
  });
}
