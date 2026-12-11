import { NextRequest, NextResponse } from "next/server";
import { parseListingSearchParams } from "@/lib/listing-filters-shared";
import { getListings } from "@/lib/queries";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const filters = parseListingSearchParams(params);
  const result = await getListings(filters);
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  let body: {
    filters?: Record<string, string | string[] | undefined>;
    viewed?: { listingIds?: string[]; duplicateKeys?: string[] };
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const filters = parseListingSearchParams(body.filters ?? {});
  const viewed = body.viewed;
  const result = await getListings(filters, {
    listingIds: viewed?.listingIds,
    duplicateKeys: viewed?.duplicateKeys,
  });
  return NextResponse.json(result);
}