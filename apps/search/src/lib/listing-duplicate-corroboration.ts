import type { DuplicateListingSlice } from "@/lib/listing-duplicate-key";
import { isWeakOrPlaceholderPrice } from "@/lib/listing-price";

export type DuplicateCorroborationSlice = DuplicateListingSlice & {
  address?: string | null;
  title?: string | null;
  price?: number | null;
  priceDisplay?: string | null;
};

/** Agent placeholder refs — no cross-estate merge; duplicate counts stay estate-scoped. */
export function isPlaceholderPropertyRefNo(ref: string): boolean {
  const t = ref.trim().toUpperCase();
  if (t === "123456" || t === "W123456") return true;
  if (/^W\d{5,7}$/.test(t)) return true;
  if (/^(\d)\1+$/.test(t) && t.length >= 4) return true;
  // Short zero-padded numerics (e.g. 003558), not longer ids like 02938686.
  if (/^\d+$/.test(t) && t.length <= 6 && t.startsWith("0")) return true;
  return false;
}

export function extractSaleableSqftFromTitle(
  title: string | null | undefined
): number | null {
  if (!title?.trim()) return null;
  const m =
    title.match(/實用[：:\s]*(\d{2,5})\s*呎/) ??
    title.match(/(\d{2,5})\s*呎\s*實用/) ??
    title.match(/實用面積[：:\s]*(\d{2,5})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Canonical traditional form for address comparison (simplified 号/东/晖 etc.). */
const ADDRESS_SIMPLIFIED_TO_TRADITIONAL: Record<string, string> = {
  号: "號",
  东: "東",
  晖: "暉",
  层: "層",
  楼: "樓",
  湾: "灣",
  园: "園",
  国: "國",
  台: "臺",
  里: "裡",
  庄: "莊",
  凯: "凱",
  汇: "匯",
  广: "廣",
  龙: "龍",
  马: "馬",
  门: "門",
  风: "風",
  维: "維",
  华: "華",
  云: "雲",
  宝: "寶",
  岛: "島",
  汉: "漢",
  万: "萬",
  护: "護",
  矿: "礦",
  浊: "濁",
  绳: "繩",
  艳: "豔",
};

export function normalizeAddressForCorroboration(raw: string): string {
  let s = raw;
  for (const [simp, trad] of Object.entries(ADDRESS_SIMPLIFIED_TO_TRADITIONAL)) {
    s = s.split(simp).join(trad);
  }
  return s;
}

function listingTitleAreaConsistentWithStored(
  listing: DuplicateCorroborationSlice
): boolean {
  const fromTitle = extractSaleableSqftFromTitle(listing.title ?? null);
  const stored = listing.saleableArea ?? listing.grossArea;
  if (!fromTitle || !stored || stored <= 0) return true;
  const rel = Math.abs(fromTitle - stored) / stored;
  return rel <= 0.12;
}

export function addressStreetKey(
  address: string | null | undefined
): string | null {
  if (!address?.trim()) return null;
  let s = normalizeAddressForCorroboration(address);
  s = s.replace(/\s+/g, "").trim();
  s = s.replace(/\([^)]*\)/g, "");
  const m = s.match(/^(.+?\d+號?)/);
  const core = (m?.[1] ?? s).slice(0, 48);
  return core || null;
}

function grossAreasCorroborate(
  a: DuplicateCorroborationSlice,
  b: DuplicateCorroborationSlice
): boolean {
  const ga = a.grossArea;
  const gb = b.grossArea;
  if (ga == null || gb == null || ga <= 0 || gb <= 0) return true;
  const rel = Math.abs(ga - gb) / Math.max(ga, gb);
  return rel <= 0.06;
}

function pricesCorroborate(
  a: DuplicateCorroborationSlice,
  b: DuplicateCorroborationSlice
): boolean {
  const weakA = isWeakOrPlaceholderPrice(
    a.type,
    a.price ?? null,
    a.priceDisplay ?? null
  );
  const weakB = isWeakOrPlaceholderPrice(
    b.type,
    b.price ?? null,
    b.priceDisplay ?? null
  );
  if (weakA || weakB) return true;
  const pa = a.price;
  const pb = b.price;
  if (pa == null || pb == null || pa <= 0 || pb <= 0) return true;
  const ratio = Math.max(pa, pb) / Math.min(pa, pb);
  return ratio <= 1.45;
}

/**
 * Same ref + stored area is not enough; reject obvious different units.
 */
export function listingsCorroborateSameUnit(
  a: DuplicateCorroborationSlice,
  b: DuplicateCorroborationSlice
): boolean {
  if (a.type !== b.type) return false;

  const refA = (a.propertyRefNo ?? a.metadata?.propertyRefNo)?.trim();
  const refB = (b.propertyRefNo ?? b.metadata?.propertyRefNo)?.trim();
  if (!refA || refA !== refB) return false;

  const areaA = a.saleableArea ?? a.grossArea;
  const areaB = b.saleableArea ?? b.grossArea;
  if (areaA == null || areaB == null || areaA !== areaB) return false;

  if (!listingTitleAreaConsistentWithStored(a)) return false;
  if (!listingTitleAreaConsistentWithStored(b)) return false;

  const addrA = addressStreetKey(a.address);
  const addrB = addressStreetKey(b.address);
  if (addrA && addrB && addrA !== addrB) return false;

  if (!grossAreasCorroborate(a, b)) return false;
  if (!pricesCorroborate(a, b)) return false;

  return true;
}

/** Union-find clusters: transitive corroboration, not newest-only. */
export function partitionByCorroboration<T extends DuplicateCorroborationSlice>(
  items: T[]
): T[][] {
  const n = items.length;
  if (n <= 1) return n ? [items] : [];

  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    let p = i;
    while (parent[p] !== p) {
      parent[p] = parent[parent[p]];
      p = parent[p];
    }
    return p;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (listingsCorroborateSameUnit(items[i], items[j])) unite(i, j);
    }
  }

  const byRoot = new Map<number, T[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const bucket = byRoot.get(r) ?? [];
    bucket.push(items[i]);
    byRoot.set(r, bucket);
  }
  return [...byRoot.values()];
}

export function corroborationClusterSize(
  anchor: DuplicateCorroborationSlice & { id?: string },
  members: Array<DuplicateCorroborationSlice & { id?: string }>
): number {
  if (members.length === 0) return 1;
  const anchorId = anchor.id;
  const idx = anchorId
    ? members.findIndex((m) => m.id === anchorId)
    : members.indexOf(anchor);
  const list = idx >= 0 ? members : [...members, anchor];
  const anchorItem = idx >= 0 ? list[idx]! : list[list.length - 1]!;
  for (const cluster of partitionByCorroboration(list)) {
    if (cluster.some((m) => m === anchorItem)) {
      return cluster.length;
    }
  }
  return 1;
}