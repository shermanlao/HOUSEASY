/**
 * Re-fetch 28Hse detail pages and enrich agentContact.whatsappPhone for listings
 * that still lack it. Incremental list sync alone may skip old rows when a page
 * has no new external IDs.
 *
 * Usage:
 *   npx tsx scripts/backfill-h28-agent-whatsapp.ts
 *   npx tsx scripts/backfill-h28-agent-whatsapp.ts 4144305 4144242
 *   npx tsx scripts/backfill-h28-agent-whatsapp.ts --all
 *
 * Respects sync delay between HTTP requests (≥1s).
 */
import { parseListingMetadata } from "../src/lib/listing-metadata";
import { enrichAgentWhatsAppForStoredListing } from "../src/lib/h28-agent-sibling-whatsapp";
import { listingDetailHtmlLooksLikeProperty } from "../src/lib/h28-listing-detail-validity";
import { pickAgentWhatsAppPhone } from "../src/lib/whatsapp-contact";
import { prisma } from "../src/lib/db";
import { fetchWithCompliance } from "../src/sync/base";
import { parseH28DetailHtml } from "../src/sync/h28";

const SOURCE_ID = "28hse";

async function enrichListing(
  externalId: string,
  listingId: string,
  detailUrl: string,
  type: "sale" | "rent"
): Promise<boolean> {
  const response = await fetchWithCompliance(detailUrl);
  const html = await response.text();
  const detail = parseH28DetailHtml(html, type);
  const parsedContact = detail.metadata?.agentContact;
  if (!parsedContact) return false;

  const storedMeta = parseListingMetadata(
    (
      await prisma.propertyListing.findUnique({
        where: { id: listingId },
        select: { metadata: true },
      })
    )?.metadata
  );
  const storedContact = storedMeta.agentContact;
  const enrichedContact = await enrichAgentWhatsAppForStoredListing({
    html,
    externalId,
    type,
    storedContact,
    parsedContact,
    listingId,
  });
  if (!pickAgentWhatsAppPhone(enrichedContact)) return false;

  const metadata = {
    ...storedMeta,
    ...(listingDetailHtmlLooksLikeProperty(html, externalId)
      ? detail.metadata
      : {}),
    agentContact: enrichedContact,
  };

  await prisma.propertyListing.update({
    where: { id: listingId },
    data: {
      metadata: JSON.stringify(metadata),
      updatedAt: new Date(),
    },
  });
  return true;
}

async function main() {
  const args = process.argv.slice(2);
  const all = args.includes("--all");
  const externalIds = args.filter((a) => a !== "--all");

  const rows = await prisma.propertyListing.findMany({
    where: {
      sourceId: SOURCE_ID,
      ...(externalIds.length
        ? { externalId: { in: externalIds } }
        : all
          ? {}
          : {
              OR: [
                { metadata: { not: { contains: '"whatsappPhone"' } } },
                { metadata: { contains: '"whatsappPhone":null' } },
              ],
            }),
    },
    select: {
      id: true,
      externalId: true,
      detailUrl: true,
      type: true,
      metadata: true,
    },
    orderBy: { updatedAt: "desc" },
    ...(all || externalIds.length ? {} : { take: 500 }),
  });

  console.log(`Backfill agent WhatsApp — ${rows.length} listing(s)`);
  let updated = 0;
  for (const row of rows) {
    const meta = parseListingMetadata(row.metadata);
    if (
      !externalIds.length &&
      !all &&
      pickAgentWhatsAppPhone(meta.agentContact ?? {})
    ) {
      continue;
    }
    try {
      const ok = await enrichListing(
        row.externalId,
        row.id,
        row.detailUrl,
        row.type as "sale" | "rent"
      );
      console.log(
        `${row.externalId}: ${ok ? "whatsappPhone set" : "no reliable number"}`
      );
      if (ok) updated++;
    } catch (error) {
      console.error(`${row.externalId}: failed`, error);
    }
  }
  console.log(`Done — ${updated} updated`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});