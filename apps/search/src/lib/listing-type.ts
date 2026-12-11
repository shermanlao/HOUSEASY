/**
 * Listing type must follow the source listing (buy vs rent URL), never ad-hoc rent phrases in sale copy.
 */
export function listingTypeFromDetailUrl(
  detailUrl: string | null | undefined
): "sale" | "rent" | undefined {
  if (!detailUrl) return undefined;
  if (/\/rent\//i.test(detailUrl)) return "rent";
  if (/\/buy\//i.test(detailUrl)) return "sale";
  return undefined;
}