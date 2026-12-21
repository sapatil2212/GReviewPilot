/**
 * PATCH /api/super-admin/users/[id] — Update user profile, role, status, workspace, or password.
 * DELETE /api/super-admin/users/[id] — Soft-delete or hard-delete (`?hard=true`) user.
 */

import { NextRequest } from "next/server";
import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { superAdminService } from "@/server/services/superAdmin.service";
import { updateUserSchema } from "@/server/validators/superAdmin.schema";
import { ok, handleError } from "@/server/utils/response";

export const runtime = "nodejs";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireSuperAdminSession();
    const { id: targetUserId } = await params;
    const body = await req.json().catch(() => null);
    const parsed = updateUserSchema.parse(body);

    const updatedUser = await superAdminService.updateUser(
      targetUserId,
      parsed,
      ctx.userId,
    );

    return ok(updatedUser, { message: "User updated successfully" });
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
    const { id: targetUserId } = await params;
    const hardDelete = new URL(req.url).searchParams.get("hard") === "true";

    const result = await superAdminService.deleteUser(
      targetUserId,
      ctx.userId,
      hardDelete,
    );

    return ok(result, { message: hardDelete ? "User permanently deleted" : "User deleted" });
  } catch (err) {
    return handleError(err);
  }
}
