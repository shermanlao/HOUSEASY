import type { Worker } from "node:worker_threads";
import {
  invalidateTesseractCjsModule,
  loadTesseractCjsModule,
} from "@/lib/tesseract-cjs-loader";

type SpawnWorkerFn = (options: { workerPath: string }) => Worker;

interface TesseractWorkerNodeExports {
  spawnWorker: SpawnWorkerFn;
}

let workerNodeExports: TesseractWorkerNodeExports | null = null;
const allSpawnedWorkers = new Set<Worker>();

function getTesseractWorkerNodeExports(): TesseractWorkerNodeExports {
  if (!workerNodeExports) {
    workerNodeExports = loadTesseractCjsModule(
      "src",
      "worker",
      "node",
      "index.js"
    ) as TesseractWorkerNodeExports;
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

/** @internal Tests — spawnWorker after `beginTesseractWorkerSpawnTracking` patches it. */
export function getTesseractSpawnWorkerForTests(): SpawnWorkerFn {
  return getTesseractWorkerNodeExports().spawnWorker;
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

export type TesseractCreateWorkerFn = (
  langs?: string,
  oem?: number,
  options?: object
) => Promise<{
  recognize: (image: Buffer) => Promise<{ data: { text?: string } }>;
  terminate: () => Promise<unknown>;
}>;

export function invalidateTesseractCreateWorkerModuleCache(): void {
  invalidateTesseractCjsModule("src", "createWorker.js");
}

/** Load createWorker after spawnWorker is patched so it binds the tracker wrapper. */
export function loadTesseractCreateWorker(): TesseractCreateWorkerFn {
  invalidateTesseractCreateWorkerModuleCache();
  return loadTesseractCjsModule("src", "createWorker.js") as TesseractCreateWorkerFn;
}

function waitForWorkerExit(worker: Worker, timeoutMs = 3_000): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    worker.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** @internal Tests — terminate workers left alive after OCR timeout tests. */
export async function drainAllTesseractWorkersForTests(): Promise<void> {
  const workers = [...allSpawnedWorkers];
  allSpawnedWorkers.clear();
  await Promise.all(
    workers.map(async (w) => {
      try {
        await w.terminate();
      } catch {
        /* already dead */
      }
      await waitForWorkerExit(w);
    })
  );
  workerNodeExports = null;
}