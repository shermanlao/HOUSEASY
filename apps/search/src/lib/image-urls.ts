/**
 * Sync policy: store image URL links only — never download or persist image bytes.
 * The database `image_urls` column holds a JSON array of https links;
 * the UI loads photos directly from the source CDN at display time.
 */

export function normalizeImageUrlLinks(
  urls: string[],
  baseUrl?: string
): string[] {
  const result = new Set<string>();

  for (const raw of urls) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;

    // Reject embedded/binary image payloads
    if (
      trimmed.startsWith("data:") ||
      trimmed.startsWith("blob:") ||
      trimmed.startsWith("file:")
    ) {
      continue;
    }

    let resolved = trimmed;
    if (trimmed.startsWith("//")) {
      resolved = `https:${trimmed}`;
    } else if (trimmed.startsWith("/") && baseUrl) {
      try {
        resolved = new URL(trimmed, baseUrl).href;
      } catch {
        continue;
      }
    }

    if (!/^https?:\/\//i.test(resolved)) continue;
    result.add(resolved);
  }

  return [...result];
}

export function parseImageUrlLinks(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return normalizeImageUrlLinks(parsed.filter((u) => typeof u === "string") as string[]);
  } catch {
    return [];
  }
}
