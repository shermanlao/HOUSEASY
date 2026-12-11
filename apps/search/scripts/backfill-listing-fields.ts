import { prisma } from "../src/lib/db";
import {
  buildEstateDistrictHints,
  evaluateDistrictInferenceAccuracy,
  inferDistrictAndEstate,
  isUnknownDistrict,
} from "../src/lib/district-inference";
import {
  computeListingBackfillPatch,
  type ListingBackfillRow,
} from "../src/lib/listing-backfill";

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

  const knownRows = await prisma.propertyListing.findMany({
    where: { district: { not: "未知地區" } },
    select: { estate: true, district: true },
  });
  const estateDistrictHints = buildEstateDistrictHints(knownRows);

  const accuracyRows = await prisma.propertyListing.findMany({
    where: { district: { not: "未知地區" } },
    select: {
      district: true,
      estate: true,
      title: true,
      description: true,
      address: true,
      tags: true,
      metadata: true,
    },
    take: 5000,
  });

  const accuracy = evaluateDistrictInferenceAccuracy(
    accuracyRows.map((row) => ({
      ...row,
      tags: JSON.parse(row.tags || "[]") as string[],
      metadata: JSON.parse(row.metadata || "{}"),
    })),
    estateDistrictHints
  );

  const rows = await prisma.propertyListing.findMany({
    orderBy: { fetchedAt: "asc" },
    ...(limit ? { take: limit } : {}),
  });

  let scanned = 0;
  let wouldUpdate = 0;
  let districtFilled = 0;
  let districtStillUnknown = 0;
  let typeChanges = 0;
  let priceChanges = 0;
  const samples: {
    id: string;
    patch: NonNullable<ReturnType<typeof computeListingBackfillPatch>>;
  }[] = [];

  for (const row of rows) {
    if (onlyUnknownDistrict && !isUnknownDistrict(row.district)) continue;
    scanned += 1;

    const patch = computeListingBackfillPatch(row as ListingBackfillRow, {
      districtOnly: onlyUnknownDistrict,
      estateDistrictHints,
    });

    if (isUnknownDistrict(row.district)) {
      const inferred = inferDistrictAndEstate({
        district: row.district,
        estate: row.estate,
        title: row.title,
        description: row.description,
        address: row.address,
        metadata: JSON.parse(row.metadata || "{}"),
        tags: JSON.parse(row.tags || "[]") as string[],
        estateDistrictHints,
      });
      if (inferred.district) districtFilled += 1;
      else districtStillUnknown += 1;
    }

    if (!patch) continue;
    if ("price" in patch && Object.prototype.hasOwnProperty.call(patch, "price")) {
      priceChanges += 1;
    }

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
        districtFilledAmongUnknown: districtFilled,
        districtStillUnknownAmongUnknown: districtStillUnknown,
        typeChanges,
        priceChanges,
        districtInferenceAccuracy: {
          evaluated: accuracy.evaluated,
          correct: accuracy.correct,
          accuracy: Number(accuracy.accuracy.toFixed(4)),
          mismatchSamples: accuracy.samples,
        },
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