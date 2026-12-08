import { NextRequest, NextResponse } from "next/server";
import { parseListingSearchParams } from "@/lib/listing-filters-shared";
import { getListings } from "@/lib/queries";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const filters = parseListingSearchParams(params);
  const result = await getListings(filters);
  return NextResponse.json(result);
}
