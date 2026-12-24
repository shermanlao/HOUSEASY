import { USER_LISTING_SOURCE_ID } from "@/lib/constants";

/** Published Houseasy user post (`property_listings.source_id`). */
export function isHouseasyUserListing(sourceId?: string | null): boolean {
  return sourceId === USER_LISTING_SOURCE_ID;
}

/**
 * Sort tier for published user listings vs synced sources.
 * Negative when `a` should appear before `b`.
 */
export function compareHouseasyUserSourceRank(
  a: { sourceId?: string | null },
  b: { sourceId?: string | null }
): number {
  const userA = isHouseasyUserListing(a.sourceId);
  const userB = isHouseasyUserListing(b.sourceId);
  if (userA === userB) return 0;
  return userA ? -1 : 1;
}