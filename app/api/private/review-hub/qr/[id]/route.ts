import type { NextRequest } from "next/server";
import { dashboard, readJson } from "@/server/review-hub/http";
import { removeReviewQr, updateReviewQr } from "@/server/review-hub/reviewQr.service";
import { reviewQrPatchSchema } from "@/server/validators/reviewHub.schema";
import { ok } from "@/server/utils/response";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, c: Ctx) {
  return dashboard("qr:manage", async (ctx) => {
    const { id } = await c.params;
    await updateReviewQr(ctx, id, reviewQrPatchSchema.parse(await readJson(req)));
    return ok({ updated: true });
  });
}

export async function DELETE(_req: NextRequest, c: Ctx) {
  return dashboard("qr:manage", async (ctx) => {
    const { id } = await c.params;
    await removeReviewQr(ctx, id);
    return ok({ deleted: true }, { message: "QR code deleted" });
  });
}