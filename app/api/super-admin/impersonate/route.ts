/**
 * POST /api/super-admin/impersonate — sign in AS a tenant's owner.
 *
 * Mints a short-lived token then exchanges it via the credentials provider,
 * which swaps the current session for the target user's. The action is audited
 * with the acting super admin's id.
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { signIn } from "@/server/auth/handlers";
import { superAdminOpsService } from "@/server/services/superAdminOps.service";
import { impersonateSchema } from "@/server/validators/platform.schema";
import { handleError, ok } from "@/server/utils/response";
import { AppError } from "@/server/utils/errors";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSuperAdminSession();
    const body = await req.json().catch(() => null);
    const { tenantId } = impersonateSchema.parse(body);

    const { token, targetEmail, tenantName } = await superAdminOpsService.startImpersonation(ctx, tenantId);

    const result = await signIn("credentials", {
      impersonationToken: token,
      redirect: false,
    });
    if (!result || (typeof result === "object" && "error" in result && result.error)) {
      throw new AppError("INTERNAL_ERROR", "Could not start impersonation session", 500);
    }

    return ok({ ok: true, redirect: "/dashboard", targetEmail, tenantName }, { message: `Now impersonating ${tenantName}` });
  } catch (err) {
    return handleError(err);
  }
}
