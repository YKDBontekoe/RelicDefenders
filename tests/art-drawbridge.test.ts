import test from 'node:test';
import assert from 'node:assert/strict';
import { at, build, T, type V } from '../apps/client/render/core/sculpt';
import { hingeChange, hingeOpening, gateLeaves, gatePose } from '../apps/client/render/world/castleHinges';
import { bankStones } from '../apps/client/render/world/castleLanding';
import { elevation, ford, field, sitesNear } from '../packages/content/frontier/land';
import { bridgePose, drawbridge, tacklePose, windlass } from '../apps/client/render/world/castleBridge';
import { CastleSections } from '../apps/client/render/world/castleSections';
import { envelope } from '../packages/content/frontier/placement';
import { parts } from '../packages/content/frontier/rules';
import { partSolids } from '../packages/content/frontier/solids';
import { opening, passageAction } from '../packages/content/frontier/passages';
import type { Holding, VisiblePart } from '../packages/content/frontier/estate';

const { h, d } = parts.drawbridge;
const root = { x: -40, y: 3, z: 115 };
const bridge = (yaw: number, open = false): VisiblePart => ({
  id: 9,
  kind: 'drawbridge',
  x: 0,
  y: 0,
  z: 0,
  tier: 1,
  hp: 100,
  maxHp: 100,
  yaw,
  open: open ? true : undefined,
});

void test('the drawbridge turns in the real direction about a fixed axle and meets both physical poses', () => {
  for (const detail of [0, 1]) {
    const v = build((s) => drawbridge(s, 0x235c98), detail).vertices;
    assert.ok(v.length > 0 && v.every(Number.isFinite));
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const base = T(root.x, root.y, root.z, yaw);
      const axle: V = [0, h / 2, -(d - h) / 2];
      const fixed = at(base, axle);
      let high = -1;
      for (let i = 0; i <= 30; i++) {
        const pose = bridgePose(base, i / 30);
        const pin = at(pose, axle);
        for (let j = 0; j < 3; j++) assert.ok(Math.abs(pin[j] - fixed[j]) < 1e-5);
        const free = at(pose, [0, h / 2, d / 2]);
        assert.ok(free[1] > high);
        high = free[1];
        if (i !== 0 && i !== 30) continue;
        const item = bridge(yaw, i > 0);
        const q = partSolids(root, item)[0];
        assert.deepEqual(envelope(root, item), q);
        for (let n = 0; n < v.length; n += 8) {
          const [x, y, z] = at(pose, [v[n], v[n + 1], v[n + 2]]);
          // Brass and the painted relief project at most 8 cm from the oak.
          assert.ok(Math.abs(x - q.x) < q.w / 2 + 0.08 && Math.abs(z - q.z) < q.d / 2 + 0.08);
          assert.ok(y >= q.y - 0.08 && y <= q.y + q.h + 0.08, 'y ' + y);
        }
      }
      assert.ok(Math.abs(high - root.y - d) < 0.001);
    }
  }
});
void test('reversing a lift is continuous, later hits keep the motion, and a still or new arrival sees the endpoint', () => {
  const sections = new CastleSections();
  const claim: Holding = {
    ...root,
    owner: 'owner',
    id: 'court',
    name: 'Court',
    level: 3,
    hp: 4400,
    maxHp: 4800,
    geometry: 1,
    parts: [bridge(0)],
  };
  function turn(now: number, open: boolean, hp: number) {
    const p = { ...bridge(0, open), hp };
    const single = [...sections.sections({ ...claim, parts: [p] }, now)][0];
    return single.items.get(p.id)!.hinge!;
  }
  assert.equal(hingeOpening(turn(1, false, 100), 1), 0);
  const raise = turn(2, true, 100);
  const mid = hingeOpening(raise, 2.34);
  assert.ok(Math.abs(mid - 0.5) < 1e-6);
  assert.equal(hingeOpening(raise, 2.03, true), 1);
  assert.equal(turn(2.34, true, 65), raise);
  const lower = turn(2.34, false, 65);
  assert.equal(hingeOpening(lower, 2.34), mid);
  assert.equal(hingeOpening(lower, 2.7), 0);
  assert.equal(hingeOpening(lower, 2.4, true), 0);
  assert.equal(hingeOpening(hingeChange(undefined, true, 1), 1), 1);
  assert.equal(passageAction('drawbridge'), 'Raise drawbridge');
  assert.equal(passageAction('drawbridge', true), 'Lower drawbridge');
  assert.equal(passageAction('gate', true), 'Close');
});

