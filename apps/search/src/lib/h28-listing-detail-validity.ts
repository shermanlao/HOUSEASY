import type { AgentContact } from "@/lib/listing-metadata";
import {
  normalizeAgentLicense,
  ricacorpProfileMatchesListingContact,
} from "@/lib/ricacorp-agent";

/** True when HTML still looks like the given 28Hse property detail (not an estate redirect). */
export function listingDetailHtmlLooksLikeProperty(
  html: string,
  externalId: string
): boolean {
  if (!externalId.trim()) return false;
  const id = externalId.trim();
  if (html.includes(`property-${id}`)) return true;
  return new RegExp(`/property-${id}(?:[^0-9]|$)`).test(html);
}

const PLACEHOLDER_AGENT_NAMES = /squarefoot\s*樓盤|美聯物業|普遍放盤/i;

/** True when parsed detail contact should update stored agent identity fields. */
export function parsedAgentContactSupersedesStored(
  parsed: AgentContact | undefined,
  stored: AgentContact | undefined,
  html: string,
  externalId: string
): boolean {
  if (!listingDetailHtmlLooksLikeProperty(html, externalId)) return false;
  if (!parsed?.name?.trim()) return false;
  if (PLACEHOLDER_AGENT_NAMES.test(parsed.name)) return false;

  const storedLicense = normalizeAgentLicense(stored?.license);
  const parsedLicense = normalizeAgentLicense(parsed.license);
  if (storedLicense && !parsedLicense) return false;
  if (storedLicense && parsedLicense && storedLicense !== parsedLicense) {
    return false;
  }

  if (stored?.name?.trim() && parsed.name?.trim()) {
    const storedAsProfile = {
      licenseNo: stored.license,
      displayName: stored.name,
      chineseName: stored.name.split(/\s+/)[0],
    };
    if (!ricacorpProfileMatchesListingContact(storedAsProfile, parsed)) {
      return false;
    }
  }

  return true;
}

export function agentContactsReferToSameAgent(
  a: AgentContact,
  b: AgentContact
): boolean {
  const licenseA = normalizeAgentLicense(a.license);
  const licenseB = normalizeAgentLicense(b.license);
  if (licenseA && licenseB && licenseA !== licenseB) return false;
  if (licenseA && !licenseB) {
    return ricacorpProfileMatchesListingContact(
      { licenseNo: licenseA, displayName: a.name, chineseName: a.name?.split(/\s+/)[0] },
      b
    );
  }
  if (!licenseA && licenseB) {
    return ricacorpProfileMatchesListingContact(
      { licenseNo: licenseB, displayName: b.name, chineseName: b.name?.split(/\s+/)[0] },
      a
    );
  }
  if (licenseA && licenseB && licenseA === licenseB) {
    if (!a.name?.trim() || !b.name?.trim()) return true;
    return ricacorpProfileMatchesListingContact(
      { licenseNo: licenseA, displayName: a.name, chineseName: a.name?.split(/\s+/)[0] },
      b
    );
  }
  return false;
}