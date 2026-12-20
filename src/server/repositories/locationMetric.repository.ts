/**
 * Location daily-metric repository — Google Business Profile Performance data.
 *
 * Writes are idempotent per window: the PERFORMANCE sync re-fetches a rolling
 * window and replaces it wholesale (delete + createMany in one transaction),
 * so a re-run never double-counts and always reflects Google's latest numbers.
 */

import { Prisma, type PerformanceMetric } from "@prisma/client";
import { prisma } from "@/server/db/prisma";

/** The impression metrics that together make up "profile views". */
export const IMPRESSION_METRICS: PerformanceMetric[] = [
  "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
  "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
  "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
  "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
];

export const locationMetricRepository = {
  /**
   * Replace a location's metric rows from `fromDate` onward with a fresh set.
   * Wholesale replacement is what makes the sync idempotent.
   */
  async replaceWindow(
    tenantId: string,
    locationId: string,
    fromDate: Date,
    rows: Array<{ date: Date; metric: PerformanceMetric; value: number }>,
  ): Promise<number> {
    const data: Prisma.LocationDailyMetricCreateManyInput[] = rows.map((r) => ({
      tenantId,
      locationId,
      date: r.date,
      metric: r.metric,
      value: r.value,
    }));

    await prisma.$transaction([
      prisma.locationDailyMetric.deleteMany({
        where: { locationId, date: { gte: fromDate } },
      }),
      ...(data.length > 0
        ? [prisma.locationDailyMetric.createMany({ data, skipDuplicates: true })]
        : []),
    ]);
    return data.length;
  },

  totalsByMetric(args: {
    tenantId: string;
    from: Date;
    to: Date;
    locationId?: string;
  }) {
    return prisma.locationDailyMetric.groupBy({
      by: ["metric"],
      where: {
        tenantId: args.tenantId,
        ...(args.locationId ? { locationId: args.locationId } : {}),
        date: { gte: args.from, lte: args.to },
      },
      _sum: { value: true },
    });
  },

  findWindow(args: {
    tenantId: string;
    from: Date;
    to: Date;
    locationId?: string;
  }) {
    return prisma.locationDailyMetric.findMany({
      where: {
        tenantId: args.tenantId,
        ...(args.locationId ? { locationId: args.locationId } : {}),
        date: { gte: args.from, lte: args.to },
      },
      select: { date: true, metric: true, value: true },
      orderBy: { date: "asc" },
    });
  },

  /** Newest metric date on record for a tenant — powers the "data through" label. */
  async latestDate(tenantId: string, locationId?: string): Promise<Date | null> {
    const row = await prisma.locationDailyMetric.findFirst({
      where: {
        tenantId,
        ...(locationId ? { locationId } : {}),
      },
      orderBy: { date: "desc" },
      select: { date: true },
    });
    return row?.date ?? null;
  },
};
