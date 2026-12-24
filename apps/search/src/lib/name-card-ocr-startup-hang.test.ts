import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, afterEach } from "node:test";
import {
  buildNameCardOcrVariants,
  setCreateWorkerForTests,
  setTesseractRecognizeForTests,
} from "./name-card-ocr";
import { resetTesseractWorkerPathCacheForTests } from "./tesseract-node-paths";
import { drainAllTesseractWorkersForTests } from "./tesseract-worker-tracker";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STALL_WORKER = path.join(
  __dirname,
  "fixtures",
  "tesseract-stall-worker.js"
);

const tinyJpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEABj8Cf//Z",
  "base64"
);

afterEach(async () => {
  setTesseractRecognizeForTests(null);
  setCreateWorkerForTests(null);
  delete process.env.TESSERACT_WORKER_PATH;
  delete process.env.TESSERACT_JS_OCR_TIMEOUT_MS;
  resetTesseractWorkerPathCacheForTests();
  await drainAllTesseractWorkersForTests();
});

describe("tesseract OCR startup hang", () => {
  it("terminates worker threads when createWorker never resolves (stalled load)", async () => {
    process.env.TESSERACT_WORKER_PATH = STALL_WORKER;
    process.env.TESSERACT_JS_OCR_TIMEOUT_MS = "120";
    resetTesseractWorkerPathCacheForTests();

    const started = Date.now();
    await buildNameCardOcrVariants(tinyJpeg);
    const firstElapsed = Date.now() - started;
    assert.ok(firstElapsed < 15_000, `first OCR pass took ${firstElapsed}ms`);

    const secondStarted = Date.now();
    await buildNameCardOcrVariants(tinyJpeg);
    const secondElapsed = Date.now() - secondStarted;
    assert.ok(
      secondElapsed < 15_000,
      `worker threads leaked — second pass took ${secondElapsed}ms`
    );
  });

  it("terminates tracked workers when createWorker override never settles", async () => {
    process.env.TESSERACT_JS_OCR_TIMEOUT_MS = "80";

    setCreateWorkerForTests((_langs, _oem, opts) => {
      const workerPath =
        opts &&
        typeof opts === "object" &&
        "workerPath" in opts &&
        typeof (opts as { workerPath?: string }).workerPath === "string"
          ? (opts as { workerPath: string }).workerPath
          : STALL_WORKER;
      const { spawnWorker } = require(
        "tesseract.js/src/worker/node/index.js"
      ) as { spawnWorker: (o: { workerPath: string }) => unknown };
      spawnWorker({ workerPath });
      return new Promise(() => {});
    });

    await buildNameCardOcrVariants(tinyJpeg);
    await buildNameCardOcrVariants(tinyJpeg);
  });
});