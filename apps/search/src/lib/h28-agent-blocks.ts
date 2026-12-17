import * as cheerio from "cheerio";
import type { AgentContact } from "@/lib/listing-metadata";
import { normalizeAgentLicense } from "@/lib/ricacorp-agent";

export interface H28AgentBlock {
  name?: string;
  license?: string;
  nameCardImageUrl?: string;
}

function cleanAgentName(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .trim()
    .split("卡片")[0]
    .trim();
}

function licenseFromText(text: string): string | undefined {
  const match = text.match(/代理個人牌照號碼[：:]\s*([SE]-\d+)/i);
  return match ? normalizeAgentLicense(match[1]) ?? undefined : undefined;
}

function isAgentHeading(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && !t.includes("地產代理公司");
}

/**
 * Pair each nameCardBtn with the preceding agent h4 and the licence before the next agent heading.
 */
export function parseH28AgentBlocksFromHtml(html: string): H28AgentBlock[] {
  const $ = cheerio.load(html);
  const blocks: H28AgentBlock[] = [];
  let currentName: string | undefined;

  const ordered = $("h4, [class*='nameCardBtn']").toArray();
  for (const el of ordered) {
    const tag = el.tagName?.toLowerCase();
    const $el = $(el);

    if (tag === "h4") {
      const heading = cleanAgentName($el.text());
      if (isAgentHeading(heading)) currentName = heading;
      continue;
    }

    if (!$el.is("[class*='nameCardBtn']")) continue;
    const cardUrl = $el.attr("attr")?.trim();
    if (!cardUrl || !cardUrl.includes("28hse.com")) continue;

    let name = currentName;
    if (!name) {
      const prev = $el.prevAll("h4").first();
      const next = $el.nextAll("h4").first();
      if (prev.length) name = cleanAgentName(prev.text());
      else if (next.length) name = cleanAgentName(next.text());
    }

    const scopeChunks: string[] = [];
    $el.nextUntil("h4, [class*='nameCardBtn']").each((_, sib) => {
      scopeChunks.push($(sib).text());
    });
    const license = licenseFromText(scopeChunks.join(" "));

    blocks.push({
      name,
      license,
      nameCardImageUrl: cardUrl,
    });
  }

  return blocks;
}

function nameMatches(blockName: string, contactName: string): boolean {
  const a = blockName.toLowerCase();
  const b = contactName.toLowerCase();
  if (a.includes(b) || b.includes(a)) return true;

  const tokens = (value: string) =>
    value
      .replace(/[^\p{L}\d\s]/gu, " ")
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);

  const bt = tokens(blockName);
  const ct = tokens(contactName);
  let hits = 0;
  for (const t of ct) {
    if (bt.some((bTok) => bTok.toLowerCase() === t.toLowerCase())) hits++;
    else if (/^[\u4e00-\u9fff]{2,}$/u.test(t) && blockName.includes(t)) hits++;
  }
  return hits >= 2 || (hits >= 1 && ct.length === 1);
}

/** Name card for the listing's displayed contact only. */
export function pickAgentBlockForContact(
  blocks: H28AgentBlock[],
  contact: AgentContact
): H28AgentBlock | undefined {
  if (!blocks.length) return undefined;

  const listingLicense = normalizeAgentLicense(contact.license);
  if (listingLicense) {
    const byLicense = blocks.find(
      (b) => normalizeAgentLicense(b.license) === listingLicense
    );
    if (byLicense) return byLicense;
  }

  const contactName = contact.name?.trim();
  if (contactName) {
    const byName = blocks.filter(
      (b) => b.name && nameMatches(b.name, contactName)
    );
    if (byName.length === 1) return byName[0];
  }

  if (blocks.length === 1) {
    const only = blocks[0];
    const blockLicense = normalizeAgentLicense(only.license);
    if (listingLicense && blockLicense && blockLicense !== listingLicense) {
      return undefined;
    }
    if (contactName && only.name && !nameMatches(only.name, contactName)) {
      return undefined;
    }
    return only;
  }

  return undefined;
}

export function extractAgentNameCardForContact(
  html: string,
  contact: AgentContact
): string | undefined {
  const block = pickAgentBlockForContact(parseH28AgentBlocksFromHtml(html), contact);
  return block?.nameCardImageUrl;
}

/** Primary displayed agent = last name-card block when cards exist; else last h4. */
export function primaryAgentContactFromHtml(
  html: string,
  fallback: AgentContact | undefined
): AgentContact | undefined {
  const blocks = parseH28AgentBlocksFromHtml(html);
  if (blocks.length) {
    const last = blocks[blocks.length - 1];
    return {
      ...fallback,
      name: last.name ?? fallback?.name,
      license: last.license ?? fallback?.license,
    };
  }
  return fallback;
}