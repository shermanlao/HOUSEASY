/**
 * Mirrors node-cron@4.6.0 `planBeat` (_shared.js) so scheduled sync tolerance
 * can be unit-tested without running a live timer loop.
 */
export type CronBeatPlan = {
  missed: Date[];
  run?: Date;
  next: Date;
};

type GetNextMatch = (from: Date) => Date;

/**
 * Given an expected fire time and "now", decide whether to run, skip as missed, or wait.
 * Logic must stay aligned with node-cron 4.x Runner heartBeat / planBeat.
 */
export function planCronBeat(
  expected: Date,
  now: Date,
  toleranceMs: number,
  getNextMatch: GetNextMatch
): CronBeatPlan {
  const missed: Date[] = [];
  let slot = expected;
  while (true) {
    const nowMs = now.getTime();
    const slotMs = slot.getTime();
    if (nowMs < slotMs) {
      return { missed, next: slot };
    }
    const next = getNextMatch(slot);
    if (next.getTime() <= slotMs) {
      return { missed, next: getNextMatch(now) };
    }
    const gap = next.getTime() - slotMs;
    const lateBy = nowMs - slotMs;
    if (lateBy <= toleranceMs && lateBy < gap) {
      return { missed, run: slot, next };
    }
    missed.push(slot);
    slot = next;
  }
}