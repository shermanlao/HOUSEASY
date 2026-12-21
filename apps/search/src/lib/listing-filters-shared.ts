import {
  H28_FILTER_GROUPS,
  H28_SORT_OPTIONS,
  type H28Sort,
} from "@/lib/h28-filter-vocabulary";
import { filterGroupsForUi } from "@/lib/listing-tag-refine";
import { UNKNOWN_DISTRICT } from "@/lib/district-inference";

const MIN_PAGE_SIZE = 1;
const MAX_PAGE_SIZE = 100;

export type AreaType = "saleable" | "gross";
export type FilterMode = "neutral" | "include" | "exclude";

export interface ListingFilters {
  type?: string;
  source?: string;
  region?: string;
  district?: string;
  estate?: string;
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  minPsf?: number;
  maxPsf?: number;
  psfAreaType?: AreaType;
  maxMtrWalk?: number;
  areaType?: AreaType;
  minArea?: number;
  maxArea?: number;
  rooms?: string[];
  orientation?: string;
  floor?: string;
  minAge?: number;
  maxAge?: number;
  minRooms?: number;
  maxRooms?: number;
  schoolNet?: string;
  includeTags?: string[];
  excludeTags?: string[];
  sort?: H28Sort;
  page?: number;
  pageSize?: number;
  /** Client applies exclusion via localStorage; server needs POST body when true. */
  hideViewed?: boolean;
}

function parseCsv(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseNumber(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? undefined : n;
}

export function parseListingSearchParams(
  params: Record<string, string | string[] | undefined> | URLSearchParams
): ListingFilters {
  const get = (key: string): string | undefined => {
    if (params instanceof URLSearchParams) return params.get(key) ?? undefined;
    const value = params[key];
    if (Array.isArray(value)) return value[0];
    return value;
  };

  const includeRaw = parseCsv(get("include"));
  const excludeRaw = parseCsv(get("exclude"));
  const excludeSet = new Set(excludeRaw);
  const includeTags = includeRaw.filter((t) => !excludeSet.has(t));

  const roomsRaw = parseCsv(get("rooms"));

  return {
    type: get("type"),
    source: get("source"),
    region: get("region"),
    district: get("district"),
    estate: get("estate"),
    q: get("q")?.trim() || undefined,
    minPrice: parseNumber(get("minPrice")),
    maxPrice: parseNumber(get("maxPrice")),
    minPsf: parseNumber(get("minPsf")),
    maxPsf: parseNumber(get("maxPsf")),
    psfAreaType: (get("psfAreaType") as AreaType) || "saleable",
    maxMtrWalk: parseNumber(get("maxMtrWalk")),
    areaType: (get("areaType") as AreaType) || "saleable",
    minArea: parseNumber(get("minArea")),
    maxArea: parseNumber(get("maxArea")),
    rooms: roomsRaw.length ? roomsRaw : undefined,
    orientation: get("orientation"),
    floor: get("floor"),
    minAge: parseNumber(get("minAge")),
    maxAge: parseNumber(get("maxAge")),
    minRooms: parseNumber(get("minRooms")),
    maxRooms: parseNumber(get("maxRooms")),
    schoolNet: get("schoolNet")?.trim() || undefined,
    includeTags: includeTags.length ? includeTags : undefined,
    excludeTags: excludeRaw.length ? excludeRaw : undefined,
    sort: (get("sort") as H28Sort) || "latest",
    page: Math.max(1, parseNumber(get("page")) ?? 1),
    pageSize: clampPageSize(parseNumber(get("pageSize")) ?? 12),
    hideViewed: get("hideViewed") === "1",
  };
}

function clampPageSize(size: number): number {
  if (Number.isNaN(size)) return 12;
  return Math.min(MAX_PAGE_SIZE, Math.max(MIN_PAGE_SIZE, size));
}

export function serializeListingSearchParams(
  filters: ListingFilters
): URLSearchParams {
  const params = new URLSearchParams();

  const set = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== "" && value !== null) {
      params.set(key, String(value));
    }
  };

  set("type", filters.type);
  set("source", filters.source);
  set("region", filters.region);
  set("district", filters.district);
  set("estate", filters.estate);
  set("q", filters.q);
  set("minPrice", filters.minPrice);
  set("maxPrice", filters.maxPrice);
  set("minPsf", filters.minPsf);
  set("maxPsf", filters.maxPsf);
  if (filters.psfAreaType && filters.psfAreaType !== "saleable") {
    set("psfAreaType", filters.psfAreaType);
  }
  set("maxMtrWalk", filters.maxMtrWalk);
  if (filters.areaType && filters.areaType !== "saleable") {
    set("areaType", filters.areaType);
  }
  set("minArea", filters.minArea);
  set("maxArea", filters.maxArea);
  if (filters.rooms?.length) set("rooms", filters.rooms.join(","));
  set("orientation", filters.orientation);
  set("floor", filters.floor);
  set("minAge", filters.minAge);
  set("maxAge", filters.maxAge);
  set("minRooms", filters.minRooms);
  set("maxRooms", filters.maxRooms);
  set("schoolNet", filters.schoolNet);
  if (filters.includeTags?.length) set("include", filters.includeTags.join(","));
  if (filters.excludeTags?.length) set("exclude", filters.excludeTags.join(","));
  if (filters.sort && filters.sort !== "latest") set("sort", filters.sort);
  if (filters.page && filters.page > 1) set("page", filters.page);
  if (filters.hideViewed) set("hideViewed", "1");

  return params;
}

