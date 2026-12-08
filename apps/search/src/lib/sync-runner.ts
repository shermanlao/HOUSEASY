import { prisma } from "@/lib/db";
import { logSync } from "@/lib/sync-progress";
import { syncCentanetOpenData } from "@/sync/centanet-opendata";
import { syncH28Listings } from "@/sync/h28";
import { syncSquarefootListings } from "@/sync/squarefoot";
import { getSyncStatus, isSyncNeeded } from "@/lib/sync-policy";
import type { SyncFetchMode } from "@/lib/sync-mode";

export interface SyncResult {
  h28: number;
  squarefoot: number;
  centanet: { transactions: number; stocks: number };
  completedAt: string;
  skipped?: boolean;
  cacheReason?: string;
  source?: string;
  syncMode?: SyncFetchMode;
  warnings?: string[];
}

export type SyncSource = "all" | "h28" | "squarefoot" | "centanet";

let isSyncing = false;

export function isSyncInProgress(): boolean {
  return isSyncing;
}

export async function runSourceSync(
  source: SyncSource = "all",
  mode: SyncFetchMode = "full"
): Promise<SyncResult> {
  if (isSyncing) {
    throw new Error("Sync already in progress");
  }

  isSyncing = true;
  const startedAt = Date.now();
  const modeLabel = mode === "incremental" ? "incremental" : "full";
  try {
    if (source === "h28") {
      logSync("all", `28Hse listings (${modeLabel})...`);
      const h28 = await syncH28Listings(mode);
      return {
        h28,
        squarefoot: 0,
        centanet: { transactions: 0, stocks: 0 },
        completedAt: new Date().toISOString(),
        source,
        syncMode: mode,
      };
    }
    if (source === "squarefoot") {
      logSync("all", `Squarefoot listings (${modeLabel})...`);
      const squarefoot = await syncSquarefootListings(mode);
      return {
        h28: 0,
        squarefoot,
        centanet: { transactions: 0, stocks: 0 },
        completedAt: new Date().toISOString(),
        source,
        syncMode: mode,
      };
    }
    if (source === "centanet") {
      logSync("all", "Centaline open data...");
      const centanet = await syncCentanetOpenData();
      return {
        h28: 0,
        squarefoot: 0,
        centanet,
        completedAt: new Date().toISOString(),
        source,
      };
    }

    logSync(
      "all",
      `1/3 — 28Hse listings (${modeLabel}: list pages + detail for new/stale)...`
    );
    const h28 = await syncH28Listings(mode);

    logSync("all", `2/3 — Squarefoot listings (28Hse done: ${h28})...`);
    const warnings: string[] = [];
    let squarefoot = 0;
    try {
      squarefoot = await syncSquarefootListings(mode);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Squarefoot sync failed";
      logSync("all", `Squarefoot skipped — ${message}`);
      warnings.push(message);
    }

    logSync("all", `3/3 — Centaline open data (Squarefoot done: ${squarefoot})...`);
    const centanet = await syncCentanetOpenData();

    logSync("all", `All sources complete in ${Math.round((Date.now() - startedAt) / 1000)}s`);

    return {
      h28,
      squarefoot,
      centanet,
      completedAt: new Date().toISOString(),
      source: "all",
      syncMode: mode,
      ...(warnings.length ? { warnings } : {}),
    };
  } finally {
    isSyncing = false;
  }
}

export async function runAllSyncs(): Promise<SyncResult> {
  return runSourceSync("all");
}

/**
 * Fetch from external sources only when local DB data is stale or empty.
 * All scraped data is upserted into SQLite via Prisma (PropertyListing, etc.).
 * The app always reads listings from the database — never from 28Hse on page load.
 */
export async function runAllSyncsIfStale(): Promise<SyncResult> {
  const status = await getSyncStatus();

  if (!(await isSyncNeeded())) {
    console.log(
      `[sync] Using cached database (${status.listingCount} listings) — ${status.reason}`
    );
    return {
      h28: 0,
      squarefoot: 0,
      centanet: { transactions: 0, stocks: 0 },
      completedAt: new Date().toISOString(),
      skipped: true,
      cacheReason: status.reason,
    };
  }

  console.log(
    `[sync] Local cache stale — incremental fetch (${status.reason})`
  );
  return runSourceSync("all", "incremental");
}

/** Quick check: app serves data from DB only. */
export async function getCachedListingCount(): Promise<number> {
  return prisma.propertyListing.count();
}
