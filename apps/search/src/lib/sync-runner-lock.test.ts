import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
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

  it("releases the lock when a source step exceeds SYNC_MAX_DURATION_MS", async () => {
    const prev = process.env.SYNC_MAX_DURATION_MS;
    process.env.SYNC_MAX_DURATION_MS = "40";

    setSyncRunnerDepsForTests({
      syncH28Listings: () => new Promise<number>(() => {}),
      syncSquarefootListings: async () => 0,
      syncCentanetOpenData: async () => ({ transactions: 0, stocks: 0 }),
    });

    await assert.rejects(
      () => runSourceSync("h28", "incremental"),
      /listing sync timed out/
    );
    assert.equal(isSyncInProgress(), false);

    setSyncRunnerDepsForTests({
      syncH28Listings: async () => 1,
    });
    const retry = await runSourceSync("h28", "incremental");
    assert.equal(retry.h28, 1);
    assert.equal(isSyncInProgress(), false);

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