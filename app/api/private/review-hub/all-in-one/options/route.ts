import { dashboard } from "@/server/review-hub/http";
import { allInOneOptions } from "@/server/review-hub/allInOne.service";
import { ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  return dashboard("qr:read", async (ctx) => ok(await allInOneOptions(ctx)));
}