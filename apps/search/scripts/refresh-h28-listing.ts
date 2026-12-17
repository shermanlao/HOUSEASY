import { enrichH28AgentWhatsApp } from "../src/lib/h28-agent-whatsapp";
import { parseListingMetadata } from "../src/lib/listing-metadata";
import {
  agentContactForEnrich,
  preferStoredWhatsAppPhone,
} from "../src/lib/whatsapp-contact";
import { prisma } from "../src/lib/db";
import { fetchWithCompliance } from "../src/sync/base";
import {
  listingToDbData,
  mergeListing,
  parseH28DetailHtml,
} from "../src/sync/h28";

async function main() {
  const externalId = process.argv[2] || "3923986";
  const listing = await prisma.propertyListing.findFirst({
    where: { externalId, sourceId: "28hse" },
  });

  if (!listing) {
    console.error("Listing not found:", externalId);
    process.exit(1);
  }

  const response = await fetchWithCompliance(listing.detailUrl);
  const html = await response.text();
  const detail = parseH28DetailHtml(html, listing.type as "sale" | "rent");
  if (detail.metadata?.agentContact) {
    const storedContact = parseListingMetadata(listing.metadata).agentContact;
    const contactForEnrich = agentContactForEnrich(
      detail.metadata.agentContact,
      storedContact
    );
    let agentContact = await enrichH28AgentWhatsApp(html, contactForEnrich);
    agentContact = preferStoredWhatsAppPhone(storedContact, agentContact);
    detail.metadata = {
      ...detail.metadata,
      agentContact,
    };
  }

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
  const updated = await prisma.propertyListing.update({
    where: { id: listing.id },
    data: listingToDbData(enriched, now),
  });

  console.log(JSON.stringify(updated, null, 2));
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
