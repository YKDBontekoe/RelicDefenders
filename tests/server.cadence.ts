import { setTimeout as wait } from 'node:timers/promises';
import { Room } from '@colyseus/core';
import { HZ } from '../packages/sim/move';
import { startFixedSteps } from '../apps/server/timestep';

// Two independent empty loops sharing one event loop, with no listener,
// simulation, browser, credentials or network. Run explicitly, outside CI.
const legacy = new Room();
const before: number[] = [];
const after: number[] = [];
let dropped = 0;
const seconds = 60;
legacy.setFixedTimestep(() => before.push(performance.now()), HZ);
const stop = startFixedSteps(
  () => after.push(performance.now()),
  (count) => (dropped += count),
);
try {
  await wait(seconds * 1000);
} finally {
  stop();
  legacy.setTimestep();
}

function distribution(stamps: number[], rate: number) {
  const gaps = stamps
    .slice(1)
    .map((v, i) => v - stamps[i])
    .sort((a, b) => a - b);
  const q = (fraction: number) => Number(gaps[Math.ceil(gaps.length * fraction) - 1].toFixed(3));
  return {
    count: stamps.length,
    min: Number(gaps[0].toFixed(3)),
    p50: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    max: q(1),
    short: gaps.filter((ms) => ms < 500 / rate).length,
    long: gaps.filter((ms) => ms > 1500 / rate).length,
  };
}
const cadence = (stamps: number[]) => ({
  step: distribution(stamps, HZ),
  patch: distribution(
    stamps.filter((_, n) => n % 2 === 0),
    HZ / 2,
  ),
});
console.log({ node: process.version, seconds, before: cadence(before), after: cadence(after), dropped });
