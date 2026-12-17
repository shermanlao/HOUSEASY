import { Jimp } from "jimp";
import jsQR from "jsqr";
import type { AgentContact } from "@/lib/listing-metadata";
import { extractAgentNameCardForContact } from "@/lib/h28-agent-blocks";
import { pickWhatsAppFromNameCardImageBuffer } from "@/lib/name-card-ocr";
import {
  extractH28CompanyAgentDirectoryUrl,
  parseH28CompanyAgentDirectoryHtml,
  pickDirectoryAgentForContact,
  resolveWhatsAppFromDirectoryAgent,
} from "@/lib/h28-company-agent-directory";
import {
  parseRicacorpAgentProfileFromHtml,
  ricacorpAgentUrlForLicense,
  ricacorpProfileConflictsWithContact,
  ricacorpProfileMatchesListingContact,
} from "@/lib/ricacorp-agent";
import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";
import { delay, fetchWithCompliance } from "@/sync/base";

const COMPLIANCE_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const RICACORP_AGENT_URL =
  /https?:\/\/property\.ricacorp\.com\/hk\/agent\/(rc\.\d+)/gi;

const NAME_CARD_BTN_ATTR =
  /(?:class="[^"]*nameCardBtn[^"]*"|nameCardBtn)[^>]*\sattr="(https?:\/\/[^"]+)"/i;

