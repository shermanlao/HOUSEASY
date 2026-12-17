import { Jimp } from "jimp";
import jsQR from "jsqr";
import type { AgentContact } from "@/lib/listing-metadata";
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
 * Agent name-card image on 28Hse CDN.
 * 28Hse often exposes the card on the 卡片 control as `nameCardBtn` + `attr`, not `<img src>`.
 */
export function extractAgentNameCardImageUrl(html: string): string | undefined {
  const btnAttr = html.match(NAME_CARD_BTN_ATTR) ?? html.match(NAME_CARD_BTN_ATTR_ALT);
  if (btnAttr?.[1]) return btnAttr[1];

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

async function fetchNameCardImageBuffer(imageUrl: string): Promise<Buffer> {
  await delay();
  const response = await fetch(imageUrl, {
    headers: {
      "User-Agent": COMPLIANCE_USER_AGENT,
      Accept: "image/jpeg,image/png,image/*;q=0.8",
      "Accept-Language": "zh-HK,zh;q=0.9,en-US;q=0.8,en;q=0.7",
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
    const whatsapp = state.AGENT?.whatsapp?.trim();
    const mobile = state.AGENT?.mobile?.trim();
    const raw = whatsapp || mobile;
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

export interface NameCardWhatsAppResolution {
  whatsappPhone?: string;
  agentProfileUrl?: string;
}

/**
 * Read agent WhatsApp from the public 28Hse name-card image: QR on the card → agency agent page.
 * Does not OCR the card or call 28Hse Turnstile contact APIs.
 */
export async function resolveWhatsAppFromNameCardImage(
  nameCardImageUrl: string
): Promise<NameCardWhatsAppResolution> {
  const qrPayload = await decodeUrlFromNameCardQrImageUrl(nameCardImageUrl);
  if (!qrPayload) return {};

  const agentProfileUrl = normalizeRicacorpAgentProfileUrl(qrPayload);
  if (!agentProfileUrl) return {};

  const whatsappPhone = await fetchRicacorpAgentWhatsAppDigits(agentProfileUrl);
  if (!whatsappPhone) {
    return { agentProfileUrl };
  }

  return { whatsappPhone, agentProfileUrl };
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
  let agentProfileUrl = profileUrls[0];

  let whatsappPhone =
    normalizeHongKongWhatsAppDigits(contact.whatsappPhone) ??
    normalizeHongKongWhatsAppDigits(contact.phone) ??
    undefined;

  if (!whatsappPhone && agentProfileUrl) {
    const fromRica = await fetchRicacorpAgentWhatsAppDigits(agentProfileUrl);
    if (fromRica) whatsappPhone = fromRica;
  }

  if (!whatsappPhone && nameCardImageUrl) {
    const fromCard = await resolveWhatsAppFromNameCardImage(nameCardImageUrl);
    if (fromCard.agentProfileUrl && !agentProfileUrl) {
      agentProfileUrl = fromCard.agentProfileUrl;
    }
    if (fromCard.whatsappPhone) {
      whatsappPhone = fromCard.whatsappPhone;
    }
  }

  if (
    !whatsappPhone &&
    !agentProfileUrl &&
    !nameCardImageUrl
  ) {
    return contact;
  }

  return {
    ...contact,
    ...(whatsappPhone ? { whatsappPhone } : {}),
    ...(agentProfileUrl ? { agentProfileUrl } : {}),
    ...(nameCardImageUrl ? { nameCardImageUrl } : {}),
  };
}
