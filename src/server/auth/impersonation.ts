/**
 * Super-admin impersonation tokens.
 *
 * A super admin can obtain a short-lived, HMAC-signed token that authorizes a
 * one-time sign-in AS a tenant user (their workspace owner). The credentials
 * provider (see auth/config.ts) accepts this token in place of a password, so
 * impersonation reuses the normal session machinery rather than minting cookies
 * by hand. Tokens live for two minutes and carry the acting super admin's id
 * for the audit trail.
 */

import { UserStatus, TenantStatus } from "@prisma/client";
import { signPayload, verifySignedPayload } from "@/server/utils/crypto";
import { prisma } from "@/server/db/prisma";
import { UnauthorizedError } from "@/server/utils/errors";

const TTL_SECONDS = 120;

interface ImpersonationPayload {
  purpose: "impersonate";
  uid: string;
  by: string;
  exp: number;
}

export function mintImpersonationToken(targetUserId: string, superAdminId: string): string {
  const payload: ImpersonationPayload = {
    purpose: "impersonate",
    uid: targetUserId,
    by: superAdminId,
    exp: Math.floor((Date.now() + TTL_SECONDS * 1000) / 1000),
  };
  return signPayload(payload);
}

/**
 * Verify a token and load the target user. Returns the auth fields the
 * credentials provider needs, or throws. Enforces active user + live tenant so
 * a super admin can't impersonate into a blocked/suspended workspace.
 */
export async function resolveImpersonationUser(token: string): Promise<{
  id: string;
  email: string;
  tenantId: string;
  role: string;
  firstName: string;
  lastName: string;
  by: string;
}> {
  const payload = verifySignedPayload<ImpersonationPayload>(token);
  if (!payload || payload.purpose !== "impersonate") {
    throw new UnauthorizedError("SESSION_INVALID", "Invalid impersonation token");
  }
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    throw new UnauthorizedError("SESSION_EXPIRED", "Impersonation token expired");
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.uid },
    include: { tenant: { select: { status: true } } },
  });
  if (!user || user.status !== UserStatus.ACTIVE) {
    throw new UnauthorizedError("ACCOUNT_INACTIVE", "Target user is not active");
  }
  if (
    !user.tenant ||
    user.tenant.status === TenantStatus.SUSPENDED ||
    user.tenant.status === TenantStatus.DELETED
  ) {
    throw new UnauthorizedError("TENANT_SUSPENDED", "Target workspace is not available");
  }

  return {
    id: user.id,
    email: user.email,
    tenantId: user.tenantId,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    by: payload.by,
  };
}