/** Build `/listings?...` href for a single filter (or small set). */
export function buildListingFilterHref(
  filters: Pick<
    ListingFilters,
    | "type"
    | "source"
    | "region"
    | "district"
    | "estate"
    | "q"
    | "includeTags"
    | "excludeTags"
    | "orientation"
    | "floor"
  >
): string {
  const params = serializeListingSearchParams(filters);
  const query = params.toString();
  return query ? `/listings?${query}` : "/listings";
}

export function getFilterGroups() {
  return filterGroupsForUi(H28_FILTER_GROUPS);
}

export function hasAdvancedListingFilters(filters: ListingFilters): boolean {
  return Boolean(
    filters.source ||
      filters.minArea ||
      filters.maxArea ||
      filters.rooms?.length ||
      filters.orientation ||
      filters.floor ||
      filters.minAge ||
      filters.maxAge ||
      filters.schoolNet ||
      filters.includeTags?.length ||
      filters.excludeTags?.length ||
      filters.minRooms != null ||
      filters.maxRooms != null ||
      filters.minPsf != null ||
      filters.maxPsf != null ||
      filters.maxMtrWalk != null
  );
}

export function filterDistrictOptionsForUi(districts: string[]): string[] {
  return districts.filter((d) => d && d !== UNKNOWN_DISTRICT);
}

export function getSortOptions() {
  return H28_SORT_OPTIONS;
}

export function getTagMode(
  tag: string,
  includeTags: string[],
  excludeTags: string[]
): FilterMode {
  if (excludeTags.includes(tag)) return "exclude";
  if (includeTags.includes(tag)) return "include";
  return "neutral";
}

export function cycleTagMode(current: FilterMode): FilterMode {
  if (current === "neutral") return "include";
  if (current === "include") return "exclude";
  return "neutral";
}

function normStringArray(a: string[] | undefined): string[] {
  return a?.length ? [...a].sort() : [];
}

/** Compare filter shapes for draft vs URL (ignores page / pageSize). */
export function areListingFiltersEqual(
  a: ListingFilters,
  b: ListingFilters
): boolean {
  const norm = (f: ListingFilters) => ({
    type: f.type ?? "",
    source: f.source ?? "",
    region: f.region ?? "",
    district: f.district ?? "",
    estate: f.estate ?? "",
    q: f.q ?? "",
    minPrice: f.minPrice,
    maxPrice: f.maxPrice,
    minPsf: f.minPsf,
    maxPsf: f.maxPsf,
    psfAreaType: f.psfAreaType ?? "saleable",
    maxMtrWalk: f.maxMtrWalk,
    areaType: f.areaType ?? "saleable",
    minArea: f.minArea,
    maxArea: f.maxArea,
    rooms: normStringArray(f.rooms),
    orientation: f.orientation ?? "",
    floor: f.floor ?? "",
    minAge: f.minAge,
    maxAge: f.maxAge,
    minRooms: f.minRooms,
    maxRooms: f.maxRooms,
    schoolNet: f.schoolNet ?? "",
    includeTags: normStringArray(f.includeTags),
    excludeTags: normStringArray(f.excludeTags),
    sort: f.sort ?? "latest",
    hideViewed: Boolean(f.hideViewed),
  });

  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

export function emptyListingFilters(): ListingFilters {
  return { sort: "latest", areaType: "saleable" };
}

export function toggleTagInFilters(
  filters: ListingFilters,
  tag: string
): ListingFilters {
  const include = [...(filters.includeTags ?? [])];
  const exclude = [...(filters.excludeTags ?? [])];
  const mode = getTagMode(tag, include, exclude);
  const next = cycleTagMode(mode);

  const nextInclude = include.filter((t) => t !== tag);
  const nextExclude = exclude.filter((t) => t !== tag);

  if (next === "include") nextInclude.push(tag);
  if (next === "exclude") nextExclude.push(tag);

  return {
    ...filters,
    includeTags: nextInclude.length ? nextInclude : undefined,
    excludeTags: nextExclude.length ? nextExclude : undefined,
  };
}
