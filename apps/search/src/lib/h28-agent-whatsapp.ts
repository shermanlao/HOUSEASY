import type { AgentContact } from "@/lib/listing-metadata";
import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";
import { fetchWithCompliance } from "@/sync/base";

const RICACORP_AGENT_URL =
  /https?:\/\/property\.ricacorp\.com\/hk\/agent\/(rc\.\d+)/gi;

/** Public agent profile URLs embedded in 28Hse detail HTML (no Turnstile). */
export function extractRicacorpAgentProfileUrls(html: string): string[] {
  const urls = new Set<string>();
  for (const match of html.matchAll(RICACORP_AGENT_URL)) {
    const id = match[1];
    urls.add(`https://property.ricacorp.com/hk/agent/${id}`);
  }
  return [...urls];
}

/** Agent name-card image on 28Hse CDN (when present in markup). */
export function extractAgentNameCardImageUrl(html: string): string | undefined {
  const cardLink = html.match(
    /<a[^>]+href="[^"]*property\.ricacorp\.com\/hk\/agent\/[^"]+"[^>]*>[\s\S]*?<img[^>]+src="(https?:\/\/i\d\.28hse\.com\/[^"]+_large\.jpg)"/i
  );
  if (cardLink?.[1]) return cardLink[1];

  const nearCardLabel = html.match(
    /卡片[\s\S]{0,400}?<img[^>]+src="(https?:\/\/i\d\.28hse\.com\/[^"]+_large\.jpg)"/i
  );
  if (nearCardLabel?.[1]) return nearCardLabel[1];

  return undefined;
}

function decodeRicacorpServerAppState(raw: string): unknown {
  const unescaped = raw.replace(/&q;/g, '"').replace(/&amp;/g, "&");
  return JSON.parse(unescaped) as unknown;
}

export function parseRicacorpWhatsAppFromAgentPageHtml(
  html: string
): string | null {
  const stateMatch = html.match(
    /<script id="serverApp-state" type="application\/json">([\s\S]*?)<\/script>/
  );
  if (!stateMatch?.[1]) return null;

  try {
    const state = decodeRicacorpServerAppState(stateMatch[1]) as {
      AGENT?: { whatsapp?: string; mobile?: string };
    };
    const raw = state.AGENT?.whatsapp?.trim() || state.AGENT?.mobile?.trim();
    return raw ? normalizeHongKongWhatsAppDigits(raw) : null;
  } catch {
    return null;
  }
}

export async function fetchRicacorpAgentWhatsAppDigits(
  profileUrl: string
): Promise<string | null> {
  try {
    const response = await fetchWithCompliance(profileUrl);
    const html = await response.text();
    return parseRicacorpWhatsAppFromAgentPageHtml(html);
  } catch {
    return null;
  }
}

export interface H28AgentWhatsAppEnrichment {
  whatsappPhone?: string;
  agentProfileUrl?: string;
  nameCardImageUrl?: string;
}

/**
 * Resolve agent WhatsApp from public 28Hse markup and linked agency pages.
 * Does not call 28Hse contact/Turnstile endpoints.
 */
export async function enrichH28AgentWhatsApp(
  html: string,
  contact: AgentContact
): Promise<AgentContact> {
  const nameCardImageUrl = extractAgentNameCardImageUrl(html);
  const profileUrls = extractRicacorpAgentProfileUrls(html);
  const agentProfileUrl = profileUrls[0];

  let whatsappPhone =
    normalizeHongKongWhatsAppDigits(contact.whatsappPhone) ??
    normalizeHongKongWhatsAppDigits(contact.phone) ??
    undefined;

  if (!whatsappPhone && agentProfileUrl) {
    const fromRica = await fetchRicacorpAgentWhatsAppDigits(agentProfileUrl);
    if (fromRica) {
      whatsappPhone = fromRica;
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