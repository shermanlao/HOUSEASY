import { UNKNOWN_DISTRICT, isUnknownDistrict } from "@/lib/district-inference";
import type { EstateDistrictIndex } from "@/lib/estate-district-index";
import { resolveEffectiveLocation } from "@/lib/listing-effective-location";
import { getEstateDistrictIndex } from "@/lib/listing-estate-index-cache";
import { parseListingTags } from "@/lib/listing-metadata";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import { prisma } from "@/lib/db";

const TTL_MS = 90_000;

type CacheEntry = {
  resolvedById: Map<string, string>;
  expiresAt: number;
};

let cache: CacheEntry | null = null;

export function invalidateUnknownDistrictResolutionCache(): void {
  cache = null;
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
  const index = await getEstateDistrictIndex();
  if (!cache || cache.expiresAt < Date.now()) {
    const resolvedById = await buildCache(index);
    cache = { resolvedById, expiresAt: Date.now() + TTL_MS };
  }
  const resolvedById = cache.resolvedById;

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