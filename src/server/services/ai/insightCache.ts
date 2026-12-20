/**
 * Shared AiInsight cache helpers.
 *
 * Every advanced-AI report (health score, competitor intel, website audit,
 * action center, business coach, photo analysis, marketing calendar,
 * reputation) is expensive to compute and cheap to reuse, so they all cache
 * into the AiInsight table keyed by (tenant, kind, locationId, periodDays).
 *
 * locationId is nullable, so we never use findUnique/upsert — always
 * find-then-write, reading the newest row to survive a rare concurrent insert.
 */

import { AiInsightKind, Prisma, type AiInsight } from "@prisma/client";
import { prisma } from "@/server/db/prisma";

export interface SerializedInsight {
  kind: AiInsightKind;
  payload: unknown;
  source: string;
  sampleSize: number;
  generatedAt: string;
  periodDays: number;
  locationId: string | null;
}

export function serializeInsight(row: AiInsight): SerializedInsight {
  return {
    kind: row.kind,
    payload: row.payload,
    source: row.source,
    sampleSize: row.sampleSize,
    generatedAt: row.generatedAt.toISOString(),
    periodDays: row.periodDays,
    locationId: row.locationId,
  };
}

export function getCachedInsight(
  tenantId: string,
  kind: AiInsightKind,
  periodDays: number,
  locationId?: string | null,
) {
  return prisma.aiInsight.findFirst({
    where: { tenantId, kind, locationId: locationId ?? null, periodDays },
    orderBy: { generatedAt: "desc" },
  });
}

export async function saveInsight(args: {
  tenantId: string;
  kind: AiInsightKind;
  periodDays: number;
  locationId?: string | null;
  payload: unknown;
  source: "ai" | "heuristic";
  sampleSize: number;
  userId?: string | null;
}): Promise<AiInsight> {
  const existing = await getCachedInsight(
    args.tenantId,
    args.kind,
    args.periodDays,
    args.locationId ?? null,
  );
  const data = {
    payload: args.payload as Prisma.InputJsonValue,
    source: args.source,
    sampleSize: args.sampleSize,
    generatedById: args.userId ?? null,
    generatedAt: new Date(),
  };
  if (existing) {
    return prisma.aiInsight.update({ where: { id: existing.id }, data });
  }
  return prisma.aiInsight.create({
    data: {
      tenantId: args.tenantId,
      kind: args.kind,
      locationId: args.locationId ?? null,
      periodDays: args.periodDays,
      ...data,
    },
  });
}
