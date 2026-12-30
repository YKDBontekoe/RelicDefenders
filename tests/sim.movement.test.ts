import assert from 'node:assert/strict';
import test from 'node:test';
import { layout } from '../packages/content/layout';
import { bodyAt, bodyOf, handling, move } from '../packages/sim/move';
import type { Body, Input } from '../packages/sim/types';

// An empty field, so only the handling decides how far a hero travels.
const field = {
  ...layout(0),
  ...{ solids: [], cutouts: [], water: [], objectives: [], targets: [], npcs: [], pads: [] },
  ...{ switches: [], secrets: [], bounds: 500 },
};
const run = { z: 1, sprint: true };
function hero() {
  const b = bodyAt({ x: 0, y: 0, z: 0 });
  let seq = 0;
  const step = (input: Partial<Input> = {}, ticks = 1) => {
    for (let i = 0; i < ticks; i++) move(b, { seq: ++seq, x: 0, z: 0, yaw: 0, pitch: 0, ...input }, field);
    return Math.hypot(b.vx, b.vz);
  };
  return { b, step };
}
/** Spend both jumps and stop the given number of ticks before touching down. */
function falling(ticks: number) {
  const { b, step } = hero();
  step({ jump: true });
  step({}, 3);
  step({ jump: true });
  const probe: Body = bodyOf(b);
  let left = 0;
  for (; !probe.grounded; left++) move(probe, { seq: 0, x: 0, z: 0, yaw: 0, pitch: 0 }, field);
  step({}, left - ticks);
  assert.ok(!b.grounded && b.jumps === 2);
  return { b, step };
}

void test('a sprint coasts to a stop within a third of a second, but aiming and reversing stay firm', () => {
  const coast = hero();
  coast.step(run, 20);
  const from = coast.b.z;
  assert.ok(coast.step() > 5);
  assert.ok(coast.step({}, 9) < 0.1);
  assert.ok(coast.b.z - from < 0.5);

  const aim = hero();
  aim.step(run, 20);
  assert.ok(aim.step({ aim: true }, 2) < 1.1);

  const turn = hero();
  turn.step(run, 20);
  turn.step({ z: -1, sprint: true }, 2);
  assert.ok(turn.b.vz < -7);
});

void test('a slide turns towards the stick without gaining speed', () => {
  const { b, step } = hero();
  step(run, 20);
  let speed = step({ ...run, slide: true });
  for (let i = 0; i < 12; i++) {
    const next = step({ x: 1 });
    assert.ok(next < speed);
    speed = next;
  }
  assert.ok(b.vx > 5 && b.vz > 0);
});

/** Slide along a long 1 in 4 slope that ends on flat ground, and record each tick. */
function slope(direction: 1 | -1, stick = true) {
  const hill = {
    ...{ x: 0, z: 0, y: 0, w: 20, d: 60, h: 15, kind: 'ramp' as const, approach: 'slope' as const },
    grade:
      direction > 0 ? { axis: 'z' as const, low: 15, high: 0 } : { axis: 'z' as const, low: 0, high: 15 },
  };
  const scene = { ...field, solids: [hill] };
  const b = bodyAt({ x: 0, y: direction > 0 ? 14 : 1, z: -26 });
  const input = { x: 0, z: 1, yaw: 0, pitch: 0, sprint: true };
  for (let seq = 1; seq < 10; seq++) move(b, { ...input, seq }, scene);
  const rows: { speed: number; sliding: boolean; y: number }[] = [];
  for (let seq = 10; seq < 150; seq++) {
    const held = stick || seq < 12 ? input : { ...input, z: 0 };
    move(b, { ...held, seq, slide: seq === 10 }, scene);
    rows.push({ speed: Math.hypot(b.vx, b.vz), sliding: b.slideTicks > 0, y: b.y });
  }
  return rows;
}