void test('the paired oak gatehouse doors swing inside the recess and clear the whole archway', () => {
  const { w, d } = parts.gatehouse;
  const { span, lintel, depth } = opening(w, parts.gatehouse.h);
  for (const detail of [0, 1]) {
    const leaves = build(gateLeaves, detail);
    assert.equal(leaves.joints, 3);
    const v = leaves.vertices;
    for (let i = 0; i <= 24; i++) {
      const pose = gatePose(T(), i / 24);
      const near = [Infinity, Infinity, Infinity];
      for (let j = 0; j < v.length; j += 8) {
        const joint = v[j + 7];
        const [x, y, z] = at(pose[joint], [v[j], v[j + 1], v[j + 2]]);
        assert.ok(y >= 0 && y <= lintel && Math.abs(z) < d / 2);
        assert.ok((joint === 1 ? -x : x) > -0.01, 'both doors stay on their own side');
        near[joint] = Math.min(near[joint], Math.abs(x));
        if (i === 0) assert.ok(Math.abs(z) < depth / 2 + 0.001);
        if (i === 24) assert.ok(Math.abs(x) > span / 2 - 0.001, 'fully open width at ' + x);
      }
      assert.ok(Math.abs(near[1] - near[2]) < 0.003);
      if (i === 0) assert.ok(near[1] < 0.01);
    }
  }
});

void test('both winch cables stay pinned to the axle housings and moving deck throughout the lift', () => {
  for (const detail of [0, 1]) {
    const rig = build(windlass, detail);
    assert.ok(rig.vertices.every(Number.isFinite));
    assert.equal(rig.joints, 3);
  }
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const base = T(13, 2, -27, yaw);
    let span = Infinity;
    for (let i = 0; i <= 30; i++) {
      const deck = bridgePose(base, i / 30);
      const [, left, right] = tacklePose(base, deck);
      for (const [joint, side] of [
        [left, -1],
        [right, 1],
      ] as const) {
        const seat = at(base, [1.855 * side, 1.34, -4]);
        const eye = at(deck, [1.855 * side, h + 0.018, 3.455]);
        const start = at(joint, [0, 0, 0]),
          finish = at(joint, [0, 1, 0]);
        for (let j = 0; j < 3; j++) {
          assert.ok(Math.abs(start[j] - seat[j]) < 1e-5);
          assert.ok(Math.abs(finish[j] - eye[j]) < 1e-5);
        }
        const distance = Math.hypot(...start.map((u, k) => u - finish[k]));
        assert.ok(distance <= span + 1e-6);
        span = distance;
      }
    }
  }
});

void test('the stone approach rests on the actual bank and skips raised crossings and wet ground', () => {
  const seed = 47213;
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const level = bankStones(T(0, 3, -16, yaw), seed);
    assert.ok(level.length > 40, 'cover both banks');
    assert.equal(bankStones(T(0, 5, -16, yaw), seed).length, 0);
    for (const { pose } of level) {
      const [x, y, z] = at(pose, [0, 0, 0]);
      const lift = y - elevation(seed, x, z);
      assert.ok(lift > 0.04 && lift < 0.1);
    }
  }
  const q = sitesNear(seed, field.spawn, 950).find((q) => q.kind === 'settlement' && q.biome === 5)!;
  const x = q.x - 14 - 125,
    z = q.z + 166 - 88;
  assert.ok(ford(seed, x, z));
  const wet = bankStones(T(x, elevation(seed, x, z), z), seed);
  for (const { pose } of wet) {
    const [u, , v] = at(pose, [0, 0, 0]);
    assert.ok(!ford(seed, u, v));
  }
  assert.ok(wet.length < 40);
});
