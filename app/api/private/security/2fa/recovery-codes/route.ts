/**
 * POST /api/private/security/2fa/recovery-codes — regenerate recovery codes.
 */

import type { NextRequest } from "next/server";
import { requireSession } from "@/server/auth/requireSession";
import { twoFactorService } from "@/server/services/twoFactor.service";
import { twoFactorCodeSchema } from "@/server/validators/twoFactor.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSession();
    const body = await req.json().catch(() => null);
    const { code } = twoFactorCodeSchema.parse(body);
    return ok(await twoFactorService.regenerateRecoveryCodes(ctx, code), {
      message: "Recovery codes regenerated",
    });
  } catch (err) {
    return handleError(err);
  }
}
