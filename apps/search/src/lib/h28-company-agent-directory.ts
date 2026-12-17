import * as cheerio from "cheerio";
import type { AgentContact } from "@/lib/listing-metadata";
import {
  normalizeAgentLicense,
  ricacorpProfileMatchesListingContact,
} from "@/lib/ricacorp-agent";
import { normalizeHongKongWhatsAppDigits } from "@/lib/whatsapp-contact";

export interface H28DirectoryAgent {
  name?: string;
  license?: string;
  whatsappPhone?: string;
}

function normalizeDirectoryTel(raw: string): string | undefined {
  const compact = raw.replace(/\D/g, "");
  const local = compact.startsWith("852") ? compact.slice(3) : compact;
  const normalized = normalizeHongKongWhatsAppDigits(local);
  return normalized ?? undefined;
}

function telFromBlockText(text: string): string | undefined {
  const telLabeled =
    text.match(/Tel:\s*852-?(\d{8})/i) ??
    text.match(/Tel:\s*(\d{4})[-\s]?(\d{4})/i);
  if (!telLabeled) return undefined;
  if (telLabeled[2] && !telLabeled[1]?.includes("852")) {
    return normalizeDirectoryTel(`${telLabeled[1]}${telLabeled[2]}`);
  }
  return normalizeDirectoryTel(telLabeled[1] ?? "");
}

/** Public company agent roster on 28Hse (`/agent/{companyId}`). */
export function parseH28CompanyAgentDirectoryHtml(
  html: string
): H28DirectoryAgent[] {
  const $ = cheerio.load(html);
  const agents: H28DirectoryAgent[] = [];

  $("h4").each((_, el) => {
    const rawName = $(el).text().replace(/\s+/g, " ").trim();
    if (!rawName || rawName.includes("公司牌照")) return;

    const blockNodes = $(el).nextUntil("h4");
    const blockText = `${rawName}\n${blockNodes.text()}`.replace(/\s+/g, " ");

    const license = normalizeAgentLicense(
      blockText.match(/[SE]\s*-\s*\d+/i)?.[0]
    );
    if (!license) return;

    const whatsappPhone = telFromBlockText(blockText);
    if (!whatsappPhone) return;

    agents.push({
      name: rawName,
      license: license ?? undefined,
      whatsappPhone,
    });
  });

  return agents;
}

export function extractH28CompanyAgentDirectoryUrl(
  html: string
): string | undefined {
  const $ = cheerio.load(html);
  let found: string | undefined;

  $("a[href*='/agent/']").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (!href || /ricacorp/i.test(href)) return;
    const match = href.match(/\/agent\/(\d+)/i);
    if (!match) return;
    found = href.startsWith("http")
      ? href
      : `https://www.28hse.com${href.startsWith("/") ? href : `/${href}`}`;
    return false;
  });

  return found;
}

function nameMatchesDirectoryAgent(
  directoryName: string,
  contactName: string
): boolean {
  const a = directoryName.toLowerCase();
  const b = contactName.toLowerCase();
  if (a.includes(b) || b.includes(a)) return true;
  for (const token of contactName.split(/\s+/)) {
    if (token.length >= 2 && directoryName.includes(token)) return true;
  }
  return false;
}

/** Match listing contact to one directory row by licence (preferred) or unique name. */
export function pickDirectoryAgentForContact(
  agents: H28DirectoryAgent[],
  contact: AgentContact
): H28DirectoryAgent | undefined {
  if (!agents.length) return undefined;

  const listingLicense = normalizeAgentLicense(contact.license);
  if (listingLicense) {
    const byLicense = agents.find(
      (row) => normalizeAgentLicense(row.license) === listingLicense
    );
    if (byLicense) return byLicense;
  }

  const contactName = contact.name?.trim();
  if (contactName) {
    const byName = agents.filter(
      (row) => row.name && nameMatchesDirectoryAgent(row.name, contactName)
    );
    if (byName.length === 1) return byName[0];
  }

  return undefined;
}

export function resolveWhatsAppFromDirectoryAgent(
  row: H28DirectoryAgent,
  contact: AgentContact
): string | undefined {
  if (!row.whatsappPhone) return undefined;
  const pseudoProfile = {
    licenseNo: row.license,
    chineseName: row.name?.split(/\s+/)[0],
    displayName: row.name,
    whatsappDigits: row.whatsappPhone,
  };
  if (!ricacorpProfileMatchesListingContact(pseudoProfile, contact)) {
    return undefined;
  }
  return row.whatsappPhone;
}