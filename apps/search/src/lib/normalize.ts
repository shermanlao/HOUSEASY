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

export function parsePriceToHkd(
  text: string,
  listingType?: "sale" | "rent"
): number | null {
  const cleaned = text.replace(/,/g, "").trim();
  if (/面議|議價|待定|洽詢/.test(cleaned)) return null;

  const saleWan = cleaned.match(/售\s*\$?\s*([\d.]+)\s*萬/);
  if (saleWan) return Math.round(parseFloat(saleWan[1]) * 10000);

  const rentK = cleaned.match(/租\s*\$?\s*([\d.]+)\s*[Kk千]/);
  if (rentK) return Math.round(parseFloat(rentK[1]) * 1000);

  const anyWan = cleaned.match(/([\d.]+)\s*萬/);
  if (anyWan) return Math.round(parseFloat(anyWan[1]) * 10000);

  const saleBare = cleaned.match(/售\s*\$\s*([\d.]+)(?!\s*萬)/);
  if (saleBare) {
    const value = parseFloat(saleBare[1]);
    if (value < 10_000 && !/元/.test(cleaned)) {
      return Math.round(value * 10_000);
    }
    return Math.round(value);
  }

  const rentMoney = cleaned.match(/租\s*\$?\s*([\d.]+)\s*元?/);
  if (rentMoney) {
    const value = parseFloat(rentMoney[1]);
    if (value < 1000 && /[.]/.test(rentMoney[1]) && !/[Kk千萬]/.test(cleaned)) {
      return Math.round(value * 1000);
    }
    return Math.round(value);
  }

  const dollarMatch = cleaned.match(/\$\s*([\d.]+)\s*([Kk])?/);
  if (dollarMatch) {
    const value = parseFloat(dollarMatch[1]);
    if (dollarMatch[2]) return Math.round(value * 1000);
    if (listingType === "sale" && value < 10_000 && !/元/.test(cleaned)) {
      return Math.round(value * 10_000);
    }
    return Math.round(value);
  }

  const rentMatch = cleaned.match(/租\s*\$?\s*([\d.]+)/);
  if (rentMatch) return Math.round(parseFloat(rentMatch[1]));

  const saleMatch = cleaned.match(/售\s*\$?\s*([\d.]+)/);
  if (saleMatch) {
    const value = parseFloat(saleMatch[1]);
    if (value < 10_000 && !/元/.test(cleaned)) {
      return Math.round(value * 10_000);
    }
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
