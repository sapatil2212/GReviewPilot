/**
 * GET /api/private/security/2fa — current 2FA status for the signed-in user.
 */

import { requireSession } from "@/server/auth/requireSession";
import { twoFactorService } from "@/server/services/twoFactor.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireSession();
    return ok(await twoFactorService.status(ctx));
  } catch (err) {
    return handleError(err);
  }
}
