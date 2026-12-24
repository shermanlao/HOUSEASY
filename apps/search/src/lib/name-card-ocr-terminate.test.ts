import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import {
  buildNameCardOcrVariants,
  setCreateWorkerForTests,
  setTesseractRecognizeForTests,
} from "./name-card-ocr";

const tinyJpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEABj8Cf//Z",
  "base64"
);

afterEach(() => {
  setTesseractRecognizeForTests(null);
  setCreateWorkerForTests(null);
});

describe("tesseract OCR worker cleanup", () => {
  it("terminates the worker when recognize never settles", async () => {
    const prevTimeout = process.env.TESSERACT_JS_OCR_TIMEOUT_MS;
    process.env.TESSERACT_JS_OCR_TIMEOUT_MS = "50";

    let terminateCalls = 0;
    setCreateWorkerForTests(async () => ({
      recognize: () => new Promise(() => {}),
      terminate: async () => {
        terminateCalls += 1;
      },
    }));

    const started = Date.now();
    await buildNameCardOcrVariants(tinyJpeg);
    assert.ok(Date.now() - started < 10_000);
    assert.ok(
      terminateCalls >= 1,
      `expected worker.terminate after OCR timeout, got ${terminateCalls}`
    );

    if (prevTimeout === undefined) delete process.env.TESSERACT_JS_OCR_TIMEOUT_MS;
    else process.env.TESSERACT_JS_OCR_TIMEOUT_MS = prevTimeout;
  });
});