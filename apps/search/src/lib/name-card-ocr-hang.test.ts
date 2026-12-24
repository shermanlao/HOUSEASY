import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import {
  buildNameCardOcrVariants,
  setTesseractRecognizeForTests,
} from "./name-card-ocr";

afterEach(() => {
  setTesseractRecognizeForTests(null);
});

describe("name-card OCR hang recovery", () => {
  it("does not block forever when tesseract.js never settles", async () => {
    const prevTimeout = process.env.TESSERACT_JS_OCR_TIMEOUT_MS;
    process.env.TESSERACT_JS_OCR_TIMEOUT_MS = "80";

    setTesseractRecognizeForTests(
      () => new Promise(() => {}) as ReturnType<TesseractRecognize>
    );

    const tinyJpeg = Buffer.from(
      "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGfAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAQUCf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQMBAT8Bf//EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQIBAT8Bf//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEABj8Cf//Z",
      "base64"
    );

    const started = Date.now();
    const variants = await buildNameCardOcrVariants(tinyJpeg);
    const elapsed = Date.now() - started;

    assert.ok(
      elapsed < 5_000,
      `expected OCR steps to time out quickly, took ${elapsed}ms`
    );
    assert.ok(variants.length >= 1);
    assert.equal(variants[0].id, "js-full");
    assert.equal(variants[0].text, "");

    if (prevTimeout === undefined) delete process.env.TESSERACT_JS_OCR_TIMEOUT_MS;
    else process.env.TESSERACT_JS_OCR_TIMEOUT_MS = prevTimeout;
  });
});

type TesseractRecognize = (
  image: Buffer,
  languages?: string,
  options?: object
) => Promise<{ data: { text?: string } }>;