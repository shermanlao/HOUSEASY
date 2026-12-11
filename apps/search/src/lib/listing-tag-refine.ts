import {
  H28_EXTRA_TAGS,
  H28_FLOOR_TAGS,
  H28_LISTING_TYPE_TAGS,
  H28_ORIENTATION_TAGS,
} from "@/lib/h28-filter-vocabulary";

/** Too common on list/detail pages to be useful filter chips. */
export const LOW_SIGNAL_FILTER_TAGS = new Set<string>([
  "住宅",
  "VR",
  "黃金置頂盤",
  "代理盤",
  ...H28_LISTING_TYPE_TAGS,
]);

const floorSet = new Set<string>(H28_FLOOR_TAGS);
const orientationSet = new Set<string>(H28_ORIENTATION_TAGS);
const extraSet = new Set<string>(H28_EXTRA_TAGS);

export function pickFloorTag(
  floorLevel: string | null | undefined,
  tags: string[]
): string | undefined {
  if (floorLevel) {
    const matched = H28_FLOOR_TAGS.find((f) => floorLevel.includes(f));
    if (matched) return matched;
  }
  return tags.find((t) => floorSet.has(t));
}

export function pickOrientationTag(
  orientation: string | null | undefined,
  tags: string[]
): string | undefined {
  if (orientation && orientationSet.has(orientation)) return orientation;
  return tags.find((t) => orientationSet.has(t));
}

/** Normalize scrape tags: one floor/orientation, drop low-signal noise. */
export function refineListingTags(input: {
  tags: string[];
  orientation?: string | null;
  floorLevel?: string | null;
}): string[] {
  const kept = new Set<string>();
  for (const tag of input.tags) {
    if (!tag) continue;
    if (LOW_SIGNAL_FILTER_TAGS.has(tag)) continue;
    if (floorSet.has(tag) || orientationSet.has(tag)) continue;
    if (tag === "VR" && extraSet.has("VR")) continue;
    kept.add(tag);
  }

  const floor = pickFloorTag(input.floorLevel, input.tags);
  if (floor) kept.add(floor);
  const orient = pickOrientationTag(input.orientation, input.tags);
  if (orient) kept.add(orient);

  return [...kept];
}

export function filterGroupsForUi<T extends { options: string[] }>(groups: T[]): T[] {
  return groups.map((group) => ({
    ...group,
    options: group.options.filter((opt) => !LOW_SIGNAL_FILTER_TAGS.has(opt)),
  }));
}