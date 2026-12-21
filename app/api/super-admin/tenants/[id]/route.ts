/**
 * GET /api/super-admin/tenants/[id] — Workspace details, users, and manual payments.
 * PATCH /api/super-admin/tenants/[id] — Update workspace details, status, or plan.
 * DELETE /api/super-admin/tenants/[id] — Soft-delete or hard-delete (`?hard=true`) workspace.
 */

import { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { superAdminService } from "@/server/services/superAdmin.service";
import { updateTenantSchema } from "@/server/validators/superAdmin.schema";
import { ok, handleError } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireSuperAdminSession();
    const { id: tenantId } = await params;
    const detail = await superAdminService.getTenantDetail(tenantId);
    return ok(detail);
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSuperAdminSession();
    const { id: tenantId } = await params;
    const body = await req.json().catch(() => null);
    const parsed = updateTenantSchema.parse(body);

    const updatedTenant = await superAdminService.updateTenant(
      tenantId,
      parsed,
      ctx.userId,
    );

    return ok(updatedTenant, { message: "Workspace updated successfully" });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSuperAdminSession();
    const { id: tenantId } = await params;
    const hardDelete = new URL(req.url).searchParams.get("hard") === "true";

    const result = await superAdminService.deleteTenant(tenantId, ctx.userId, hardDelete);
    return ok(result, { message: hardDelete ? "Workspace permanently deleted" : "Workspace deleted" });
  } catch (err) {
    return handleError(err);
  }
}
