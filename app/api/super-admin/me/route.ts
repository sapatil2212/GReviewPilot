/**
 * GET /api/super-admin/me — current super admin identity + live sidebar counts.
 */

import { requireSuperAdminSession } from "@/server/auth/requireSuperAdmin";
import { prisma } from "@/server/db/prisma";
import { SupportTicketStatus, TenantStatus, UserStatus } from "@prisma/client";
import { handleError, ok } from "@/server/utils/response";

export const runtime = "nodejs";

export async function GET() {
  try {
    const ctx = await requireSuperAdminSession();
    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 86_400_000);

    const [openTickets, totalTenants, totalUsers, expiringSoon] = await Promise.all([
      prisma.supportTicket.count({
        where: { status: { in: [SupportTicketStatus.OPEN, SupportTicketStatus.PENDING] } },
      }),
      prisma.tenant.count({ where: { status: { not: TenantStatus.DELETED } } }),
      prisma.user.count({ where: { status: { not: UserStatus.DELETED } } }),
      prisma.tenant.count({
        where: {
          status: { in: [TenantStatus.ACTIVE, TenantStatus.TRIAL] },
          OR: [
            { subscriptionEndAt: { gte: now, lte: sevenDaysFromNow } },
            { trialEndsAt: { gte: now, lte: sevenDaysFromNow } },
          ],
        },
      }),
    ]);

    return ok({
      admin: {
        id: ctx.userId,
        email: ctx.email,
        firstName: ctx.firstName,
        lastName: ctx.lastName,
        role: ctx.role,
      },
      badges: {
        openTickets,
        totalTenants,
        totalUsers,
        expiringSoon,
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
