import { existsSync } from "node:fs";
import nodeModule from "node:module";
import path from "node:path";

const TESSERACT_REL = path.join("node_modules", "tesseract.js");

type NodeModuleRuntime = typeof nodeModule.Module & {
  _nodeModulePaths: (from: string) => string[];
  _load: (
    request: string,
    parent: nodeModule.Module | undefined,
    isMain: boolean
  ) => unknown;
  _cache?: Record<string, unknown>;
};

const NodeRuntime = nodeModule.Module as NodeModuleRuntime;

let loaderParent: nodeModule.Module | null = null;

function cjsLoaderParent(): nodeModule.Module {
  if (!loaderParent) {
    const parent = new nodeModule.Module("houseasy-tesseract-cjs-loader");
    parent.filename = path.join(process.cwd(), "package.json");
    parent.paths = NodeRuntime._nodeModulePaths(process.cwd());
    loaderParent = parent;
  }
  return loaderParent;
}

/** Resolve a file under `node_modules/tesseract.js` (monorepo-aware). */
export function resolveTesseractPackageFile(...relSegments: string[]): string {
  const rel = path.join(TESSERACT_REL, ...relSegments);
  const candidates = [
    path.join(process.cwd(), rel),
    path.join(process.cwd(), "apps", "search", rel),
  ];
  let dir = process.cwd();
  for (let depth = 0; depth < 8; depth++) {
    candidates.push(path.join(dir, rel));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return path.join(process.cwd(), rel);
}

/**
 * Load tesseract CJS sources from disk at runtime.
 * Avoids createRequire / dynamic webpack require IDs (breaks under next build).
 */
export function invalidateTesseractCjsModule(...relSegments: string[]): void {
  const abs = resolveTesseractPackageFile(...relSegments);
  if (NodeRuntime._cache?.[abs]) {
    delete NodeRuntime._cache[abs];
  }
}

export function loadTesseractCjsModule(...relSegments: string[]): unknown {
  const abs = resolveTesseractPackageFile(...relSegments);
  invalidateTesseractCjsModule(...relSegments);
  return NodeRuntime._load(abs, cjsLoaderParent(), false);
}