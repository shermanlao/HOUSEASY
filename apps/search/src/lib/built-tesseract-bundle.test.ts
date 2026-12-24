import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const APP_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".."
);
const CHUNKS_DIR = path.join(APP_ROOT, ".next", "server", "chunks");
const BUILD_ID_FILE = path.join(APP_ROOT, ".next", "BUILD_ID");

/** Sources that must be reflected in the server bundle / OCR runtime. */
const BUNDLE_FRESHNESS_SOURCES = [
  path.join(APP_ROOT, "next.config.ts"),
  path.join(APP_ROOT, "src", "lib", "tesseract-node-paths.ts"),
  path.join(APP_ROOT, "src", "lib", "tesseract-cjs-loader.ts"),
  path.join(APP_ROOT, "src", "lib", "tesseract-worker-tracker.ts"),
  path.join(APP_ROOT, "src", "lib", "name-card-ocr.ts"),
  path.join(APP_ROOT, "src", "app", "api", "internal", "ocr-smoke", "route.ts"),
];

/** Webpack-style module id passed to path.dirname — breaks worker resolution. */
const BROKEN_BUNDLE_WORKER_RESOLVER =
  /dirname\(\d+\)[\s\S]{0,120}worker-script[\s\S]{0,40}index\.js/;

function bundleArtifactsStale(): boolean {
  if (!existsSync(CHUNKS_DIR) || !existsSync(BUILD_ID_FILE)) {
    return true;
  }
  const buildMtime = statSync(BUILD_ID_FILE).mtimeMs;
  return BUNDLE_FRESHNESS_SOURCES.some((source) => {
    if (!existsSync(source)) return true;
    return statSync(source).mtimeMs > buildMtime;
  });
}

export function ensureProductionBuild(): void {
  if (bundleArtifactsStale()) {
    execSync("npm run build", { cwd: APP_ROOT, stdio: "pipe" });
  }
  assert.ok(
    existsSync(CHUNKS_DIR) && existsSync(BUILD_ID_FILE),
    ".next production build missing after ensureProductionBuild"
  );
  assert.ok(
    !bundleArtifactsStale(),
    "build artifacts are still older than OCR sources — rebuild failed or skewed mtimes"
  );
}

async function readChunkSources(): Promise<{ file: string; text: string }[]> {
  const names = await readdir(CHUNKS_DIR);
  const jsFiles = names.filter((n) => n.endsWith(".js"));
  return Promise.all(
    jsFiles.map(async (file) => ({
      file,
      text: await readFile(path.join(CHUNKS_DIR, file), "utf8"),
    }))
  );
}

describe("built Next server bundle (tesseract worker path)", () => {
  it("does not resolve worker via webpack module id; uses node_modules path", async () => {
    ensureProductionBuild();

    const chunks = await readChunkSources();
    const tesseractChunks = chunks.filter((c) =>
      c.text.includes("worker-script")
    );
    assert.ok(
      tesseractChunks.length > 0,
      "expected at least one server chunk referencing worker-script after build"
    );

    for (const chunk of tesseractChunks) {
      assert.ok(
        !BROKEN_BUNDLE_WORKER_RESOLVER.test(chunk.text),
        `chunk ${chunk.file} still resolves tesseract worker via webpack module id`
      );
      assert.ok(
        chunk.text.includes("node_modules") && chunk.text.includes("tesseract.js"),
        `chunk ${chunk.file} should embed node_modules/tesseract.js worker resolution`
      );
    }
  });

  it("loads tesseract CJS via Module._load (no createRequire stub)", async () => {
    ensureProductionBuild();
    const chunks = await readChunkSources();
    const ocrRuntimeChunks = chunks.filter(
      (c) =>
        c.text.includes("_load") &&
        c.text.includes("tesseract.js") &&
        c.text.includes("worker-script")
    );
    assert.ok(
      ocrRuntimeChunks.length > 0,
      "expected OCR runtime chunk with Module._load and tesseract paths"
    );

    for (const chunk of ocrRuntimeChunks) {
      assert.ok(
        !/createRequire\(import\.meta\.url\)/.test(chunk.text),
        `chunk ${chunk.file} still embeds createRequire(import.meta.url)`
      );
      assert.ok(
        !/tesseract\.js\/src\/worker\/node\/index\.js/.test(chunk.text),
        `chunk ${chunk.file} still webpack-requires tesseract spawnWorker by package subpath`
      );
    }
  });
});