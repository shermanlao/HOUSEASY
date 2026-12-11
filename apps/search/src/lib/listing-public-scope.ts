import type { Prisma } from "@prisma/client";

/** Demo rows from prisma/seed.ts — hidden from public search, not deleted from DB. */
export const SEED_LISTING_EXTERNAL_IDS = new Set([
  "seed-1001",
  "seed-1002",
  "seed-2001",
]);

export function isSeedListing(externalId: string, sourceId?: string): boolean {
  if (SEED_LISTING_EXTERNAL_IDS.has(externalId)) return true;
  if (externalId.startsWith("seed-")) return true;
  return false;
}

/** Prisma filter: exclude demo/seed listings from public listing queries. */
export function publicListingScopeWhere(): Prisma.PropertyListingWhereInput {
  return {
    NOT: {
      OR: [
        { externalId: { startsWith: "seed-" } },
        { externalId: { in: [...SEED_LISTING_EXTERNAL_IDS] } },
      ],
    },
  };
}