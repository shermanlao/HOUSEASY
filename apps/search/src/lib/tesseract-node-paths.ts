import { accessSync } from "node:fs";
import { constants } from "node:fs";
import path from "node:path";

const WORKER_REL = path.join(
  "node_modules",
  "tesseract.js",
  "src",
  "worker-script",
  "node",
  "index.js"
);

let cachedWorkerPath: string | undefined;

function candidateWorkerPaths(): string[] {
  const explicit = process.env.TESSERACT_WORKER_PATH?.trim();
  if (explicit) return [explicit];

  const seen = new Set<string>();
  const add = (p: string) => {
    const normalized = path.normalize(p);
    if (!seen.has(normalized)) seen.add(normalized);
  };

  add(path.join(process.cwd(), WORKER_REL));
  add(path.join(process.cwd(), "apps", "search", WORKER_REL));

  let dir = process.cwd();
  for (let depth = 0; depth < 8; depth++) {
    add(path.join(dir, WORKER_REL));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return [...seen];
}

/**
 * Absolute path to tesseract.js Node worker script under node_modules.
 * Must not use createRequire(import.meta.url) — Next bundles that into a broken
 * `path.dirname(<moduleId>)` and OCR falls back to missing `.next/worker-script`.
 */
export function resolveTesseractNodeWorkerPath(): string {
  if (cachedWorkerPath) return cachedWorkerPath;

  for (const candidate of candidateWorkerPaths()) {
    try {
      accessSync(candidate, constants.R_OK);
      cachedWorkerPath = candidate;
      return candidate;
    } catch {
      // try next
    }
  }

  const fallback = path.join(process.cwd(), WORKER_REL);
  cachedWorkerPath = fallback;
  return fallback;
}

export function assertTesseractNodeWorkerExists(): void {
  const workerPath = resolveTesseractNodeWorkerPath();
  accessSync(workerPath, constants.R_OK);
}

/** Options passed to Tesseract.recognize / createWorker in Node. */
export function tesseractNodeWorkerOptions(): {
  workerPath: string;
  workerBlobURL: false;
} {
  return {
    workerPath: resolveTesseractNodeWorkerPath(),
    workerBlobURL: false,
  };
}

/** @internal Tests only */
export function resetTesseractWorkerPathCacheForTests(): void {
  cachedWorkerPath = undefined;
}