import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, after } from "node:test";
import { ensureProductionBuild } from "./built-tesseract-bundle.test";

const APP_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".."
);

const PORT = 37_371;
const START_TIMEOUT_MS = 90_000;
const POLL_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForSmoke(
  port: number,
  deadlineMs: number
): Promise<Response> {
  const deadline = Date.now() + deadlineMs;
  let lastError = "server not ready";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/internal/ocr-smoke`);
      if (res.status !== 404) return res;
      lastError = `HTTP ${res.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await sleep(POLL_MS);
  }
  throw new Error(`OCR smoke server not ready: ${lastError}`);
}

function stopChild(child: ChildProcess | null): Promise<void> {
  return new Promise((resolve) => {
    if (!child) {
      resolve();
      return;
    }
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
      }
    }, 500);
  });
}

describe("built next start OCR smoke", () => {
  let child: ChildProcess | null = null;

  after(async () => {
    await Promise.race([stopChild(child), sleep(3_000)]);
    child = null;
  });

  it(
    "loads name-card OCR against the production server bundle",
    { timeout: START_TIMEOUT_MS + 30_000 },
    async () => {
      ensureProductionBuild();

      const dbPath = path.join(APP_ROOT, "prisma", "ocr-smoke-built.db");
      execSync("npx prisma db push --skip-generate", {
        cwd: APP_ROOT,
        env: {
          ...process.env,
          DATABASE_URL: `file:${dbPath}`,
        },
        stdio: "pipe",
      });

      const nextCli = path.join(APP_ROOT, "node_modules", "next", "dist", "bin", "next");
      child = spawn(process.execPath, [nextCli, "start", "-p", String(PORT)], {
        cwd: APP_ROOT,
        env: {
          ...process.env,
          NODE_ENV: "production",
          OCR_SMOKE_ROUTE: "1",
          DATABASE_URL: `file:${dbPath}`,
          HOSTNAME: "127.0.0.1",
          SYNC_SCHEDULER_ENABLED: "false",
          SYNC_ON_DEV_START: "false",
        },
        stdio: ["ignore", "pipe", "pipe"],
      });

      const res = await waitForSmoke(PORT, START_TIMEOUT_MS);
      const raw = await res.text();
      assert.equal(
        res.status,
        200,
        `expected OCR smoke 200, got ${res.status}: ${raw}`
      );
      const body = JSON.parse(raw) as {
        ok?: boolean;
        whatsapp?: string | null;
        workerPath?: string;
      };
      assert.equal(body.ok, true);
      assert.ok(body.workerPath?.includes("node_modules"));
      assert.ok(
        body.whatsapp === null || /^\d{11,13}$/.test(body.whatsapp),
        `unexpected whatsapp: ${body.whatsapp}`
      );
    }
  );
});