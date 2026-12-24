import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  beginTesseractWorkerSpawnTracking,
  terminateTrackedWorkers,
} from "./tesseract-worker-tracker";

const require = createRequire(import.meta.url);
const STALL_WORKER = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fixtures",
  "tesseract-stall-worker.js"
);

describe("tesseract worker spawn tracking", () => {
  it("terminateTrackedWorkers ends workers spawned via tesseract spawnWorker", async () => {
    const scope = beginTesseractWorkerSpawnTracking();
    const { spawnWorker } = require(
      "tesseract.js/src/worker/node/index.js"
    ) as { spawnWorker: (o: { workerPath: string }) => import("node:worker_threads").Worker };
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