import { dashboard } from "@/server/review-hub/http";
import { businessService } from "@/server/review-hub/business.service";
import { ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  return dashboard("qr:read", async (ctx) => ok(await businessService.fromSetup(ctx)));
}