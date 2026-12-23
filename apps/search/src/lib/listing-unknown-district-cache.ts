import fs from "node:fs/promises";
import path from "node:path";
import { UNKNOWN_DISTRICT, isUnknownDistrict } from "@/lib/district-inference";
import type { EstateDistrictIndex } from "@/lib/estate-district-index";
import { resolveEffectiveLocation } from "@/lib/listing-effective-location";
import { getEstateDistrictIndex } from "@/lib/listing-estate-index-cache";
import { parseListingTags } from "@/lib/listing-metadata";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import { prisma } from "@/lib/db";

const TTL_MS = 90_000;
const REFRESH_LEAD_MS = 15_000;
const DISK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const DISK_CACHE_PATH = path.join(
  process.cwd(),
  ".next/cache/houseasy-unknown-district-resolution.json"
);

type CacheEntry = {
  resolvedById: Map<string, string>;
  expiresAt: number;
};

type DiskCachePayload = {
  builtAt: number;
  entries: [string, string][];
};

let cache: CacheEntry | null = null;
let buildPromise: Promise<Map<string, string>> | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export function invalidateUnknownDistrictResolutionCache(): void {
  cache = null;
  buildPromise = null;
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
}

function scheduleBackgroundRefresh(): void {
  if (refreshTimer) return;
  const delay = Math.max(5_000, TTL_MS - REFRESH_LEAD_MS);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void ensureUnknownDistrictResolutionCache(true);
  }, delay);
}

async function tryLoadDiskCache(): Promise<Map<string, string> | null> {
  try {
    const raw = await fs.readFile(DISK_CACHE_PATH, "utf8");
    const data = JSON.parse(raw) as DiskCachePayload;
    if (!data.builtAt || !Array.isArray(data.entries)) return null;
    if (Date.now() - data.builtAt > DISK_MAX_AGE_MS) return null;
    return new Map(data.entries);
  } catch {
    return null;
  }
}

async function saveDiskCache(resolvedById: Map<string, string>): Promise<void> {
  try {
    await fs.mkdir(path.dirname(DISK_CACHE_PATH), { recursive: true });
    const payload: DiskCachePayload = {
      builtAt: Date.now(),
      entries: [...resolvedById.entries()],
    };
    await fs.writeFile(DISK_CACHE_PATH, JSON.stringify(payload));
  } catch {
    // Non-fatal — memory cache still works.
  }
}

async function ensureUnknownDistrictResolutionCache(
  forceRefresh = false
): Promise<Map<string, string>> {
  if (cache && !forceRefresh && cache.expiresAt > Date.now()) {
    return cache.resolvedById;
  }
  if (!forceRefresh && !cache) {
    const fromDisk = await tryLoadDiskCache();
    if (fromDisk && fromDisk.size > 0) {
      cache = { resolvedById: fromDisk, expiresAt: Date.now() + TTL_MS };
      scheduleBackgroundRefresh();
      return fromDisk;
    }
  }
  if (!buildPromise) {
    buildPromise = (async () => {
      const index = await getEstateDistrictIndex();
      const resolvedById = await buildCache(index);
      cache = { resolvedById, expiresAt: Date.now() + TTL_MS };
      buildPromise = null;
      scheduleBackgroundRefresh();
      void saveDiskCache(resolvedById);
      return resolvedById;
    })();
  }
  return buildPromise;
}

/** Build the unknown→district map at server startup so district filters stay fast. */
export async function warmupUnknownDistrictResolutionCache(): Promise<void> {
  await ensureUnknownDistrictResolutionCache(false);
}

async function buildCache(
  index: EstateDistrictIndex
): Promise<Map<string, string>> {
  const rows = await prisma.propertyListing.findMany({
    where: {
      AND: [publicListingScopeWhere(), { district: UNKNOWN_DISTRICT }],
    },
    select: {
      id: true,
      district: true,
      estate: true,
      title: true,
      description: true,
      address: true,
      tags: true,
      metadata: true,
    },
  });

  const resolvedById = new Map<string, string>();
  for (const row of rows) {
    const tags = parseListingTags(row.tags);
    let metadata: Record<string, unknown> = {};
    try {
      metadata = JSON.parse(row.metadata || "{}") as Record<string, unknown>;
    } catch {
      metadata = {};
    }
    const effective = resolveEffectiveLocation({
      district: row.district,
      estate: row.estate,
      title: row.title,
      description: row.description,
      address: row.address,
      metadata,
      tags,
      estateDistrictIndex: index,
    });
    resolvedById.set(row.id, effective.district);
  }
  return resolvedById;
}

export async function getUnknownDistrictResolutionCache(): Promise<{
  resolvedById: Map<string, string>;
  idsForDistrict: (district: string) => string[];
  isStillUnknown: (id: string) => boolean;
}> {
  const resolvedById = await ensureUnknownDistrictResolutionCache();

  return {
    resolvedById,
    idsForDistrict(district: string) {
      const ids: string[] = [];
      for (const [id, resolved] of resolvedById) {
        if (resolved === district) ids.push(id);
      }
      return ids;
    },
    isStillUnknown(id: string) {
      const resolved = resolvedById.get(id);
      return resolved == null || isUnknownDistrict(resolved);
    },
  };
}

if (process.env.NEXT_RUNTIME === "nodejs") {
  void ensureUnknownDistrictResolutionCache(false);
}