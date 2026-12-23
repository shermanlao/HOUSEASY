import { buildEstateDistrictIndex, type EstateDistrictIndex } from "@/lib/estate-district-index";
import { prisma } from "@/lib/db";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";

const TTL_MS = 90_000;

let cached: { index: EstateDistrictIndex; expiresAt: number } | null = null;

export function invalidateEstateDistrictIndexCache(): void {
  cached = null;
}

export async function getEstateDistrictIndex(): Promise<EstateDistrictIndex> {
  if (cached && cached.expiresAt > Date.now()) {
    return cached.index;
  }
  const rows = await prisma.propertyListing.findMany({
    where: publicListingScopeWhere(),
    select: { estate: true, district: true, metadata: true },
  });
  const index = buildEstateDistrictIndex(rows);
  cached = { index, expiresAt: Date.now() + TTL_MS };
  return index;
}