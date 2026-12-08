import { prisma } from "../src/lib/db";

function formatTime(date: Date | null | undefined): string {
  if (!date) return "never";
  return date.toLocaleString("zh-HK", { hour12: false });
}

async function main() {
  const [
    totalListings,
    h28Listings,
    squarefootListings,
    saleListings,
    rentListings,
    transactions,
    stocks,
    syncLogs,
    sources,
    latestListing,
    latestSyncLog,
  ] = await Promise.all([
    prisma.propertyListing.count(),
    prisma.propertyListing.count({ where: { sourceId: "28hse" } }),
    prisma.propertyListing.count({ where: { sourceId: "squarefoot" } }),
    prisma.propertyListing.count({ where: { type: "sale" } }),
    prisma.propertyListing.count({ where: { type: "rent" } }),
    prisma.marketTransaction.count(),
    prisma.estateStock.count(),
    prisma.syncLog.count(),
    prisma.dataSource.findMany({
      select: { id: true, nameZh: true, lastSyncAt: true },
      orderBy: { id: "asc" },
    }),
    prisma.propertyListing.findFirst({
      orderBy: { fetchedAt: "desc" },
      select: { externalId: true, sourceId: true, fetchedAt: true, title: true },
    }),
    prisma.syncLog.findFirst({
      orderBy: { startedAt: "desc" },
      select: { sourceId: true, status: true, message: true, itemCount: true, startedAt: true },
    }),
  ]);

  console.log("");
  console.log("=== Prisma / SQLite status ===");
  console.log(`Database: prisma/dev.db`);
  console.log("");
  console.log("Tables:");
  console.log(`  property_listings   ${totalListings}`);
  console.log(`    28hse             ${h28Listings}`);
  console.log(`    squarefoot        ${squarefootListings}`);
  console.log(`    sale              ${saleListings}`);
  console.log(`    rent              ${rentListings}`);
  console.log(`  market_transactions ${transactions}`);
  console.log(`  estate_stocks       ${stocks}`);
  console.log(`  sync_logs           ${syncLogs}`);
  console.log("");
  console.log("Data sources:");
  for (const source of sources) {
    console.log(`  ${source.id.padEnd(18)} last sync: ${formatTime(source.lastSyncAt)}`);
  }
  console.log("");
  if (latestListing) {
    console.log("Latest listing upsert:");
    console.log(
      `  ${latestListing.sourceId}/${latestListing.externalId} @ ${formatTime(latestListing.fetchedAt)}`
    );
    console.log(`  ${latestListing.title.slice(0, 60)}`);
  }
  if (latestSyncLog) {
    console.log("");
    console.log("Latest sync log:");
    console.log(
      `  ${latestSyncLog.sourceId} [${latestSyncLog.status}] ${latestSyncLog.itemCount} items @ ${formatTime(latestSyncLog.startedAt)}`
    );
    if (latestSyncLog.message) console.log(`  ${latestSyncLog.message}`);
  }
  console.log("");
  console.log("Browse in browser: npm run db:studio  →  http://localhost:5555");
  console.log("");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
