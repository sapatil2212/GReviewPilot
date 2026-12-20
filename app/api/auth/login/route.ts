/**
 * POST /api/auth/login
 *
 * Credential login with structured business errors (trial ended,
 * deleted account) that Auth.js would otherwise collapse into a
 * generic CredentialsSignin.
 */

import type { NextRequest } from "next/server";
import { signIn } from "@/server/auth/handlers";
import { authService } from "@/server/services/auth.service";
import { twoFactorService } from "@/server/services/twoFactor.service";
import { loginSchema } from "@/server/validators/auth.schema";
import { ok, handleError } from "@/server/utils/response";
import { callerKey, limiters } from "@/server/middleware/rateLimit";
import { AppError } from "@/server/utils/errors";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    limiters.login(callerKey(req));
    const body = await req.json().catch(() => null);
    const input = loginSchema.parse(body);

    let user: Awaited<ReturnType<typeof authService.verifyCredentials>>;
    try {
      user = await authService.verifyCredentials(input, req);
    } catch (err) {
      // Surface typed business errors (trial / deleted) with payload.
      return handleError(err);
    }

    // Second factor. Password is verified; if 2FA is on, require a valid code
    // before minting a session. The client resubmits with `twoFactorCode`.
    if (user.twoFactorEnabled) {
      if (!input.twoFactorCode) {
        throw new AppError(
          "TWO_FACTOR_REQUIRED",
          "Enter the 6-digit code from your authenticator app.",
          401,
          { twoFactor: true },
        );
      }
      const valid = await twoFactorService.verifyForLogin(user.id, input.twoFactorCode);
      if (!valid) {
        throw new AppError("TWO_FACTOR_INVALID", "That code isn't valid. Try again.", 401, {
          twoFactor: true,
        });
      }
    }

    const result = await signIn("credentials", {
      email: input.email,
      password: input.password,
      redirect: false,
    });

    if (!result || (typeof result === "object" && "error" in result && result.error)) {
      throw new AppError("INVALID_CREDENTIALS", "Invalid email or password", 401);
    }

    return ok({ ok: true }, { message: "Signed in" });
  } catch (err) {
    return handleError(err);
  }
}
