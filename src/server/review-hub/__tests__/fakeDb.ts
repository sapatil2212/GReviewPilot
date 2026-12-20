/* Minimal in-memory stand-in for the Prisma client, only what the services touch. */
import type { PrismaClient } from "@prisma/client";

type Row = Record<string, unknown> & { id?: string };

function matches(row: Row, where: Record<string, unknown> | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    if (v && typeof v === "object" && !(v instanceof Date)) {
      const o = v as Record<string, unknown>;
      if ("gte" in o) return (row[k] as Date) >= (o.gte as Date);
      if ("in" in o) return (o.in as unknown[]).includes(row[k]);
      return true;
    }
    return row[k] === v;
  });
}

function table(rows: Row[], include?: (row: Row) => Row) {
  return {
    rows,
    findFirst: async ({ where }: { where?: Record<string, unknown> }) => {
      const r = rows.find((x) => matches(x, where));
      return r ? (include ? include(r) : r) : null;
    },
    findMany: async ({ where }: { where?: Record<string, unknown> } = {}) =>
      rows.filter((x) => matches(x, where)).map((r) => (include ? include(r) : r)),
    count: async ({ where }: { where?: Record<string, unknown> } = {}) => rows.filter((x) => matches(x, where)).length,
    create: async ({ data }: { data: Row }) => {
      const r = { id: `id${rows.length + 1}`, createdAt: new Date(), ...data };
      rows.push(r);
      return r;
    },
    update: async ({ where, data }: { where: Row; data: Row }) => {
      const r = rows.find((x) => x.id === where.id);
      if (!r) throw new Error("not found");
      for (const [k, v] of Object.entries(data)) {
        if (v && typeof v === "object" && "increment" in (v as object)) r[k] = ((r[k] as number) ?? 0) + (v as { increment: number }).increment;
        else r[k] = v;
      }
      return r;
    },
  };
}

export function makeFakeDb(seed: {
  businesses?: Row[];
  allInOnes?: Row[];
  qrCodes?: Row[];
  campaigns?: Row[];
  events?: Row[];
  aiRequests?: Row[];
  approvals?: Row[];
}) {
  const businesses = seed.businesses ?? [];
  const withBiz = (r: Row): Row => ({ ...r, business: businesses.find((b) => b.id === r.businessId) });
  const db = {
    rvBusiness: table(businesses),
    rvAllInOneQr: table(seed.allInOnes ?? [], withBiz),
    rvQrCode: table(seed.qrCodes ?? [], (r) => ({
      ...withBiz(r),
      campaign: (seed.campaigns ?? []).find((c) => c.id === r.campaignId) ?? null,
    })),
    rvCampaign: table(seed.campaigns ?? []),
    rvEvent: table(seed.events ?? []),
    rvAiRequest: table(seed.aiRequests ?? []),
    rvApproval: table(seed.approvals ?? []),
  };
  return db as unknown as PrismaClient & typeof db;
}