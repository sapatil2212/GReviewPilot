/**
 * POST /api/private/security/2fa/setup — begin enrolment (secret + QR).
 */

import { requireSession } from "@/server/auth/requireSession";
import { twoFactorService } from "@/server/services/twoFactor.service";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function POST() {
  try {
    const ctx = await requireSession();
    return ok(await twoFactorService.setup(ctx));
  } catch (err) {
    return handleError(err);
  }
}
