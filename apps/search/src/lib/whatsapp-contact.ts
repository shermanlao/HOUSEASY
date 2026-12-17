import type { AgentContact } from "@/lib/listing-metadata";

/** Digits only, including Hong Kong country code 852, suitable for wa.me/{digits}. */
export function normalizeHongKongWhatsAppDigits(
  raw: string | null | undefined
): string | null {
  if (!raw?.trim()) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("852")) {
    digits = digits.slice(3);
  }

  // Mainland China mobile — never use as HK WhatsApp recipient.
  if (digits.length === 11 && digits.startsWith("1")) {
    return null;
  }

  if (digits.length !== 8) {
    return null;
  }

  // Hong Kong mobile: 5/6/9 + 7 digits (excludes landline 2/3 and pager 7).
  if (!/^[569]\d{7}$/.test(digits)) {
    return null;
  }

  return `852${digits}`;
}

/** Pick a single WhatsApp recipient from stored agent contact fields. */
export function pickAgentWhatsAppPhone(contact: AgentContact): string | null {
  const candidates = [contact.whatsappPhone, contact.phone].filter(
    (value): value is string => Boolean(value?.trim())
  );

  for (const candidate of candidates) {
    const normalized = normalizeHongKongWhatsAppDigits(candidate);
    if (normalized) return normalized;
  }

  return null;
}

/** Merge stored contact into parsed detail contact before enrich; keep a reliable stored WhatsApp. */
export function agentContactForEnrich(
  parsed: AgentContact | undefined,
  stored: AgentContact | undefined
): AgentContact {
  const merged: AgentContact = { ...stored, ...parsed };
  const storedPhone = pickAgentWhatsAppPhone(stored ?? {});
  if (storedPhone) {
    merged.whatsappPhone = storedPhone;
  }
  return merged;
}

/** Never replace an already-stored reliable WhatsApp with a different enrich result. */
export function preferStoredWhatsAppPhone(
  stored: AgentContact | undefined,
  enriched: AgentContact
): AgentContact {
  const storedPhone = pickAgentWhatsAppPhone(stored ?? {});
  const enrichedPhone = pickAgentWhatsAppPhone(enriched);
  if (storedPhone && enrichedPhone && storedPhone !== enrichedPhone) {
    return { ...enriched, whatsappPhone: storedPhone };
  }
  return enriched;
}

export interface ListingWhatsAppLink {
  /** Direct chat URL including phone; null when no reliable recipient. */
  href: string | null;
  /** True when href would have been text-only (share picker) without a phone. */
  missingPhone: boolean;
}

/** Build wa.me link for listing agent contact; never returns text-only share URLs. */
export function buildListingWhatsAppLink(
  contact: AgentContact | undefined
): ListingWhatsAppLink {
  if (!contact) {
    return { href: null, missingPhone: false };
  }

  const phone = pickAgentWhatsAppPhone(contact);
  const text = contact.whatsappText?.trim();

  if (!phone) {
    return { href: null, missingPhone: Boolean(text) };
  }

  const base = `https://wa.me/${phone}`;
  if (!text) {
    return { href: base, missingPhone: false };
  }

  return {
    href: `${base}?text=${encodeURIComponent(text)}`,
    missingPhone: false,
  };
}