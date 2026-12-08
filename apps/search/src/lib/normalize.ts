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

export function parsePriceToHkd(text: string): number | null {
  const cleaned = text.replace(/,/g, "").trim();
  const wanMatch = cleaned.match(/([\d.]+)\s*萬/);
  if (wanMatch) return Math.round(parseFloat(wanMatch[1]) * 10000);

  const dollarMatch = cleaned.match(/\$\s*([\d.]+)/);
  if (dollarMatch) {
    const value = parseFloat(dollarMatch[1]);
    if (cleaned.includes("萬")) return Math.round(value * 10000);
    return Math.round(value);
  }

  const rentMatch = cleaned.match(/租\s*\$?\s*([\d,]+)/);
  if (rentMatch) return parseInt(rentMatch[1].replace(/,/g, ""), 10);

  const saleMatch = cleaned.match(/售\s*\$?\s*([\d,]+)/);
  if (saleMatch) return parseInt(saleMatch[1].replace(/,/g, ""), 10);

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
  const match = text.match(/(\d+)\s*房/);
  return match ? parseInt(match[1], 10) : null;
}
