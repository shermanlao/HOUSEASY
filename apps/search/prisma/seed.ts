import { PrismaClient } from "@prisma/client";
import { DATA_SOURCES } from "../src/lib/constants";

const prisma = new PrismaClient();

async function main() {
  for (const source of Object.values(DATA_SOURCES)) {
    await prisma.dataSource.upsert({
      where: { id: source.id },
      create: {
        id: source.id,
        nameZh: source.nameZh,
        nameEn: source.nameEn,
        url: source.url,
        attributionText: source.attributionText,
      },
      update: {
        nameZh: source.nameZh,
        nameEn: source.nameEn,
        url: source.url,
        attributionText: source.attributionText,
      },
    });
  }

  const now = new Date();
  const listings = [
    {
      externalId: "seed-1001",
      sourceId: "28hse",
      type: "sale",
      title: "長安邨 罕有海景巨廳",
      price: 3300000,
      priceDisplay: "售 $330 萬元",
      district: "新界西",
      estate: "長安邨",
      saleableArea: 449,
      detailUrl: "https://www.28hse.com/buy/apartment/property-1001",
    },
    {
      externalId: "seed-1002",
      sourceId: "28hse",
      type: "rent",
      title: "柏傲莊 超筍3房",
      price: 38000,
      priceDisplay: "租 $38,000 元",
      district: "新界東",
      estate: "柏傲莊",
      saleableArea: 701,
      detailUrl: "https://www.28hse.com/rent/apartment/property-1002",
    },
    {
      externalId: "seed-2001",
      sourceId: "squarefoot",
      type: "sale",
      title: "半山豪宅 全海景",
      price: 25000000,
      priceDisplay: "售 $2,500 萬元",
      district: "港島",
      estate: "蔚峰",
      saleableArea: 1200,
      detailUrl: "https://www.squarefoot.com.hk/buy/property-2001",
    },
  ];

  for (const listing of listings) {
    await prisma.propertyListing.upsert({
      where: {
        sourceId_externalId: {
          sourceId: listing.sourceId,
          externalId: listing.externalId,
        },
      },
      create: {
        ...listing,
        grossArea: null,
        rooms: 2,
        imageUrls: "[]",
        description: listing.title,
        updatedAt: now,
        fetchedAt: now,
      },
      update: {
        title: listing.title,
        price: listing.price,
        priceDisplay: listing.priceDisplay,
        district: listing.district,
        estate: listing.estate,
        saleableArea: listing.saleableArea,
        detailUrl: listing.detailUrl,
        updatedAt: now,
        fetchedAt: now,
      },
    });
  }

  const transactions = [
    { estate: "太古城", district: "港島", price: 12800000, area: 652, date: "2026-03-01" },
    { estate: "美孚新邨", district: "九龍", price: 7200000, area: 489, date: "2026-02-20" },
    { estate: "沙田第一城", district: "新界東", price: 6500000, area: 431, date: "2026-02-15" },
    { estate: "嘉湖山莊", district: "新界西", price: 4800000, area: 398, date: "2026-02-10" },
  ];

  await prisma.marketTransaction.deleteMany({ where: { sourceId: "centanet_opendata" } });

  for (const tx of transactions) {
    await prisma.marketTransaction.create({
      data: {
        sourceId: "centanet_opendata",
        estate: tx.estate,
        district: tx.district,
        transactionDate: new Date(tx.date),
        price: tx.price,
        saleableArea: tx.area,
        pricePerSqft: Math.round(tx.price / tx.area),
        fetchedAt: now,
      },
    });
  }

  const stocks = [
    { estate: "太古城", district: "港島", units: 12680, turnover: 1.2 },
    { estate: "美孚新邨", district: "九龍", units: 13100, turnover: 0.9 },
    { estate: "沙田第一城", district: "新界東", units: 10600, turnover: 1.5 },
    { estate: "嘉湖山莊", district: "新界西", units: 15800, turnover: 0.8 },
  ];

  for (const stock of stocks) {
    await prisma.estateStock.upsert({
      where: {
        sourceId_estate_district: {
          sourceId: "centanet_opendata",
          estate: stock.estate,
          district: stock.district,
        },
      },
      create: {
        sourceId: "centanet_opendata",
        estate: stock.estate,
        district: stock.district,
        totalUnits: stock.units,
        turnoverRate: stock.turnover,
        fetchedAt: now,
      },
      update: {
        totalUnits: stock.units,
        turnoverRate: stock.turnover,
        fetchedAt: now,
      },
    });
  }

  await prisma.dataSource.update({
    where: { id: "centanet_opendata" },
    data: { lastSyncAt: now },
  });

  console.log("Seed completed.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
