import { prisma } from "../src/lib/db";
import { fetchWithCompliance } from "../src/sync/base";
import {
  listingToDbData,
  mergeListing,
  parseEstateTransactionsFromDetailHtml,
  parseH28DetailHtml,
} from "../src/sync/h28";

async function main() {
  const listings = await prisma.propertyListing.findMany({
    where: { sourceId: "28hse" },
    orderBy: { fetchedAt: "asc" },
  });

  console.log(`Backfilling ${listings.length} 28Hse listings...`);
  let updated = 0;
  let failed = 0;

  for (const listing of listings) {
    try {
      const response = await fetchWithCompliance(listing.detailUrl);
      const html = await response.text();
      const detail = parseH28DetailHtml(html, listing.type as "sale" | "rent");

      const baseListing = {
        externalId: listing.externalId,
        type: listing.type as "sale" | "rent",
        title: listing.title,
        price: listing.price,
        priceDisplay: listing.priceDisplay,
        district: listing.district,
        estate: listing.estate,
        grossArea: listing.grossArea,
        saleableArea: listing.saleableArea,
        rooms: listing.rooms,
        bathrooms: listing.bathrooms,
        orientation: listing.orientation,
        floorLevel: listing.floorLevel,
        estateAge: listing.estateAge,
        address: listing.address,
        latitude: listing.latitude,
        longitude: listing.longitude,
        pricePerSaleableSqft: listing.pricePerSaleableSqft,
        pricePerGrossSqft: listing.pricePerGrossSqft,
        postedAt: listing.postedAt,
        sourceUpdatedAt: listing.sourceUpdatedAt,
        viewCount: listing.viewCount,
        tags: JSON.parse(listing.tags || "[]") as string[],
        metadata: JSON.parse(listing.metadata || "{}"),
        imageUrls: JSON.parse(listing.imageUrls || "[]") as string[],
        detailUrl: listing.detailUrl,
        description: listing.description ?? undefined,
      };

      const enriched = mergeListing(baseListing, detail);
      const now = new Date();
      const data = listingToDbData(enriched, now);

      await prisma.propertyListing.update({
        where: { id: listing.id },
        data,
      });

      const transactions = parseEstateTransactionsFromDetailHtml(
        html,
        enriched.estate,
        enriched.district
      );
      if (transactions.length) {
        await prisma.marketTransaction.deleteMany({
          where: { sourceId: "28hse", estate: enriched.estate },
        });
        for (const tx of transactions) {
          await prisma.marketTransaction.create({
            data: {
              sourceId: "28hse",
              estate: tx.estate,
              district: tx.district,
              transactionDate: tx.transactionDate,
              price: tx.price,
              saleableArea: tx.saleableArea,
              pricePerSqft: tx.pricePerSqft,
              fetchedAt: now,
            },
          });
        }
      }

      updated++;
      console.log(
        `OK ${listing.externalId}: ${enriched.estate} | ` +
          `實用 ${enriched.saleableArea ?? "—"} 呎 | ` +
          `${enriched.rooms ?? "—"} 房`
      );
    } catch (error) {
      failed++;
      console.error(
        `FAIL ${listing.externalId}:`,
        error instanceof Error ? error.message : error
      );
    }
  }

  console.log(`\nDone: ${updated} updated, ${failed} failed`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
