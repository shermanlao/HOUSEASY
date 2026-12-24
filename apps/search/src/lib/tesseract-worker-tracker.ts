import type { Worker } from "node:worker_threads";
import { createRequire } from "node:module";

const nodeRequire = createRequire(import.meta.url);

type SpawnWorkerFn = (options: { workerPath: string }) => Worker;

interface TesseractWorkerNodeExports {
  spawnWorker: SpawnWorkerFn;
}

let workerNodeExports: TesseractWorkerNodeExports | null = null;
const allSpawnedWorkers = new Set<Worker>();

function getTesseractWorkerNodeExports(): TesseractWorkerNodeExports {
  if (!workerNodeExports) {
    const workerNodePath = nodeRequire.resolve(
      "tesseract.js/src/worker/node/index.js"
    );
    workerNodeExports = nodeRequire(workerNodePath) as TesseractWorkerNodeExports;
  }
  return workerNodeExports;
}

/**
 * While tesseract.js createWorker is in flight, track worker_threads Workers
 * spawned via tesseract's spawnWorker so we can terminate them if createWorker
 * never resolves (stuck load).
 */
export interface TesseractWorkerSpawnScope {
  readonly spawned: ReadonlySet<Worker>;
  restore(): void;
}

export function beginTesseractWorkerSpawnTracking(): TesseractWorkerSpawnScope {
  const spawned = new Set<Worker>();
  const workerNode = getTesseractWorkerNodeExports();
  const originalSpawnWorker = workerNode.spawnWorker;

  workerNode.spawnWorker = (options: { workerPath: string }) => {
    const worker = originalSpawnWorker(options);
    spawned.add(worker);
    allSpawnedWorkers.add(worker);
    worker.on("exit", () => {
      spawned.delete(worker);
      allSpawnedWorkers.delete(worker);
    });
    return worker;
  };

  return {
    spawned,
    restore() {
      workerNode.spawnWorker = originalSpawnWorker;
    },
  };
}

export async function terminateTrackedWorkers(
  workers: Iterable<Worker>
): Promise<void> {
  await Promise.all(
    [...workers].map((w) =>
      w.terminate().catch(() => {
        /* already dead */
      })
    )
  );
}

/** @internal Tests only */
export function resetTesseractWorkerNodeCacheForTests(): void {
  workerNodeExports = null;
}

const CREATE_WORKER_MODULE = "tesseract.js/src/createWorker.js";

export function invalidateTesseractCreateWorkerModuleCache(): void {
  try {
    const createWorkerPath = nodeRequire.resolve(CREATE_WORKER_MODULE);
    delete nodeRequire.cache[createWorkerPath];
  } catch {
    // optional in browser builds
  }
}

export type TesseractCreateWorkerFn = (
  langs?: string,
  oem?: number,
  options?: object
) => Promise<{
  recognize: (image: Buffer) => Promise<{ data: { text?: string } }>;
  terminate: () => Promise<unknown>;
}>;

/** Load createWorker after spawnWorker is patched so it binds the tracker wrapper. */
export function loadTesseractCreateWorker(): TesseractCreateWorkerFn {
  invalidateTesseractCreateWorkerModuleCache();
  return nodeRequire(CREATE_WORKER_MODULE) as TesseractCreateWorkerFn;
}

/** @internal Tests — terminate workers left alive after OCR timeout tests. */
export async function drainAllTesseractWorkersForTests(): Promise<void> {
  await terminateTrackedWorkers(allSpawnedWorkers);
}