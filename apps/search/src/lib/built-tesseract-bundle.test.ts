import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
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

/** Webpack-style module id passed to path.dirname — breaks worker resolution. */
const BROKEN_BUNDLE_WORKER_RESOLVER =
  /dirname\(\d+\)[\s\S]{0,120}worker-script[\s\S]{0,40}index\.js/;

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
    if (!existsSync(CHUNKS_DIR)) {
      execSync("npm run build", { cwd: APP_ROOT, stdio: "pipe" });
    }
    assert.ok(existsSync(CHUNKS_DIR), ".next/server/chunks missing after build");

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
});