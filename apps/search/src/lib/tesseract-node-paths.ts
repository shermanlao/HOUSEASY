import { createRequire } from "node:module";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";

const nodeRequire = createRequire(import.meta.url);

let cachedWorkerPath: string | null | undefined;

/**
 * Absolute path to tesseract.js Node worker script under node_modules.
 * Next.js bundles tesseract without copying worker-script into `.next`, which breaks OCR
 * in `next start` unless the package stays external and/or workerPath is explicit.
 */
export function resolveTesseractNodeWorkerPath(): string | null {
  if (cachedWorkerPath !== undefined) return cachedWorkerPath;
  try {
    const pkgDir = path.dirname(nodeRequire.resolve("tesseract.js/package.json"));
    const workerPath = path.join(
      pkgDir,
      "src",
      "worker-script",
      "node",
      "index.js"
    );
    cachedWorkerPath = workerPath;
    return workerPath;
  } catch {
    cachedWorkerPath = null;
    return null;
  }
}

export async function assertTesseractNodeWorkerExists(): Promise<void> {
  const workerPath = resolveTesseractNodeWorkerPath();
  if (!workerPath) {
    throw new Error("tesseract.js package not found");
  }
  await access(workerPath, constants.R_OK);
}

/** Options passed to Tesseract.recognize / createWorker in Node. */
export function tesseractNodeWorkerOptions(): {
  workerPath: string;
  workerBlobURL: boolean;
} | Record<string, never> {
  const workerPath = resolveTesseractNodeWorkerPath();
  if (!workerPath) return {};
  return { workerPath, workerBlobURL: false };
}