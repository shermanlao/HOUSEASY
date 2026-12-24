import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import { getSyncMaxDurationMs } from "./sync-runner";
import { getActiveSyncAbortSignal } from "./sync-run-context";
import {
  isSyncInProgress,
  resetSyncInProgressForTests,
  resetSyncRunnerDepsForTests,
  runSourceSync,
  setSyncRunnerDepsForTests,
} from "./sync-runner";

afterEach(() => {
  resetSyncInProgressForTests();
  resetSyncRunnerDepsForTests();
});

describe("sync-runner in-process lock", () => {
  it("defaults to no whole-sync duration cap (long catch-up allowed)", () => {
    const prev = process.env.SYNC_MAX_DURATION_MS;
    delete process.env.SYNC_MAX_DURATION_MS;
    assert.equal(getSyncMaxDurationMs(), 0);
    if (prev !== undefined) process.env.SYNC_MAX_DURATION_MS = prev;
  });

  it("completes scheduled-style incremental run and releases the lock", async () => {
    setSyncRunnerDepsForTests({
      syncH28Listings: async () => 3,
      syncSquarefootListings: async () => 0,
      syncCentanetOpenData: async () => ({ transactions: 1, stocks: 2 }),
    });

    assert.equal(isSyncInProgress(), false);
    const result = await runSourceSync("all", "incremental");
    assert.equal(result.h28, 3);
    assert.equal(result.syncMode, "incremental");
    assert.equal(isSyncInProgress(), false);
  });

  it("holds the lock until an aborted sync body finishes (no overlapping writers)", async () => {
    const prev = process.env.SYNC_MAX_DURATION_MS;
    process.env.SYNC_MAX_DURATION_MS = "200";

    const events: string[] = [];

    setSyncRunnerDepsForTests({
      syncH28Listings: async () => {
        events.push("start-1");
        try {
          const signal = getActiveSyncAbortSignal();
          while (!signal?.aborted) {
            await new Promise((r) => setTimeout(r, 15));
          }
          throw signal?.reason ?? new Error("aborted");
        } finally {
          events.push("end-1");
        }
      },
    });

    const first = runSourceSync("h28", "incremental");
    const firstDone = assert.rejects(first, /listing sync timed out/);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(isSyncInProgress(), true);

    await assert.rejects(
      () => runSourceSync("h28", "incremental"),
      /Sync already in progress/
    );

    await firstDone;
    assert.deepEqual(events, ["start-1", "end-1"]);
    assert.equal(isSyncInProgress(), false);

    setSyncRunnerDepsForTests({
      syncH28Listings: async () => {
        events.push("start-2");
        const n = 1;
        events.push("end-2");
        return n;
      },
    });
    await runSourceSync("h28", "incremental");
    assert.deepEqual(events, ["start-1", "end-1", "start-2", "end-2"]);

    if (prev === undefined) delete process.env.SYNC_MAX_DURATION_MS;
    else process.env.SYNC_MAX_DURATION_MS = prev;
  });

  it("rejects a second run while the first is still in progress", async () => {
    let releaseH28!: () => void;
    const h28Gate = new Promise<number>((resolve) => {
      releaseH28 = () => resolve(1);
    });

    setSyncRunnerDepsForTests({
      syncH28Listings: () => h28Gate,
      syncSquarefootListings: async () => 0,
      syncCentanetOpenData: async () => ({ transactions: 0, stocks: 0 }),
    });

    const first = runSourceSync("all", "incremental");
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(isSyncInProgress(), true);

    await assert.rejects(
      () => runSourceSync("all", "incremental"),
      /Sync already in progress/
    );

    releaseH28();
    await first;
    assert.equal(isSyncInProgress(), false);
  });
});