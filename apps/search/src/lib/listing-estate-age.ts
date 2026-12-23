/**
 * Conservative age hints from listing copy (title / description).
 * Does not overwrite scraped 屋苑樓齡 unless the hint clearly disagrees.
 */
export function parseEstateAgeHintFromText(text: string): number | null {
  const normalized = text.replace(/\s+/g, " ");
  const yearEstate = normalized.match(/(\d{1,3})\s*年屋苑/);
  if (yearEstate) {
    const n = parseInt(yearEstate[1], 10);
    if (n >= 1 && n <= 120) return n;
  }
  const labeled = normalized.match(/屋苑樓齡[：:]\s*(\d{1,3})\s*年/);
  if (labeled) {
    const n = parseInt(labeled[1], 10);
    if (n >= 1 && n <= 120) return n;
  }
  const titleAge = normalized.match(/樓齡[：:]\s*(\d{1,3})\s*年/);
  if (titleAge) {
    const n = parseInt(titleAge[1], 10);
    if (n >= 1 && n <= 120) return n;
  }
  return null;
}

export function resolveEstateAge(input: {
  estateAge?: number | null;
  title?: string | null;
  description?: string | null;
}): number | null {
  const stored = input.estateAge ?? null;
  const text = `${input.title ?? ""} ${input.description ?? ""}`;
  const hint = parseEstateAgeHintFromText(text);
  if (hint == null) return stored;

  if (stored == null) return hint;

  if (Math.abs(stored - hint) >= 5 && hint >= 10) {
    return hint;
  }
  return stored;
}