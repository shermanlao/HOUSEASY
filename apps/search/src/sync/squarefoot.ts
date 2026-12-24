import * as cheerio from "cheerio";
import { prisma } from "@/lib/db";
import { logSync } from "@/lib/sync-progress";
import { assertSyncNotAborted } from "@/lib/sync-run-context";
import {
  normalizeDistrict,
  normalizeEstate,
  parseAreaSqft,
  parsePriceToHkd,
} from "@/lib/normalize";
import type { SyncFetchMode } from "@/lib/sync-mode";
import { isIncrementalSyncMode } from "@/lib/sync-mode";
import { fetchWithCompliance } from "./base";
import { listingToDbData, type ScrapedListing } from "./h28";

const SF_LIST_PAGES = [
  { type: "sale" as const, url: "https://www.squarefoot.com.hk/buy/apartment/housetype-apartment" },
  { type: "rent" as const, url: "https://www.squarefoot.com.hk/rent/apartment" },
];

function extractSquarefootListings(
  html: string,
  type: "sale" | "rent",
  baseUrl: string
): ScrapedListing[] {
  const $ = cheerio.load(html);
  const listings: ScrapedListing[] = [];
  const seen = new Set<string>();

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    const match =
      href.match(/property-(\d+)/) ||
      href.match(/\/(\d{5,})(?:\/|$)/);
    if (!match) return;

    const externalId = `sf-${match[1]}`;
    if (seen.has(externalId)) return;
    seen.add(externalId);

    const detailUrl = href.startsWith("http")
      ? href
      : new URL(href, baseUrl).toString();

    const container = $(el).closest("article, .property-card, .listing, div");
    const text = container.text().replace(/\s+/g, " ").trim();

    const priceDisplay =
      text.match(/(售|租)\s*\$[\d,]+(?:\s*萬)?/)?.[0] ??
      text.match(/\$[\d,]+(?:\s*萬)?/)?.[0] ??
      "價格面議";

    const estate =
      $(el).find("h2, h3, .title").first().text().trim() ||
      $(el).text().trim().split("\n")[0]?.trim() ||
      "未知屋苑";

    const areaMatch = text.match(/([\d,]+)\s*(?:sq\.?\s*ft|呎)/i);

    listings.push({
      externalId,
      type,
      title: text.slice(0, 120) || estate,
      price: parsePriceToHkd(priceDisplay),
      priceDisplay,
      district: normalizeDistrict("港島"),
      estate: normalizeEstate(estate),
      grossArea: null,
      saleableArea: areaMatch ? parseAreaSqft(areaMatch[0]) : null,
      rooms: null,
      bathrooms: null,
      orientation: null,
      floorLevel: null,
      estateAge: null,
      address: null,
      latitude: null,
      longitude: null,
      pricePerSaleableSqft: null,
      pricePerGrossSqft: null,
      postedAt: null,
      sourceUpdatedAt: null,
      viewCount: null,
      tags: [],
      metadata: {},
      imageUrls: [],
      detailUrl,
      description: text.slice(0, 300),
    });
  });

  return listings.slice(0, 100);
}

async function loadSquarefootExternalIds(): Promise<Set<string>> {
  const rows = await prisma.propertyListing.findMany({
    where: { sourceId: "squarefoot" },
    select: { externalId: true },
  });
  return new Set(rows.map((row) => row.externalId));
}

export async function syncSquarefootListings(
  mode: SyncFetchMode = "full"
): Promise<number> {
  const sourceId = "squarefoot";
  const startedAt = new Date();
  let total = 0;

  try {
    const incremental = isIncrementalSyncMode(mode);
    const knownExternalIds = incremental
      ? await loadSquarefootExternalIds()
      : undefined;

    logSync("squarefoot", `Fetching list pages (${mode})...`);
    const allListings: ScrapedListing[] = [];

    for (const page of SF_LIST_PAGES) {
      assertSyncNotAborted();
      const label = page.type === "sale" ? "售" : "租";
      logSync("squarefoot", `${label} — ${page.url}`);
      const response = await fetchWithCompliance(page.url);
      const html = await response.text();
      const found = extractSquarefootListings(html, page.type, page.url);
      allListings.push(...found);
      logSync("squarefoot", `${label} — ${found.length} listings found`);
    }

    const toProcess = incremental
      ? allListings.filter((l) => !knownExternalIds!.has(l.externalId))
      : allListings;

    logSync(
      "squarefoot",
      incremental
        ? `Incremental — ${toProcess.length}/${allListings.length} new IDs to upsert (deduped against 28Hse)...`
        : `Upserting ${allListings.length} listings (deduped against 28Hse)...`
    );
    const now = new Date();
    let skipped = 0;
    let skippedKnown = incremental ? allListings.length - toProcess.length : 0;

    for (const listing of toProcess) {
      assertSyncNotAborted();
      const duplicate = await prisma.propertyListing.findFirst({
        where: {
          sourceId: "28hse",
          estate: listing.estate,
          type: listing.type,
          OR: [
            { price: listing.price ?? undefined },
            { detailUrl: { contains: listing.externalId.replace("sf-", "") } },
          ],
        },
      });

      if (duplicate) {
        skipped++;
        continue;
      }

      const data = listingToDbData(listing, now);

      await prisma.propertyListing.upsert({
        where: {
          sourceId_externalId: {
            sourceId,
            externalId: listing.externalId,
          },
        },
        create: { ...data, sourceId },
        update: data,
      });
      total++;
    }

    logSync(
      "squarefoot",
      `Done — ${total} upserted, ${skipped} skipped as 28Hse duplicates` +
        (skippedKnown ? `, ${skippedKnown} already in squarefoot DB` : "")
    );

    await prisma.dataSource.update({
      where: { id: sourceId },
      data: { lastSyncAt: now },
    });

    await prisma.syncLog.create({
      data: {
        sourceId,
        status: "success",
        message: `Synced ${total} listings (${mode}, deduped against 28Hse)`,
        itemCount: total,
        startedAt,
        endedAt: new Date(),
      },
    });

    return total;
  } catch (error) {
    const raw = error instanceof Error ? error.message : "Unknown error";
    const message = raw.includes("403")
      ? `Cloudflare 拒絕此伺服器存取 Squarefoot（403）。Hostinger VPS IP 被擋，28Hse 仍可同步。${raw}`
      : raw;
    await prisma.syncLog.create({
      data: {
        sourceId,
        status: "error",
        message,
        itemCount: total,
        startedAt,
        endedAt: new Date(),
      },
    });
    throw new Error(message);
  }
}
