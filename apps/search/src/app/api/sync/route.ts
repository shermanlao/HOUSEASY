import { NextResponse } from "next/server";
import { isSearchAdminAuthorized } from "@/lib/admin-token";
import { runSourceSync, type SyncSource } from "@/lib/sync-runner";

export const maxDuration = 300;

const SOURCES: SyncSource[] = ["all", "h28", "squarefoot", "centanet"];

export async function POST(request: Request) {
  if (!process.env.SEARCH_ADMIN_TOKEN?.trim()) {
    return NextResponse.json(
      { success: false, error: "SEARCH_ADMIN_TOKEN is not configured" },
      { status: 503 }
    );
  }
  if (!isSearchAdminAuthorized(request)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let source: SyncSource = "all";
  try {
    const body = await request.json();
    if (body?.source && SOURCES.includes(body.source)) {
      source = body.source;
    }
  } catch {
    source = "all";
  }

  try {
    const result = await runSourceSync(source);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync failed";
    const status = message === "Sync already in progress" ? 409 : 500;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
