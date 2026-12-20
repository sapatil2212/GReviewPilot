/**
 * Review campaign repository.
 *
 * Campaigns ask past customers for a review over a channel; each recipient
 * carries a unique tracking token that drives the click + conversion funnel.
 */

import {
  Prisma,
  CampaignRecipientStatus,
  CampaignStatus,
  type CampaignChannel,
} from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { buildOrderBy, type PaginationQuery } from "@/server/utils/pagination";

const SORTABLE = ["createdAt", "name", "status", "sentAt"] as const;

export const campaignRepository = {
  create(data: Prisma.ReviewCampaignCreateInput) {
    return prisma.reviewCampaign.create({ data });
  },

  findByIdForTenant(id: string, tenantId: string) {
    return prisma.reviewCampaign.findFirst({ where: { id, tenantId } });
  },

  update(id: string, data: Prisma.ReviewCampaignUpdateInput) {
    return prisma.reviewCampaign.update({ where: { id }, data });
  },

  remove(id: string, tenantId: string) {
    return prisma.reviewCampaign.deleteMany({ where: { id, tenantId } });
  },

  list(args: { tenantId: string; filter: { status?: CampaignStatus; channel?: CampaignChannel }; pagination: PaginationQuery }) {
    const where: Prisma.ReviewCampaignWhereInput = {
      tenantId: args.tenantId,
      ...(args.filter.status ? { status: args.filter.status } : {}),
      ...(args.filter.channel ? { channel: args.filter.channel } : {}),
      ...(args.pagination.search ? { name: { contains: args.pagination.search } } : {}),
    };
    const orderBy = buildOrderBy(args.pagination, SORTABLE, "createdAt");
    const skip = (args.pagination.page - 1) * args.pagination.pageSize;
    const take = args.pagination.pageSize;
    return prisma
      .$transaction([
        prisma.reviewCampaign.findMany({ where, orderBy, skip, take }),
        prisma.reviewCampaign.count({ where }),
      ])
      .then(([items, total]) => ({ items, total }));
  },

  addRecipients(rows: Prisma.CampaignRecipientCreateManyInput[]) {
    return prisma.campaignRecipient.createMany({ data: rows });
  },

  listRecipients(campaignId: string, status?: CampaignRecipientStatus) {
    return prisma.campaignRecipient.findMany({
      where: { campaignId, ...(status ? { status } : {}) },
      orderBy: { createdAt: "asc" },
    });
  },

  countRecipients(campaignId: string) {
    return prisma.campaignRecipient.count({ where: { campaignId } });
  },

  updateRecipient(id: string, data: Prisma.CampaignRecipientUpdateInput) {
    return prisma.campaignRecipient.update({ where: { id }, data });
  },

  findRecipientByToken(token: string) {
    return prisma.campaignRecipient.findUnique({ where: { token } });
  },

  incrementCounters(
    campaignId: string,
    delta: Partial<Record<"recipientCount" | "sentCount" | "clickCount" | "conversionCount" | "failedCount", number>>,
  ) {
    const data: Prisma.ReviewCampaignUpdateInput = {};
    for (const [k, v] of Object.entries(delta)) {
      if (v) (data as Record<string, unknown>)[k] = { increment: v };
    }
    return prisma.reviewCampaign.update({ where: { id: campaignId }, data });
  },

  stats(tenantId: string) {
    return prisma.$transaction([
      prisma.reviewCampaign.count({ where: { tenantId } }),
      prisma.reviewCampaign.aggregate({
        where: { tenantId },
        _sum: { recipientCount: true, sentCount: true, clickCount: true, conversionCount: true },
      }),
    ]);
  },
};

export { CampaignRecipientStatus, CampaignStatus };
