const DISTRICT_ALIASES: Record<string, string> = {
  "hong kong island": "港島",
  "kowloon": "九龍",
  "new territories east": "新界東",
  "new territories west": "新界西",
  "islands": "離島",
  "港島": "港島",
  "九龍": "九龍",
  "新界東": "新界東",
  "新界西": "新界西",
  "離島": "離島",
};

export function normalizeDistrict(input: string): string {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();
  return DISTRICT_ALIASES[lower] ?? DISTRICT_ALIASES[trimmed] ?? trimmed;
}

export function normalizeEstate(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

/**
 * Parse the primary asking price from display text.
 * Ignores secondary phrases (e.g. 可收租$14K on a sale listing).
 */
export function parsePriceToHkd(
  text: string,
  listingType?: "sale" | "rent"
): number | null {
  const cleaned = text.replace(/,/g, "").trim();
  if (/面議|議價|待定|洽詢/.test(cleaned)) return null;

  const primary =
    listingType === "rent"
      ? cleaned.match(/租\s*\$?[\d.,]+[Kk萬億元]?[^可售]*|^租[\s\S]{0,80}/)?.[0] ??
        cleaned
      : listingType === "sale"
        ? cleaned.match(/售\s*\$?[\d.,]+[Kk萬億元]?[^可租]*|^售[\s\S]{0,80}/)?.[0] ??
          cleaned
        : cleaned;

  const segment = primary ?? cleaned;

  const yi = segment.match(/([\d.]+)\s*億/);
  if (yi) return Math.round(parseFloat(yi[1]) * 100_000_000);

  const saleWan = segment.match(/售\s*\$?\s*([\d.]+)\s*萬/);
  if (saleWan) return Math.round(parseFloat(saleWan[1]) * 10_000);

  const rentK = segment.match(/租\s*\$?\s*([\d.]+)\s*[Kk]/);
  if (rentK) return Math.round(parseFloat(rentK[1]) * 1000);

  const rentKAlt = segment.match(/租\s*\$?\s*([\d.]+)\s*千/);
  if (rentKAlt) return Math.round(parseFloat(rentKAlt[1]) * 1000);

  const anyWan = segment.match(/([\d.]+)\s*萬(?!\元)/);
  if (anyWan && /售|萬元/.test(segment)) {
    return Math.round(parseFloat(anyWan[1]) * 10_000);
  }

  const saleBare = segment.match(/^售\s*\$?\s*([\d.]+)(?!\s*萬)(?!\s*億)/);
  if (saleBare) {
    const value = parseFloat(saleBare[1]);
    if (value <= 10) return null;
    if (value < 10_000 && /萬/.test(segment)) {
      return Math.round(value * 10_000);
    }
    if (value >= 10_000) return Math.round(value);
    return null;
  }

  const rentBare = segment.match(/^租\s*\$?\s*([\d.]+)(?!\s*[Kk萬億])/);
  if (rentBare) {
    const value = parseFloat(rentBare[1]);
    if (value < 1000) return Math.round(value * 1000);
    return Math.round(value);
  }

  const dollarWithK = segment.match(/\$\s*([\d.]+)\s*([Kk])/);
  if (dollarWithK) return Math.round(parseFloat(dollarWithK[1]) * 1000);

  const looseDollar = segment.match(/(?:^售|^租)\s*\$\s*([\d.]+)/);
  if (looseDollar) {
    const value = parseFloat(looseDollar[1]);
    if (listingType === "rent" && value < 1000) {
      return Math.round(value * 1000);
    }
    if (value <= 10 && listingType === "sale") return null;
    return Math.round(value);
  }

  return null;
}

export function parseAreaSqft(text: string): number | null {
  const match = text.match(/([\d,]+)\s*(?:呎|平方呎)/);
  if (!match) return null;
  return parseInt(match[1].replace(/,/g, ""), 10);
}

export function parseSaleableAreaFromText(text: string): number | null {
  const match = text.match(/實用面積[：:\s]*([\d,]+)\s*(?:呎|平方呎)/);
  return match ? parseInt(match[1].replace(/,/g, ""), 10) : null;
}

export function parseGrossAreaFromText(text: string): number | null {
  const match = text.match(/建築面積[：:\s]*([\d,]+)\s*(?:呎|平方呎)/);
  return match ? parseInt(match[1].replace(/,/g, ""), 10) : null;
}

export function parseRoomsFromText(text: string): number | null {
  const match = text.match(/(?<![\d$])(\d{1,2})\s*房/);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return n >= 0 && n <= 20 ? n : null;
}