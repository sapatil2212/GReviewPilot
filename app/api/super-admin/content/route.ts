/**
 * GET  /api/super-admin/content — marketing CMS blocks
 * POST /api/super-admin/content — create or update a block (by key)
 */

import type { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { platformService } from "@/server/services/platform.service";
import { upsertContentSchema } from "@/server/validators/platform.schema";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    await requireSuperAdminSession();
    return ok(await platformService.listContent());
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSuperAdminSession();
    const body = await req.json().catch(() => null);
    const input = upsertContentSchema.parse(body);
    return ok(await platformService.upsertContent(ctx, input), { message: "Content saved" });
  } catch (err) {
    return handleError(err);
  }
}
