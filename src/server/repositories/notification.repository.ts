/**
 * Notification repository — tenant-scoped persistence for the in-app feed.
 *
 * Visibility rule (applied in every read): a user sees a notification when it
 * belongs to their tenant AND is either workspace-wide (userId = null) or
 * addressed to them. Read state on a workspace-wide row is shared across the
 * tenant on purpose — small teams treat "someone handled it" as handled.
 */

import { Prisma, type NotificationType } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { buildOrderBy, type PaginationQuery } from "@/server/utils/pagination";

const SORTABLE = ["createdAt", "readAt", "level", "type"] as const;

/** WHERE clause for "notifications this user may see". */
function visibilityWhere(
  tenantId: string,
  userId: string,
): Prisma.NotificationWhereInput {
  return {
    tenantId,
    OR: [{ userId: null }, { userId }],
  };
}

export const notificationRepository = {
  create(data: Prisma.NotificationCreateInput) {
    return prisma.notification.create({ data });
  },

  findByDedupeKey(tenantId: string, dedupeKey: string) {
    return prisma.notification.findFirst({
      where: { tenantId, dedupeKey },
    });
  },

  findByIdVisible(id: string, tenantId: string, userId: string) {
    return prisma.notification.findFirst({
      where: { id, ...visibilityWhere(tenantId, userId) },
    });
  },

  list(args: {
    tenantId: string;
    userId: string;
    filter: { unreadOnly?: boolean; type?: NotificationType };
    pagination: PaginationQuery;
  }) {
    const where: Prisma.NotificationWhereInput = {
      ...visibilityWhere(args.tenantId, args.userId),
      ...(args.filter.unreadOnly ? { readAt: null } : {}),
      ...(args.filter.type ? { type: args.filter.type } : {}),
    };
    const orderBy = buildOrderBy(args.pagination, SORTABLE, "createdAt");
    const skip = (args.pagination.page - 1) * args.pagination.pageSize;
    const take = args.pagination.pageSize;

    return prisma
      .$transaction([
        prisma.notification.findMany({ where, orderBy, skip, take }),
        prisma.notification.count({ where }),
      ])
      .then(([items, total]) => ({ items, total }));
  },

  unreadCount(tenantId: string, userId: string) {
    return prisma.notification.count({
      where: { ...visibilityWhere(tenantId, userId), readAt: null },
    });
  },

  markRead(tenantId: string, userId: string, ids: string[]) {
    return prisma.notification.updateMany({
      where: {
        id: { in: ids },
        ...visibilityWhere(tenantId, userId),
        readAt: null,
      },
      data: { readAt: new Date() },
    });
  },

  markAllRead(tenantId: string, userId: string) {
    return prisma.notification.updateMany({
      where: { ...visibilityWhere(tenantId, userId), readAt: null },
      data: { readAt: new Date() },
    });
  },

  remove(id: string, tenantId: string, userId: string) {
    return prisma.notification.deleteMany({
      where: { id, ...visibilityWhere(tenantId, userId) },
    });
  },

  clearRead(tenantId: string, userId: string) {
    return prisma.notification.deleteMany({
      where: { ...visibilityWhere(tenantId, userId), readAt: { not: null } },
    });
  },

  /** Fan-out helper for platform announcements — one workspace-wide row per tenant. */
  createManyForTenants(
    rows: Array<Prisma.NotificationCreateManyInput>,
  ) {
    // skipDuplicates makes re-publishing an announcement idempotent against the
    // [tenantId, dedupeKey] unique index.
    return prisma.notification.createMany({ data: rows, skipDuplicates: true });
  },
};
