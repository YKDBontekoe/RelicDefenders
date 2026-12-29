import assert from 'node:assert/strict';
import test from 'node:test';
import { classes } from '../packages/content';
import { layout } from '../packages/content/layout';
import { bodyAt, move } from '../packages/sim/move';
import { actor, type ActionPose } from '../apps/client/render/actors/actors';
import { J } from '../apps/client/render/actors/costumes';
import { Traversal } from '../apps/client/render/actors/locomotion';
import type { Stage } from '../apps/client/render/core/pipeline';
import { at, build, ID, type M } from '../apps/client/render/core/sculpt';

function pose(classId: number, action: ActionPose) {
  let bones: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _recipe, _root, _tint, _opacity, _layer, joints) {
      if (key.startsWith('hero')) bones = joints!;
    },
  };
  const model = actor(stage, ID, { classId }, { battle: true, ...action });
  assert.ok(bones.every((m) => !m || m.every(Number.isFinite)));
  assert.deepEqual(model.hand, at(bones[J.handR]!, [0, 0, 0]));
  return bones;
}

void test('jump folds the legs, extends before contact and absorbs the landing once', () => {
  const scene = layout(10);
  const p = bodyAt({ x: 0, y: 0, z: 0 });
  const travel = new Traversal();
  const levels: number[] = [];
  const heights: number[] = [];
  for (let seq = 0; seq < 50; seq++) {
    move(p, { x: 0, z: 0, yaw: 0, pitch: 0, seq, jump: seq === 0 }, scene);
    const before = { ...p };
    travel.sample(p, 0, 1 / 30, false);
    const bones = pose(0, { time: seq / 30, travel, jump: !p.grounded });
    heights.push(bones[J.footR]![7]);
    if (p.grounded) levels.push(bones[J.belt]![7]);
    assert.deepEqual(p, before);
  }
  assert.ok(heights[5] > heights[21] + 0.18);
  assert.ok(levels[2] < levels[0] && levels[2] < levels.at(-1)! - 0.1);
  assert.equal(travel.landing, 0);
});

void test('dodge, slide and landing weights follow elapsed time across refresh rates', () => {
  for (const hz of [30, 60, 120]) {
    const p = bodyAt({ x: 0, y: 0, z: 0 });
    const travel = new Traversal();
    for (const action of ['slide', 'dodge'] as const) {
      p[`${action}Ticks`] = 5;
      travel.sample(p, 0, 1 / hz, false);
      assert.ok(travel[action] > 0 && travel[action] < 0.35);
      for (let i = 1; i < hz / 5; i++) travel.sample(p, 0, 1 / hz, false);
      assert.equal(travel[action], 1);
      p[`${action}Ticks`] = 0;
      for (let i = 0; i < hz / 5; i++) travel.sample(p, 0, 1 / hz, false);
      assert.equal(travel[action], 0);
    }
    for (const still of [false, true]) {
      travel.sample({ ...p, grounded: false, vy: -15 }, 0, 1 / hz, still);
      for (let i = 0; i < hz / 10; i++) travel.sample(p, 0, 1 / hz, still);
      if (still) assert.equal(travel.landing, 0);
      else assert.ok(travel.landing > 0.99);
    }
  }
});

void test('slide keeps loose clothing above the floor on all six heroes', () => {
  for (const classId of classes.keys()) {
    const stage: Stage = {
      light() {},
      draw(key, recipe, _root, _tint, _alpha, _layer, joints) {
        if (!key.startsWith('hero')) return;
        const { vertices: v } = typeof recipe === 'function' ? build(recipe, 1) : recipe;
        let lowest = Infinity;
        for (let i = 0; i < v.length; i += 8) {
          const bone = v[i + 7];
          if (bone !== J.skirt && bone !== J.tail) continue;
          lowest = Math.min(lowest, at(joints![bone]!, [v[i], v[i + 1], v[i + 2]])[1]);
        }
        assert.ok(Number.isFinite(lowest) && lowest > 0, `class ${classId} cloth at ${lowest}`);
      },
    };
    actor(
      stage,
      ID,
      { classId, appearance: { cape: 1, species: 3 } },
      { time: 1, battle: true, slide: true, speed: 9, detail: 1 },
    );
  }
});
