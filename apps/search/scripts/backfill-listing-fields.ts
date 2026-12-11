import { prisma } from "../src/lib/db";
import {
  computeListingBackfillPatch,
  type ListingBackfillRow,
} from "../src/lib/listing-backfill";
import { isUnknownDistrict } from "../src/lib/district-inference";

const SAMPLE_SIZE = 12;

function parseArgs() {
  const apply = process.argv.includes("--apply");
  const dryRun = !apply;
  const onlyUnknownDistrict = process.argv.includes("--district-only");
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const limit = limitArg ? parseInt(limitArg.split("=")[1] ?? "", 10) : undefined;
  return { dryRun, apply, onlyUnknownDistrict, limit };
}

async function main() {
  const { dryRun, onlyUnknownDistrict, limit } = parseArgs();
  const rows = await prisma.propertyListing.findMany({
  orderBy: { fetchedAt: "asc" },
  ...(limit ? { take: limit } : {}),
  });

  let scanned = 0;
  let wouldUpdate = 0;
  const samples: {
    id: string;
    patch: NonNullable<ReturnType<typeof computeListingBackfillPatch>>;
  }[] = [];

  for (const row of rows) {
    if (onlyUnknownDistrict && !isUnknownDistrict(row.district)) continue;
    scanned += 1;
    const patch = computeListingBackfillPatch(row as ListingBackfillRow);
    if (!patch) continue;
    wouldUpdate += 1;
    if (samples.length < SAMPLE_SIZE) {
      samples.push({ id: row.id, patch });
    }
    if (!dryRun) {
      await prisma.propertyListing.update({
        where: { id: row.id },
        data: { ...patch, updatedAt: new Date() },
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: dryRun ? "dry-run" : "apply",
        onlyUnknownDistrict,
        scanned,
        wouldUpdate,
        sample: samples,
      },
      null,
      2
    )
  );

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});