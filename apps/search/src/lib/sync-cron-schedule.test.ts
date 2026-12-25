import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import cron from "node-cron";
import {
  DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS,
  getSyncCronMissedExecutionToleranceMs,
  getSyncCronTaskOptions,
  NODE_CRON_DEFAULT_MISSED_TOLERANCE_MS,
} from "./sync-cron-options";
import { planCronBeat } from "./sync-cron-beat";

function hourlyNext(slot: Date): Date {
  return new Date(slot.getTime() + 60 * 60 * 1000);
}

afterEach(() => {
  delete process.env.SYNC_CRON_MISSED_TOLERANCE_MS;
  cron.getTasks().forEach((task) => {
    void task.stop();
    void task.destroy();
  });
});

describe("sync-cron beat planning (node-cron 4.x semantics)", () => {
  it("runs on time when the heartbeat fires exactly at the slot", () => {
    const slot = new Date("2026-12-25T00:00:00.000Z");
    const plan = planCronBeat(slot, slot, NODE_CRON_DEFAULT_MISSED_TOLERANCE_MS, hourlyNext);
    assert.equal(plan.missed.length, 0);
    assert.deepEqual(plan.run, slot);
    assert.deepEqual(plan.next, hourlyNext(slot));
  });

  it("still runs when a few seconds late within tolerance", () => {
    const slot = new Date("2026-12-25T00:00:00.000Z");
    const now = new Date(slot.getTime() + 19_000);
    const plan = planCronBeat(slot, now, DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS, hourlyNext);
    assert.equal(plan.missed.length, 0);
    assert.deepEqual(plan.run, slot);
  });

  it("records a miss with node-cron default tolerance when ~19s late", () => {
    const slot = new Date("2026-12-25T00:00:00.000Z");
    const now = new Date(slot.getTime() + 19_000);
    const plan = planCronBeat(slot, now, NODE_CRON_DEFAULT_MISSED_TOLERANCE_MS, hourlyNext);
    assert.equal(plan.run, undefined);
    assert.equal(plan.missed.length, 1);
    assert.deepEqual(plan.missed[0], slot);
    assert.deepEqual(plan.next, hourlyNext(slot));
  });

  it("skips multiple consecutive late hours with default tolerance", () => {
    const h08 = new Date("2026-12-25T00:00:00.000Z");
    const h09 = hourlyNext(h08);
    const h10 = hourlyNext(h09);

    let expected = h08;
    for (const lateSeconds of [19, 5, 6]) {
      const now = new Date(expected.getTime() + lateSeconds * 1000);
      const plan = planCronBeat(
        expected,
        now,
        NODE_CRON_DEFAULT_MISSED_TOLERANCE_MS,
        hourlyNext
      );
      assert.equal(plan.run, undefined);
      assert.equal(plan.missed.length, 1);
      expected = plan.next;
    }
    assert.deepEqual(expected, hourlyNext(h10));
  });

  it("runs the slot when each hourly check is only slightly late with our tolerance", () => {
    let expected = new Date("2026-12-25T00:00:00.000Z");
    for (const lateSeconds of [19, 5, 6]) {
      const now = new Date(expected.getTime() + lateSeconds * 1000);
      const plan = planCronBeat(
        expected,
        now,
        DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS,
        hourlyNext
      );
      assert.equal(plan.missed.length, 0);
      assert.ok(plan.run);
      expected = plan.next;
    }
  });
});

describe("sync-cron options", () => {
  it("defaults to a tolerance above node-cron's 1s", () => {
    assert.ok(DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS > NODE_CRON_DEFAULT_MISSED_TOLERANCE_MS);
    assert.equal(getSyncCronMissedExecutionToleranceMs(), DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS);
  });

  it("honours SYNC_CRON_MISSED_TOLERANCE_MS", () => {
    process.env.SYNC_CRON_MISSED_TOLERANCE_MS = "45000";
    assert.equal(getSyncCronMissedExecutionToleranceMs(), 45_000);
    const opts = getSyncCronTaskOptions("Asia/Hong_Kong");
    assert.equal(opts.timezone, "Asia/Hong_Kong");
    assert.equal(opts.missedExecutionTolerance, 45_000);
  });
});

describe("sync-cron live schedule", () => {
  it("fires the task on a sub-minute schedule when registered with task options", async () => {
    const tolerance = DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS;
    let fired = 0;
    const task = cron.schedule(
      "*/15 * * * * *",
      () => {
        fired += 1;
      },
      { missedExecutionTolerance: tolerance }
    );

    await new Promise((r) => setTimeout(r, 18_000));
    void task.stop();
    void task.destroy();
    assert.ok(fired >= 1, `expected at least one run in 18s, got ${fired}`);
  });
});