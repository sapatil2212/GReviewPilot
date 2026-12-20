/**
 * GET /api/super-admin/settings — platform settings
 * PUT /api/super-admin/settings — update a single setting
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { platformService } from "@/server/services/platform.service";
import { setSettingSchema } from "@/server/validators/platform.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireSuperAdminSession();
    return ok(await platformService.getSettings());
  } catch (err) {
    return handleError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const ctx = await requireSuperAdminSession();
    const body = await req.json().catch(() => null);
    const { key, value } = setSettingSchema.parse(body);
    return ok(await platformService.setSetting(ctx, key, value), { message: "Setting saved" });
  } catch (err) {
    return handleError(err);
  }
}
