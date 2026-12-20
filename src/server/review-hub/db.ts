import type { PrismaClient } from "@prisma/client";

/**
 * Returns the injected client (tests) or the shared Prisma singleton.
 * The singleton is imported lazily so pure unit tests never load env/DB code.
 */
export async function getDb(db?: PrismaClient): Promise<PrismaClient> {
  if (db) return db;
  return (await import("@/server/db/prisma")).prisma;
}