void test('a slide builds speed downhill, lasts to the bottom and fades uphill', () => {
  const down = slope(1);
  const top = Math.max(...down.map((r) => r.speed));
  assert.ok(top > 15 && top <= handling.slopeFast, `reached ${top} m/s`);
  const bottom = down.findIndex((r) => r.y === 0);
  assert.ok(bottom > handling.slideTicks * 2);
  assert.ok(down.slice(0, bottom).every((r) => r.sliding));
  assert.ok(down.slice(bottom + handling.slopeTicks).every((r) => !r.sliding && r.speed < 14));

  const flat = handling.slideSpeed * handling.slideKeep ** handling.slideTicks;
  const up = slope(-1);
  const end = up.findIndex((r) => !r.sliding);
  assert.equal(end, handling.slideTicks);
  assert.ok(up[end - 1].speed < flat && up[end - 1].speed > 5);
  assert.ok(up.at(-1)!.speed > 9.5, 'a sprint uphill is not slowed');

  const released = slope(1, false).findIndex((r) => !r.sliding);
  assert.ok(released <= handling.slideTicks + 1, 'letting go of the stick ends the slide');
});

void test('a jump keeps its height and falls faster than it rises', () => {
  const { b, step } = hero();
  step({ jump: true });
  let top = 0,
    peak = 0,
    ticks = 1;
  for (; !b.grounded; ticks++) {
    if (b.y > top) {
      top = b.y;
      peak = ticks;
    }
    step();
  }
  assert.ok(Math.abs(top - 2.08) < 0.01, `rose ${top} m`);
  assert.ok(ticks - peak < peak + 1, `${peak} up, ${ticks - peak} down`);
});

void test('a slide jump outruns a sprint jump, and chaining moves cannot build speed without limit', () => {
  const leap = (slide: boolean) => {
    const { b, step } = hero();
    step(run, 20);
    if (slide) step({ ...run, slide: true });
    step(run, 4);
    const from = b.z;
    step({ ...run, jump: true });
    while (!b.grounded) step(run);
    return b.z - from;
  };
  assert.ok(leap(true) > leap(false) * 1.1);

  const { b, step } = hero();
  let top = 0;
  for (let i = 0; i < 900; i++)
    top = Math.max(top, step({ ...run, slide: i % 9 === 0, jump: i % 9 === 4, dodge: i % 13 === 0 }));
  assert.ok(top <= 18.5 + 1e-9);
  assert.ok(b.z / 30 < 14.5, `averaged ${b.z / 30} m/s`);
});

void test('a jump pressed just before landing fires on touchdown and an older press is forgotten', () => {
  const soon = falling(3);
  soon.step({ jump: true });
  soon.step({}, 3);
  assert.equal(soon.b.jumps, 1);
  assert.ok(soon.b.vy > 0);
  assert.equal(soon.b.early, undefined);

  const stale = falling(handling.early + 2);
  stale.step({ jump: true });
  stale.step({}, handling.early + 4);
  assert.ok(stale.b.grounded);
  assert.equal(stale.b.early, undefined);
});

void test('holding jump through a landing never repeats it', () => {
  const { b, step } = falling(3);
  step({ jump: true }, 5);
  assert.equal(b.jumps, 1);
  while (!b.grounded) step({ jump: true });
  step({ jump: true }, 10);
  assert.ok(b.grounded);
});

void test('a second dodge pressed during the first follows it, once per press and charge', () => {
  const { b, step } = hero();
  step({ ...run, dodge: true });
  step(run, 5);
  step({ ...run, dodge: true });
  step(run, 2);
  assert.equal(b.dodges, 0);
  assert.ok(b.dodgeTicks > 5);
  step({ ...run, dodge: true });
  step(run, 12);
  assert.equal(b.dodges, 0);
  assert.equal(b.early, undefined);
});

void test('the press that catches a ledge does not also hop off it', () => {
  const ledge = { x: 0, z: 5, w: 10, d: 4, y: 0, h: 3.8, kind: 'platform' as const };
  const scene = { ...field, solids: [ledge] };
  const b = bodyAt({ x: 0, y: 3.2, z: 2.5 });
  Object.assign(b, { grounded: false, jumps: 2 });
  const input = { x: 0, z: 1, yaw: 0, pitch: 0, sprint: true, jump: true };
  for (let seq = 1; seq < 6; seq++) move(b, { ...input, seq }, scene);
  assert.equal(b.y, 3.8);
  assert.ok(b.grounded);
});

void test('a copied body keeps its own early press', () => {
  const { b, step } = falling(4);
  step({ jump: true });
  const copy = bodyOf(b);
  assert.deepEqual(copy.early, b.early);
  step();
  assert.notDeepEqual(copy.early, b.early);
});
