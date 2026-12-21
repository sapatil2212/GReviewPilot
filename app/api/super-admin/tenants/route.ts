/**
 * GET /api/super-admin/tenants — List & search workspaces.
 * POST /api/super-admin/tenants — Create / onboard a workspace (with optional owner + payment).
 */

import { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { superAdminService } from "@/server/services/superAdmin.service";
import { createTenantSchema } from "@/server/validators/superAdmin.schema";
import { ok, handleError } from "@/server/utils/response";
import { TenantStatus, TenantPlan } from "@prisma/client";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdminSession();

    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search") || undefined;
    const status = (searchParams.get("status") as TenantStatus) || undefined;
    const plan = (searchParams.get("plan") as TenantPlan) || undefined;
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = parseInt(searchParams.get("limit") || "15", 10);

    const result = await superAdminService.getTenants({
      search,
      status,
      plan,
      page,
      limit,
    });

    return ok(result);
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSuperAdminSession();
    const body = await req.json().catch(() => null);
    const input = createTenantSchema.parse(body);

    const result = await superAdminService.createTenant(input, {
      userId: ctx.userId,
      email: ctx.email,
    });

    return ok(result, { status: 201, message: "Workspace onboarded successfully" });
  } catch (err) {
    return handleError(err);
  }
}
