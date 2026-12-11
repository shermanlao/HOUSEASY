/**
 * Measure collapse query time with property_ref_no vs metadata.
 * Requires DATABASE_URL.
 *
 *   npx tsx scripts/bench-listing-collapse.ts
 */
import { performance } from "node:perf_hooks";
import { prisma } from "../src/lib/db";
import { publicListingScopeWhere } from "../src/lib/listing-public-scope";
import { getCollapsedListingSlices } from "../src/lib/listing-collapse-cache";

async function timeMs(label: string, fn: () => Promise<unknown>) {
  const t0 = performance.now();
  const result = await fn();
  const ms = performance.now() - t0;
  console.log(`${label}: ${ms.toFixed(1)}ms`);
  return { ms, result };
}

async function main() {
  const where = publicListingScopeWhere();

  await timeMs("findMany slim collapse columns", () =>
    prisma.propertyListing.findMany({
      where,
      select: {
        id: true,
        type: true,
        sourceId: true,
        estate: true,
        saleableArea: true,
        grossArea: true,
        propertyRefNo: true,
        price: true,
        priceDisplay: true,
        postedAt: true,
        sourceUpdatedAt: true,
        fetchedAt: true,
      },
    })
  );

  await timeMs("findMany with metadata column", () =>
    prisma.propertyListing.findMany({
      where,
      select: { id: true, metadata: true },
    })
  );

  await timeMs("full collapse pipeline (slim)", () =>
    getCollapsedListingSlices(where, "latest")
  );

  await timeMs("full collapse pipeline memory-cached (2nd call)", () =>
    getCollapsedListingSlices(where, "latest", { usePublicCache: true })
  );

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});