import {
  H28_ALL_KNOWN_TAGS,
  H28_CATEGORY_TAGS,
  H28_COOKING_TAGS,
  H28_DECORATION_TAGS,
  H28_DEVELOPER_TAGS,
  H28_EXTRA_TAGS,
  H28_FEATURE_TAGS,
  H28_FLOOR_TAGS,
  H28_KITCHEN_TAGS,
  H28_LISTING_TYPE_TAGS,
  H28_ORIENTATION_TAGS,
  H28_PARKING_TAGS,
  H28_SCHOOL_NET_PATTERN,
  H28_UNIVERSITY_TAGS,
  H28_VIEW_TAGS,
  type H28Region,
} from "@/lib/h28-filter-vocabulary";
import type { ListingMetadata } from "@/lib/listing-metadata";

const KNOWN_TAG_SET = new Set(H28_ALL_KNOWN_TAGS);

function matchKnownTags(text: string, candidates: readonly string[]): string[] {
  return candidates.filter((tag) => text.includes(tag));
}

function extractSchoolNetTags(text: string, metadata?: ListingMetadata): string[] {
  const tags = new Set<string>();
  const matches = text.match(H28_SCHOOL_NET_PATTERN);
  if (matches) {
    for (const m of matches) tags.add(m);
  }
  for (const net of metadata?.schoolNets ?? []) {
    if (net.label) tags.add(net.label);
  }
  return [...tags];
}

function extractUniversityTags(text: string, metadata?: ListingMetadata): string[] {
  const found = matchKnownTags(text, H28_UNIVERSITY_TAGS);
  for (const poi of metadata?.nearbyPois ?? []) {
    if (poi.category === "學校") {
      for (const uni of H28_UNIVERSITY_TAGS) {
        if (poi.name.includes(uni.replace("香港", "")) || poi.name.includes(uni)) {
          found.push(uni);
        }
      }
    }
  }
  return [...new Set(found)];
}

function extractDeveloperTags(text: string, metadata?: ListingMetadata): string[] {
  const found = matchKnownTags(text, H28_DEVELOPER_TAGS);
  const developer = metadata?.estateProfile?.developer;
  if (developer) {
    const matched = H28_DEVELOPER_TAGS.find(
      (d) => developer.includes(d) || d.includes(developer)
    );
    if (matched) found.push(matched);
    else if (!found.length) found.push(developer);
  }
  return [...new Set(found)];
}

function extractKitchenTags(text: string, metadata?: ListingMetadata): string[] {
  const found = matchKnownTags(text, H28_KITCHEN_TAGS);
  if (metadata?.kitchenType && !found.includes(metadata.kitchenType)) {
    found.push(metadata.kitchenType);
  }
  return found;
}

function extractOrientationTag(
  _text: string,
  orientation?: string | null
): string[] {
  if (
    orientation &&
    H28_ORIENTATION_TAGS.includes(orientation as (typeof H28_ORIENTATION_TAGS)[number])
  ) {
    return [orientation];
  }
  return [];
}

function extractFloorTag(_text: string, floorLevel?: string | null): string[] {
  if (floorLevel) {
    const matched = H28_FLOOR_TAGS.find((f) => floorLevel.includes(f));
    if (matched) return [matched];
  }
  return [];
}

function extractListingTypeTags(_text: string): string[] {
  return [];
}

function extractExtraTags(text: string): string[] {
  const found: string[] = [];
  if (
    text.includes("有VR或影片") ||
    /VR\s*樓盤|視頻樓盤|影片樓盤/i.test(text)
  ) {
    found.push("有VR或影片");
  }
  for (const tag of H28_EXTRA_TAGS) {
    if (tag === "VR" || tag === "有VR或影片") continue;
    if (text.includes(tag)) found.push(tag);
  }
  return found;
}

function extractCookingTags(text: string, metadata?: ListingMetadata): string[] {
  const found = matchKnownTags(text, H28_COOKING_TAGS);
  if (metadata?.cookingMode && !found.includes(metadata.cookingMode)) {
    found.push(metadata.cookingMode);
  }
  return found;
}

export function parseRegionFromText(text: string): H28Region | undefined {
  const match = text.match(/地區屋苑\s+\S+\s+(香港島|港島|九龍|新界|離島)/);
  if (!match) return undefined;
  const raw = match[1];
  if (raw === "港島") return "香港島";
  return raw as H28Region;
}

export function extractH28FilterTags(
  text: string,
  metadata?: ListingMetadata,
  fields?: {
    orientation?: string | null;
    floorLevel?: string | null;
  }
): string[] {
  const combined = text.replace(/\s+/g, " ");

  const tags = new Set<string>([
    ...extractSchoolNetTags(combined, metadata),
    ...extractUniversityTags(combined, metadata),
    ...extractDeveloperTags(combined, metadata),
    ...extractKitchenTags(combined, metadata),
    ...extractCookingTags(combined, metadata),
    ...extractOrientationTag(combined, fields?.orientation),
    ...extractFloorTag(combined, fields?.floorLevel),
    ...extractListingTypeTags(combined),
    ...extractExtraTags(combined),
    ...matchKnownTags(combined, H28_VIEW_TAGS),
    ...matchKnownTags(combined, H28_CATEGORY_TAGS.filter((t) => t !== "住宅")),
    ...matchKnownTags(combined, H28_DECORATION_TAGS),
    ...matchKnownTags(combined, H28_PARKING_TAGS),
    ...matchKnownTags(combined, H28_FEATURE_TAGS),
  ]);

  // Ensure only known or school-net tags are kept
  return [...tags].filter(
    (tag) => KNOWN_TAG_SET.has(tag) || /\d+校網/.test(tag)
  );
}

export function mergeTags(...tagLists: (string[] | undefined)[]): string[] {
  const merged = new Set<string>();
  for (const list of tagLists) {
    for (const tag of list ?? []) {
      if (tag) merged.add(tag);
    }
  }
  return [...merged];
}
