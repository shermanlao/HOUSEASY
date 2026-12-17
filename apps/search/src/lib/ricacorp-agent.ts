import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";
import type { AgentContact } from "@/lib/listing-metadata";

export interface RicacorpAgentProfile {
  licenseNo?: string;
  chineseName?: string;
  displayName?: string;
  whatsappDigits?: string;
  profileUrl?: string;
}

function decodeRicacorpServerAppState(raw: string): unknown {
  const unescaped = raw.replace(/&q;/g, '"').replace(/&amp;/g, "&");
  return JSON.parse(unescaped) as unknown;
}

export function normalizeAgentLicense(
  value: string | null | undefined
): string | null {
  if (!value?.trim()) return null;
  const compact = value.replace(/\s+/g, "");
  const m = compact.match(/([SE]-\d+)/i);
  return m ? m[1].toUpperCase() : null;
}

/** Public SEO URL: `/hk/agent/s-535375` redirects to the agent profile JSON state. */
export function ricacorpAgentUrlForLicense(license: string): string {
  return `https://property.ricacorp.com/hk/agent/${normalizeAgentLicense(license)?.toLowerCase() ?? license.toLowerCase()}`;
}

export function parseRicacorpAgentProfileFromHtml(
  html: string,
  profileUrl?: string
): RicacorpAgentProfile | null {
  const stateMatch = html.match(
    /<script id="serverApp-state" type="application\/json">([\s\S]*?)<\/script>/
  );
  if (!stateMatch?.[1]) return null;

  try {
    const state = decodeRicacorpServerAppState(stateMatch[1]) as {
      AGENT?: {
        licenseNo?: string;
        chineseName?: string;
        displayName?: string;
        whatsapp?: string;
        mobile?: string;
        eaaLicence?: { licenceNo?: string };
      };
    };
    const agent = state.AGENT;
    if (!agent) return null;

    const licenseNo =
      normalizeAgentLicense(agent.licenseNo) ??
      normalizeAgentLicense(agent.eaaLicence?.licenceNo) ??
      undefined;
    const rawPhone = agent.whatsapp?.trim() || agent.mobile?.trim();
    return {
      licenseNo,
      chineseName: agent.chineseName?.trim(),
      displayName: agent.displayName?.trim(),
      whatsappDigits: rawPhone
        ? normalizeHongKongWhatsAppDigits(rawPhone) ?? undefined
        : undefined,
      profileUrl,
    };
  } catch {
    return null;
  }
}

function nameTokens(value: string): string[] {
  return value
    .replace(/[^\p{L}\d\s]/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/** True when Ricacorp profile clearly belongs to the listing contact. */
export function ricacorpProfileMatchesListingContact(
  profile: RicacorpAgentProfile,
  contact: AgentContact
): boolean {
  const listingLicense = normalizeAgentLicense(contact.license);
  const profileLicense = normalizeAgentLicense(profile.licenseNo);

  if (listingLicense && profileLicense) {
    return listingLicense === profileLicense;
  }

  const contactName = (contact.name ?? "").trim();
  if (!contactName) return false;

  if (profile.chineseName && contactName.includes(profile.chineseName)) {
    return true;
  }

  const contactLower = contactName.toLowerCase();
  for (const token of nameTokens(profile.displayName ?? "")) {
    if (token.length >= 3 && contactLower.includes(token.toLowerCase())) {
      return true;
    }
  }

  for (const token of nameTokens(contactName)) {
    if (/^[a-z]{3,}$/i.test(token) && profile.displayName?.toLowerCase().includes(token.toLowerCase())) {
      return true;
    }
  }

  return false;
}

/** When licences are both present and differ, the profile is another person. */
export function ricacorpProfileConflictsWithContact(
  profile: RicacorpAgentProfile,
  contact: AgentContact
): boolean {
  const listingLicense = normalizeAgentLicense(contact.license);
  const profileLicense = normalizeAgentLicense(profile.licenseNo);
  return Boolean(
    listingLicense && profileLicense && listingLicense !== profileLicense
  );
}