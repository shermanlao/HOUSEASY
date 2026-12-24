import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { describe, it } from "node:test";
import {
  assertTesseractNodeWorkerExists,
  resolveTesseractNodeWorkerPath,
  tesseractNodeWorkerOptions,
} from "./tesseract-node-paths";

describe("tesseract node worker paths", () => {
  it("points at node_modules worker-script (not .next)", async () => {
    const workerPath = resolveTesseractNodeWorkerPath();
    assert.ok(workerPath);
    assert.match(workerPath!, /node_modules[/\\]tesseract\.js[/\\]/);
    assert.match(workerPath!, /worker-script[/\\]node[/\\]index\.js$/);
    await access(workerPath!, constants.R_OK);
    await assertTesseractNodeWorkerExists();
  });

  it("returns explicit workerPath for recognize options", () => {
    const opts = tesseractNodeWorkerOptions();
    assert.ok("workerPath" in opts && opts.workerPath.length > 0);
    assert.equal(opts.workerBlobURL, false);
  });
});