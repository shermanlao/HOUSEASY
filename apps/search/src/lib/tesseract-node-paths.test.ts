import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  assertTesseractNodeWorkerExists,
  resolveTesseractNodeWorkerPath,
  resetTesseractWorkerPathCacheForTests,
  tesseractNodeWorkerOptions,
} from "./tesseract-node-paths";

describe("tesseract node worker paths", () => {
  it("points at node_modules worker-script (not .next)", async () => {
    resetTesseractWorkerPathCacheForTests();
    const workerPath = resolveTesseractNodeWorkerPath();
    assert.match(workerPath, /node_modules[/\\]tesseract\.js[/\\]/);
    assert.match(workerPath, /worker-script[/\\]node[/\\]index\.js$/);
    assert.doesNotMatch(workerPath, /\.next[/\\]/);
    await access(workerPath, constants.R_OK);
    assertTesseractNodeWorkerExists();
  });

  it("always returns explicit workerPath for recognize options", () => {
    resetTesseractWorkerPathCacheForTests();
    const opts = tesseractNodeWorkerOptions();
    assert.ok(opts.workerPath.length > 0);
    assert.equal(opts.workerBlobURL, false);
    assert.match(opts.workerPath, /tesseract\.js/);
  });

  it("honours TESSERACT_WORKER_PATH", () => {
    const expected = path.join(process.cwd(), "node_modules", "tesseract.js");
    const prev = process.env.TESSERACT_WORKER_PATH;
    process.env.TESSERACT_WORKER_PATH = path.join(
      expected,
      "src",
      "worker-script",
      "node",
      "index.js"
    );
    resetTesseractWorkerPathCacheForTests();
    assert.equal(
      resolveTesseractNodeWorkerPath(),
      process.env.TESSERACT_WORKER_PATH
    );
    if (prev === undefined) delete process.env.TESSERACT_WORKER_PATH;
    else process.env.TESSERACT_WORKER_PATH = prev;
    resetTesseractWorkerPathCacheForTests();
  });
});