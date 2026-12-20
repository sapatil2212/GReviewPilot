import type { NextRequest } from "next/server";
import { dashboard } from "@/server/review-hub/http";
import { removeAllInOne } from "@/server/review-hub/allInOne.service";
import { ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function DELETE(_req: NextRequest, c: { params: Promise<{ id: string }> }) {
  return dashboard("qr:manage", async (ctx) => {
    const { id } = await c.params;
    await removeAllInOne(ctx, id);
    return ok({ deleted: true }, { message: "QR code deleted" });
  });
}