const NAME_CARD_BTN_ATTR_ALT =
  /\sattr="(https?:\/\/i\d\.28hse\.com\/[^"]+_large\.jpg)"[^>]*class="[^"]*nameCardBtn/i;

/** Public agent profile URLs embedded in 28Hse detail HTML (no Turnstile). */
export function extractRicacorpAgentProfileUrls(html: string): string[] {
  const urls = new Set<string>();
  for (const match of html.matchAll(RICACORP_AGENT_URL)) {
    const id = match[1];
    urls.add(`https://property.ricacorp.com/hk/agent/${id}`);
  }
  return [...urls];
}

function normalizeRicacorpAgentProfileUrl(raw: string): string | null {
  const match = raw
    .trim()
    .match(/https?:\/\/property\.ricacorp\.com\/hk\/agent\/(rc\.\d+)/i);
  if (!match?.[1]) return null;
  return `https://property.ricacorp.com/hk/agent/${match[1]}`;
}

/**
 * @deprecated Use extractAgentNameCardForContact(html, contact) for listing-safe lookup.
 */
export function extractAgentNameCardImageUrl(
  html: string,
  contact?: AgentContact
): string | undefined {
  if (contact) {
    return extractAgentNameCardForContact(html, contact);
  }
  const btnAttr = html.match(NAME_CARD_BTN_ATTR) ?? html.match(NAME_CARD_BTN_ATTR_ALT);
  return btnAttr?.[1];
}

export async function decodeUrlFromNameCardQrImageBuffer(
  imageBuffer: Buffer
): Promise<string | null> {
  try {
    const image = await Jimp.read(imageBuffer);
    const { data, width, height } = image.bitmap;
    const code = jsQR(new Uint8ClampedArray(data), width, height);
    const payload = code?.data?.trim();
    return payload || null;
  } catch {
    return null;
  }
}

export async function fetchNameCardImageBuffer(
  imageUrl: string
): Promise<Buffer> {
  await delay();
  const response = await fetch(imageUrl, {
    headers: {
      "User-Agent": COMPLIANCE_USER_AGENT,
      // Prefer JPEG: some 28Hse cards negotiate WebP when offered, which breaks tesseract.js OCR.
      Accept: "image/jpeg,image/png,image/*;q=0.8",
      "Accept-Language": "zh-HK,zh;q=0.9,en-US;q=0.8,en;q=0.7",
      Referer: "https://www.28hse.com/",
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    throw new Error(`Name card image fetch failed ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function decodeUrlFromNameCardQrImageUrl(
  imageUrl: string
): Promise<string | null> {
  try {
    const buffer = await fetchNameCardImageBuffer(imageUrl);
    return decodeUrlFromNameCardQrImageBuffer(buffer);
  } catch {
    return null;
  }
}

/** @deprecated Use parseRicacorpAgentProfileFromHtml */
export function parseRicacorpWhatsAppFromAgentPageHtml(
  html: string
): string | null {
  return parseRicacorpAgentProfileFromHtml(html)?.whatsappDigits ?? null;
}

async function tryMatchedRicacorpProfile(
  profileUrl: string,
  contact: AgentContact
): Promise<{ whatsappPhone?: string; agentProfileUrl?: string }> {
  try {
    const response = await fetchWithCompliance(profileUrl);
    const profile = parseRicacorpAgentProfileFromHtml(
      await response.text(),
      profileUrl
    );
    if (!profile) return { agentProfileUrl: profileUrl };

    if (ricacorpProfileConflictsWithContact(profile, contact)) {
      return { agentProfileUrl: profileUrl };
    }

    if (
      profile.whatsappDigits &&
      ricacorpProfileMatchesListingContact(profile, contact)
    ) {
      return {
        whatsappPhone: profile.whatsappDigits,
        agentProfileUrl: profileUrl,
      };
    }

    return { agentProfileUrl: profileUrl };
  } catch {
    return {};
  }
}

export interface NameCardWhatsAppResolution {
  whatsappPhone?: string;
  agentProfileUrl?: string;
}

/**
 * Resolve WhatsApp from public name card: matched Ricacorp QR/profile, else OCR.
 */
export async function resolveWhatsAppFromNameCardImage(
  nameCardImageUrl: string,
  contact: AgentContact
): Promise<NameCardWhatsAppResolution> {
  let imageBuffer: Buffer;
  try {
    imageBuffer = await fetchNameCardImageBuffer(nameCardImageUrl);
  } catch {
    return {};
  }

  const qrPayload = await decodeUrlFromNameCardQrImageBuffer(imageBuffer);
  let agentProfileUrl: string | undefined;
  if (qrPayload) {
    agentProfileUrl =
      normalizeRicacorpAgentProfileUrl(qrPayload) ?? undefined;
    if (agentProfileUrl) {
      const fromProfile = await tryMatchedRicacorpProfile(
        agentProfileUrl,
        contact
      );
      if (fromProfile.whatsappPhone) {
        return {
          whatsappPhone: fromProfile.whatsappPhone,
          agentProfileUrl: fromProfile.agentProfileUrl,
        };
      }
      agentProfileUrl = fromProfile.agentProfileUrl ?? agentProfileUrl;
    }
  }

  const fromOcr = await pickWhatsAppFromNameCardImageBuffer(imageBuffer);
  if (fromOcr) {
    return { whatsappPhone: fromOcr, ...(agentProfileUrl ? { agentProfileUrl } : {}) };
  }

  return agentProfileUrl ? { agentProfileUrl } : {};
}

export interface EnrichH28AgentWhatsAppOptions {
  /**
   * Ricacorp licence slug + 28Hse company directory (no listing name card).
   * Disable on expired detail redirects — use sibling name cards instead.
   */
  allowRemoteLicenceSources?: boolean;
}

/**
 * Resolve agent WhatsApp from public 28Hse markup and linked agency pages.
 * Does not call 28Hse contact/Turnstile endpoints.
 */
export async function enrichH28AgentWhatsApp(
  html: string,
  contact: AgentContact,
  options: EnrichH28AgentWhatsAppOptions = {}
): Promise<AgentContact> {
  const allowRemoteLicenceSources = options.allowRemoteLicenceSources !== false;
  const nameCardImageUrl = extractAgentNameCardForContact(html, contact);
  const profileUrls = extractRicacorpAgentProfileUrls(html);
  let agentProfileUrl: string | undefined;

  let whatsappPhone =
    normalizeHongKongWhatsAppDigits(contact.whatsappPhone) ??
    normalizeHongKongWhatsAppDigits(contact.phone) ??
    undefined;

  if (!whatsappPhone) {
    for (const profileUrl of profileUrls) {
      const matched = await tryMatchedRicacorpProfile(profileUrl, contact);
      if (matched.agentProfileUrl && !agentProfileUrl) {
        agentProfileUrl = matched.agentProfileUrl;
      }
      if (matched.whatsappPhone) {
        whatsappPhone = matched.whatsappPhone;
        agentProfileUrl = matched.agentProfileUrl ?? profileUrl;
        break;
      }
    }
  }

  if (!whatsappPhone && nameCardImageUrl) {
    const fromCard = await resolveWhatsAppFromNameCardImage(
      nameCardImageUrl,
      contact
    );
    if (fromCard.agentProfileUrl && !agentProfileUrl) {
      agentProfileUrl = fromCard.agentProfileUrl;
    }
    if (fromCard.whatsappPhone) {
      whatsappPhone = fromCard.whatsappPhone;
    }
  }

  if (allowRemoteLicenceSources && !whatsappPhone && contact.license) {
    const byLicenseUrl = ricacorpAgentUrlForLicense(contact.license);
    const matched = await tryMatchedRicacorpProfile(byLicenseUrl, contact);
    if (matched.whatsappPhone) {
      whatsappPhone = matched.whatsappPhone;
      agentProfileUrl = matched.agentProfileUrl ?? byLicenseUrl;
    } else if (matched.agentProfileUrl && !agentProfileUrl) {
      agentProfileUrl = matched.agentProfileUrl;
    }
  }

  if (allowRemoteLicenceSources && !whatsappPhone) {
    const directoryUrl = extractH28CompanyAgentDirectoryUrl(html);
    if (directoryUrl) {
      try {
        const directoryHtml = await (
          await fetchWithCompliance(directoryUrl)
        ).text();
        const row = pickDirectoryAgentForContact(
          parseH28CompanyAgentDirectoryHtml(directoryHtml),
          contact
        );
        const fromDirectory = row
          ? resolveWhatsAppFromDirectoryAgent(row, contact)
          : undefined;
        if (fromDirectory) whatsappPhone = fromDirectory;
      } catch {
        // ignore unreachable directory
      }
    }
  }

  if (!whatsappPhone && !agentProfileUrl && !nameCardImageUrl) {
    return contact;
  }

  return {
    ...contact,
    ...(whatsappPhone ? { whatsappPhone } : {}),
    ...(agentProfileUrl ? { agentProfileUrl } : {}),
    ...(nameCardImageUrl ? { nameCardImageUrl } : {}),
  };
}