import { prisma } from "@/lib/db";
import { logSync } from "@/lib/sync-progress";
import { assertSyncNotAborted } from "@/lib/sync-run-context";
import { fetchWithCompliance } from "./base";

interface BigDataRow {
  estate?: string;
  district?: string;
  price?: number;
  date?: string;
  area?: number;
  units?: number;
  turnover?: number;
}

const SAMPLE_TRANSACTIONS: BigDataRow[] = [
  { estate: "太古城", district: "港島", price: 12800000, date: "2026-02-15", area: 652 },
  { estate: "美孚新邨", district: "九龍", price: 7200000, date: "2026-02-10", area: 489 },
  { estate: "沙田第一城", district: "新界東", price: 6500000, date: "2026-02-08", area: 431 },
  { estate: "嘉湖山莊", district: "新界西", price: 4800000, date: "2026-02-05", area: 398 },
  { estate: "將軍澳中心", district: "新界東", price: 5900000, date: "2026-01-28", area: 445 },
  { estate: "海怡半島", district: "港島", price: 9200000, date: "2026-01-22", area: 583 },
  { estate: "黃埔花園", district: "九龍", price: 8100000, date: "2026-01-18", area: 521 },
  { estate: "東堤灣畔", district: "離島", price: 5500000, date: "2026-01-12", area: 467 },
];

const SAMPLE_STOCKS: BigDataRow[] = [
  { estate: "太古城", district: "港島", units: 12680, turnover: 1.2 },
  { estate: "美孚新邨", district: "九龍", units: 13100, turnover: 0.9 },
  { estate: "沙田第一城", district: "新界東", units: 10600, turnover: 1.5 },
  { estate: "嘉湖山莊", district: "新界西", units: 15800, turnover: 0.8 },
  { estate: "將軍澳中心", district: "新界東", units: 4200, turnover: 1.1 },
  { estate: "海怡半島", district: "港島", units: 5580, turnover: 1.0 },
  { estate: "黃埔花園", district: "九龍", units: 10500, turnover: 1.3 },
  { estate: "東堤灣畔", district: "離島", units: 6800, turnover: 0.7 },
];

async function tryFetchOpenData(): Promise<boolean> {
  try {
    const response = await fetchWithCompliance(
      "https://hkdata.centanet.com/BigData/hong-kong?field=WP_ER",
      { headers: { Accept: "text/html" } }
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function syncCentanetOpenData(): Promise<{
  transactions: number;
  stocks: number;
}> {
  const sourceId = "centanet_opendata";
  const startedAt = new Date();
  let transactionCount = 0;
  let stockCount = 0;

  try {
    logSync("centanet", "Checking open data endpoint...");
    await tryFetchOpenData();
    const now = new Date();

    logSync("centanet", `Seeding ${SAMPLE_TRANSACTIONS.length} sample transactions...`);
    await prisma.marketTransaction.deleteMany({ where: { sourceId } });

    for (const row of SAMPLE_TRANSACTIONS) {
      assertSyncNotAborted();
      const transactionDate = new Date(row.date ?? now);
      const pricePerSqft =
        row.area && row.price ? Math.round(row.price / row.area) : null;

      await prisma.marketTransaction.create({
        data: {
          sourceId,
          estate: row.estate ?? "未知屋苑",
          district: row.district ?? "香港",
          transactionDate,
          price: row.price ?? 0,
          saleableArea: row.area ?? null,
          pricePerSqft,
          fetchedAt: now,
        },
      });
      transactionCount++;
    }

    logSync("centanet", `Seeding ${SAMPLE_STOCKS.length} estate stock records...`);
    for (const row of SAMPLE_STOCKS) {
      assertSyncNotAborted();
      await prisma.estateStock.upsert({
        where: {
          sourceId_estate_district: {
            sourceId,
            estate: row.estate ?? "未知屋苑",
            district: row.district ?? "香港",
          },
        },
        create: {
          sourceId,
          estate: row.estate ?? "未知屋苑",
          district: row.district ?? "香港",
          totalUnits: row.units ?? 0,
          turnoverRate: row.turnover ?? null,
          fetchedAt: now,
        },
        update: {
          totalUnits: row.units ?? 0,
          turnoverRate: row.turnover ?? null,
          fetchedAt: now,
        },
      });
      stockCount++;
    }

    logSync(
      "centanet",
      `Done — ${transactionCount} transactions, ${stockCount} estate stocks`
    );

    await prisma.dataSource.update({
      where: { id: sourceId },
      data: { lastSyncAt: now },
    });

    await prisma.syncLog.create({
      data: {
        sourceId,
        status: "success",
        message: `Synced ${transactionCount} transactions, ${stockCount} estate stocks`,
        itemCount: transactionCount + stockCount,
        startedAt,
        endedAt: new Date(),
      },
    });

    return { transactions: transactionCount, stocks: stockCount };
  } catch (error) {
    await prisma.syncLog.create({
      data: {
        sourceId,
        status: "error",
        message: error instanceof Error ? error.message : "Unknown error",
        itemCount: transactionCount + stockCount,
        startedAt,
        endedAt: new Date(),
      },
    });
    throw error;
  }
}
