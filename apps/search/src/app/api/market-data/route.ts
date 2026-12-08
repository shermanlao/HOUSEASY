import { NextResponse } from "next/server";
import { getMarketStats } from "@/lib/queries";

export async function GET() {
  const stats = await getMarketStats();
  return NextResponse.json(stats);
}
