import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, it } from "node:test";
import { invalidateTesseractCjsModule } from "./tesseract-cjs-loader";
import {
  beginTesseractWorkerSpawnTracking,
  drainAllTesseractWorkersForTests,
  getTesseractSpawnWorkerForTests,
  terminateTrackedWorkers,
} from "./tesseract-worker-tracker";

const STALL_WORKER = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "tesseract-stall-worker.js"
);

describe("tesseract worker spawn tracking", () => {
  it("terminateTrackedWorkers ends workers spawned via tesseract spawnWorker", async () => {
    const scope = beginTesseractWorkerSpawnTracking();
    const spawnWorker = getTesseractSpawnWorkerForTests();
    try {
      spawnWorker({ workerPath: STALL_WORKER });
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(scope.spawned.size, 1);
      await terminateTrackedWorkers(scope.spawned);
      await new Promise((r) => setTimeout(r, 50));
      assert.equal(scope.spawned.size, 0);
    } finally {
      await terminateTrackedWorkers(scope.spawned);
      scope.restore();
    }
  });
});

after(async () => {
  invalidateTesseractCjsModule("src", "worker", "node", "index.js");
  invalidateTesseractCjsModule("src", "createWorker.js");
  await drainAllTesseractWorkersForTests();
});