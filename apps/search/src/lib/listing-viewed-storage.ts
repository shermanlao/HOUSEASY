import { getDuplicateGroupKey } from "@/lib/listing-duplicate-key";

export const VIEWED_LISTINGS_STORAGE_KEY = "houseasy:viewed-v1";

const MAX_LISTING_IDS = 500;
const MAX_DUPLICATE_KEYS = 300;

export interface ViewedListingsStore {
  listingIds: string[];
  duplicateKeys: string[];
}

export interface ListingViewedPayload {
  id: string;
  type: string;
  estate: string;
  saleableArea: number | null;
  grossArea: number | null;
  propertyRefNo?: string | null;
}

export function emptyViewedStore(): ViewedListingsStore {
  return { listingIds: [], duplicateKeys: [] };
}

export function parseViewedStore(raw: string | null | undefined): ViewedListingsStore {
  if (!raw) return emptyViewedStore();
  try {
    const parsed = JSON.parse(raw) as ViewedListingsStore;
    return {
      listingIds: Array.isArray(parsed.listingIds) ? parsed.listingIds : [],
      duplicateKeys: Array.isArray(parsed.duplicateKeys) ? parsed.duplicateKeys : [],
    };
  } catch {
    return emptyViewedStore();
  }
}

/** Browser persistence — no-op when `window` is unavailable. */
export function readViewedListings(): ViewedListingsStore {
  if (typeof window === "undefined") return emptyViewedStore();
  return parseViewedStore(localStorage.getItem(VIEWED_LISTINGS_STORAGE_KEY));
}

export function duplicateKeyForListing(payload: ListingViewedPayload): string | null {
  return getDuplicateGroupKey({
    type: payload.type,
    estate: payload.estate,
    saleableArea: payload.saleableArea,
    grossArea: payload.grossArea,
    propertyRefNo: payload.propertyRefNo ?? undefined,
  });
}

export function markListingViewed(payload: ListingViewedPayload): void {
  if (typeof window === "undefined") return;
  const store = readViewedListings();
  const ids = store.listingIds.filter((id) => id !== payload.id);
  ids.unshift(payload.id);
  const keys = [...store.duplicateKeys];
  const groupKey = duplicateKeyForListing(payload);
  if (groupKey) {
    const without = keys.filter((k) => k !== groupKey);
    without.unshift(groupKey);
    store.duplicateKeys = without.slice(0, MAX_DUPLICATE_KEYS);
  } else {
    store.duplicateKeys = keys;
  }
  store.listingIds = ids.slice(0, MAX_LISTING_IDS);
  localStorage.setItem(VIEWED_LISTINGS_STORAGE_KEY, JSON.stringify(store));
}