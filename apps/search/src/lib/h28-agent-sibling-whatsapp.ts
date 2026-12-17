import type { AgentContact } from "@/lib/listing-metadata";
import { parseListingMetadata } from "@/lib/listing-metadata";
import { normalizeAgentLicense } from "@/lib/ricacorp-agent";
import { prisma } from "@/lib/db";
import {
  agentContactsReferToSameAgent,
  listingDetailHtmlLooksLikeProperty,
  parsedAgentContactSupersedesStored,
} from "@/lib/h28-listing-detail-validity";
import { enrichH28AgentWhatsApp } from "@/lib/h28-agent-whatsapp";
import {
  agentContactForEnrich,
  pickAgentWhatsAppPhone,
  preferStoredWhatsAppPhone,
} from "@/lib/whatsapp-contact";
import { fetchWithCompliance } from "@/sync/base";
import { parseH28DetailHtml } from "@/sync/h28";

const SOURCE_ID = "28hse";

export interface SiblingListingRow {
  id: string;
  externalId: string;
  detailUrl: string;
  type: "sale" | "rent";
  metadata: string | null;
}

/** Another 28Hse row with the same stored agent identity (licence + name). */
export async function findSiblingH28ListingsForContact(
  contact: AgentContact,
  excludeListingId: string
): Promise<SiblingListingRow[]> {
  const license = normalizeAgentLicense(contact.license);
  if (!license) return [];

  const rows = await prisma.propertyListing.findMany({
    where: {
      sourceId: SOURCE_ID,
      id: { not: excludeListingId },
      metadata: { contains: license },
    },
    select: {
      id: true,
      externalId: true,
      detailUrl: true,
      type: true,
      metadata: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 30,
  });

  return rows.filter((row) => {
    const meta = parseListingMetadata(row.metadata);
    const rowContact = meta.agentContact;
    if (!rowContact) return false;
    return agentContactsReferToSameAgent(contact, rowContact);
  }) as SiblingListingRow[];
}

export interface EnrichAgentWhatsAppOptions {
  html: string;
  externalId: string;
  type: "sale" | "rent";
  storedContact: AgentContact | undefined;
  parsedContact: AgentContact | undefined;
  listingId: string;
  /** Test hook: skip prisma and use these sibling rows. */
  siblingsOverride?: SiblingListingRow[];
  /** Test hook: replace HTTP fetch for sibling detail HTML. */
  fetchSiblingHtml?: (detailUrl: string) => Promise<string>;
}

/**
 * Backfill/sync path: enrich contact; if detail is a redirect, keep stored identity
 * and borrow name-card resolution from a live sibling listing for the same agent.
 */
export async function enrichAgentWhatsAppForStoredListing(
  options: EnrichAgentWhatsAppOptions
): Promise<AgentContact> {
  const {
    html,
    externalId,
    type,
    storedContact,
    parsedContact,
    listingId,
    siblingsOverride,
    fetchSiblingHtml,
  } = options;

  const fetchHtml = fetchSiblingHtml ?? (async (url: string) => (await fetchWithCompliance(url)).text());

  const detailIsLive = listingDetailHtmlLooksLikeProperty(html, externalId);
  const contactForEnrich = agentContactForEnrich(
    parsedContact,
    storedContact,
    { html, externalId }
  );

  const siblings =
    siblingsOverride ??
    (await findSiblingH28ListingsForContact(contactForEnrich, listingId));

  const siblingStoredPhone = pickTrustedSiblingStoredPhone(siblings);

  let enriched = await enrichH28AgentWhatsApp(html, contactForEnrich, {
    allowRemoteLicenceSources: detailIsLive,
  });
  enriched = preferStoredWhatsAppPhone(storedContact, enriched);
  enriched = stripUntrustedLicencePhoneOnRedirect(
    enriched,
    detailIsLive,
    siblingStoredPhone
  );

  if (pickAgentWhatsAppPhone(enriched)) {
    return preserveStoredIdentity(storedContact, enriched, detailIsLive);
  }

  if (siblingStoredPhone) {
    return preserveStoredIdentity(storedContact, {
      ...enriched,
      whatsappPhone: siblingStoredPhone,
      agentProfileUrl: undefined,
    }, detailIsLive);
  }

  for (const sibling of siblings) {
    const siblingMeta = parseListingMetadata(sibling.metadata);
    const rowStoredPhone = pickAgentWhatsAppPhone(
      siblingMeta.agentContact ?? {}
    );
    if (rowStoredPhone) {
      return preserveStoredIdentity(storedContact, {
        ...enriched,
        whatsappPhone: rowStoredPhone,
        agentProfileUrl: undefined,
      }, detailIsLive);
    }

    try {
      const siblingHtml = await fetchHtml(sibling.detailUrl);
      if (!listingDetailHtmlLooksLikeProperty(siblingHtml, sibling.externalId)) {
        continue;
      }
      const siblingDetail = parseH28DetailHtml(siblingHtml, type);
      const siblingParsed = siblingDetail.metadata?.agentContact;
      if (
        !siblingParsed ||
        !agentContactsReferToSameAgent(contactForEnrich, siblingParsed)
      ) {
        continue;
      }
      const siblingContact = agentContactForEnrich(
        siblingParsed,
        contactForEnrich,
        { html: siblingHtml, externalId: sibling.externalId }
      );
      let fromSibling = await enrichH28AgentWhatsApp(
        siblingHtml,
        siblingContact
      );
      fromSibling = preferStoredWhatsAppPhone(storedContact, fromSibling);
      const phone = pickAgentWhatsAppPhone(fromSibling);
      if (phone) {
        return preserveStoredIdentity(storedContact, {
          ...enriched,
          whatsappPhone: phone,
          ...(fromSibling.nameCardImageUrl
            ? { nameCardImageUrl: fromSibling.nameCardImageUrl }
            : {}),
        }, detailIsLive);
      }
    } catch {
      // try next sibling
    }
  }

  if (!detailIsLive) {
    const { whatsappPhone: _drop, agentProfileUrl: _dropUrl, ...rest } = enriched;
    return preserveStoredIdentity(storedContact, rest, detailIsLive);
  }

  return preserveStoredIdentity(storedContact, enriched, detailIsLive);
}

function pickTrustedSiblingStoredPhone(
  siblings: SiblingListingRow[]
): string | null {
  for (const sibling of siblings) {
    const phone = pickAgentWhatsAppPhone(
      parseListingMetadata(sibling.metadata).agentContact ?? {}
    );
    if (phone) return phone;
  }
  return null;
}

/** On redirects, never keep Ricacorp licence numbers when siblings carry name-card mobiles. */
function stripUntrustedLicencePhoneOnRedirect(
  enriched: AgentContact,
  detailIsLive: boolean,
  siblingStoredPhone: string | null
): AgentContact {
  if (detailIsLive) return enriched;
  const phone = pickAgentWhatsAppPhone(enriched);
  if (!phone) return enriched;
  if (siblingStoredPhone && phone !== siblingStoredPhone) {
    const { whatsappPhone: _w, agentProfileUrl: _p, ...rest } = enriched;
    return rest;
  }
  if (!siblingStoredPhone && enriched.agentProfileUrl?.includes("/agent/s-")) {
    const { whatsappPhone: _w, agentProfileUrl: _p, ...rest } = enriched;
    return rest;
  }
  return enriched;
}

function preserveStoredIdentity(
  stored: AgentContact | undefined,
  enriched: AgentContact,
  detailIsLive = true
): AgentContact {
  let phone: string | undefined;
  if (stored?.phone?.trim()) {
    phone = stored.phone.trim();
  } else if (detailIsLive && enriched.phone?.trim()) {
    phone = enriched.phone.trim();
  }
  const withoutStrayPhone = { ...enriched, phone };
  if (!stored?.name && !stored?.license) {
    return withoutStrayPhone;
  }
  return {
    ...withoutStrayPhone,
    name: stored.name ?? enriched.name,
    license: stored.license ?? enriched.license,
    whatsappText: stored.whatsappText ?? enriched.whatsappText,
  };
}