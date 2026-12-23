/**
 * Time collapseDuplicateListingSlices on the public catalogue.
 * Requires DATABASE_URL.
 *
 *   npx tsx scripts/bench-collapse-cpu.ts
 */
import { performance } from "node:perf_hooks";
import { prisma } from "../src/lib/db";
import { publicListingScopeWhere } from "../src/lib/listing-public-scope";
import {
  LISTING_COLLAPSE_SELECT,
  collapseDuplicateListingSlices,
  toCollapseSlice,
} from "../src/lib/listing-collapse";

async function main() {
  const where = publicListingScopeWhere();
  const rows = await prisma.propertyListing.findMany({
    where,
    select: LISTING_COLLAPSE_SELECT,
  });
  const slices = rows.map(toCollapseSlice);
  console.log(`public listings loaded: ${slices.length}`);

  const t0 = performance.now();
  const collapsed = collapseDuplicateListingSlices(slices);
  const ms = performance.now() - t0;
  console.log(`collapseDuplicateListingSlices: ${ms.toFixed(1)}ms`);
  console.log(`collapsed rows: ${collapsed.length}`);

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});