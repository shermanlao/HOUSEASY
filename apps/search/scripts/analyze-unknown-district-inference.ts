/**
 * Dry-run: how many stored 未知地區 rows get a read-time district via resolveEffectiveLocation.
 *
 *   DATABASE_URL="file:./preview.db" npx tsx scripts/analyze-unknown-district-inference.ts
 */
import { isUnknownDistrict, UNKNOWN_DISTRICT } from "../src/lib/district-inference";
import { buildEstateDistrictIndex } from "../src/lib/estate-district-index";
import { prisma } from "../src/lib/db";
import { resolveEffectiveLocation } from "../src/lib/listing-effective-location";
import { publicListingScopeWhere } from "../src/lib/listing-public-scope";
import { parseListingTags } from "../src/lib/listing-metadata";

async function main() {
  const rows = await prisma.propertyListing.findMany({
    where: {
      AND: [publicListingScopeWhere(), { district: UNKNOWN_DISTRICT }],
    },
    select: {
      id: true,
      externalId: true,
      district: true,
      estate: true,
      title: true,
      description: true,
      address: true,
      metadata: true,
      tags: true,
    },
  });

  const index = buildEstateDistrictIndex(
    await prisma.propertyListing.findMany({
      where: publicListingScopeWhere(),
      select: { estate: true, district: true, metadata: true },
    })
  );

  let filled = 0;
  const examples: {
    id: string;
    externalId: string;
    title: string;
    district: string;
    source?: string;
  }[] = [];

  for (const row of rows) {
    const effective = resolveEffectiveLocation({
      district: row.district,
      estate: row.estate,
      title: row.title,
      description: row.description,
      address: row.address,
      metadata: JSON.parse(row.metadata || "{}"),
      tags: parseListingTags(row.tags),
      estateDistrictIndex: index,
    });
    if (!isUnknownDistrict(effective.district)) {
      filled += 1;
      if (examples.length < 20) {
        examples.push({
          id: row.id,
          externalId: row.externalId,
          title: row.title.slice(0, 100),
          district: effective.district,
          source: effective.inferenceSource,
        });
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        unknownRows: rows.length,
        wouldGainDistrict: filled,
        stillUnknown: rows.length - filled,
        sampleExamples: examples,
      },
      null,
      2
    )
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());