import assert from 'node:assert/strict';
import test from 'node:test';
import { classes } from '../packages/content';
import { defaultAppearance } from '../packages/progression/catalog';
import { actor } from '../apps/client/render/actors/actors';
import { J } from '../apps/client/render/actors/costumes';
import { expressionKeys } from '../apps/client/render/actors/faces';
import { staff } from '../apps/client/render/actors/portraits';
import { blinkAt } from '../apps/client/render/core/blink';
import type { Stage } from '../apps/client/render/core/pipeline';
import { ID, type M } from '../apps/client/render/core/sculpt';
import { visitorPose } from '../apps/client/render/world/errands';
import { staffPose } from '../apps/client/render/world/people';

// A moving head can itself be scaled and tilted. Project each eye's local
// vertical onto the head's vertical, retaining the sign as the lids meet.
function checkEyes(pose: (M | undefined)[], pupil: number, shut: boolean) {
  const head = pose[J.head]!;
  const height = (id: number) => {
    const m = pose[id]!;
    return (head[1] * m[1] + head[5] * m[5] + head[9] * m[9]) / (head[1] ** 2 + head[5] ** 2 + head[9] ** 2);
  };
  assert.ok(Math.abs(height(pupil) - 1) < 1e-6, 'The pupil stays round');
  if (shut) {
    assert.ok(height(expressionKeys.blink) < 0, 'The upper lid clears the centre');
    assert.ok(height(J.eyes) > 0 && height(J.eyes) < 0.4, 'The lower rim rises to meet it');
  } else {
    assert.ok(height(expressionKeys.blink) > 0.93 && height(J.eyes) > 0.96, 'Open eyes');
  }
}

void test('all hero detail levels blink and reopen without a mesh swap, including at the portrait camera', () => {
  for (const id of classes.keys())
    for (const detail of [0, 1, 2]) {
      const t = 3.63 - 0.441 * id;
      const keys = new Set<string>();
      for (const [time, reducedMotion] of [
        [t - 0.18, false],
        [t, false],
        [t + 0.25, false],
        [t, true],
      ] as const) {
        const stage: Stage = {
          light() {},
          draw(key, _body, _root, _tint, _opacity, _layer, joints) {
            if (!key.startsWith('hero')) return;
            keys.add(key);
            checkEyes(joints!, J.pupils, time === t && !reducedMotion);
          },
        };
        actor(stage, ID, { classId: id, appearance: defaultAppearance(id) }, { time, detail, reducedMotion });
      }
      assert.equal(keys.size, 1);
    }
});

void test('conversation and pedestrian rigs use both lids and keep eyes open with reduced motion', () => {
  const passerby = { id: 0, x: 0, z: 0, yaw: 0, speed: 0, distance: 0, rest: 0 };
  for (const still of [false, true])
    for (const time of [0, 3.63, 3.94]) {
      const shut = time === 3.63 && !still;
      checkEyes(staffPose(ID, staff[0], time, 0, still).matrices, expressionKeys.pupils, shut);
      checkEyes(visitorPose(passerby, ID, time, undefined, still), expressionKeys.pupils, shut);
    }
});

void test('blink timing is staggered, closes quickly and eases open', () => {
  for (let id = 0; id < 6; id++) {
    const t = 3.63 - 0.441 * id;
    assert.equal(blinkAt(id, t), 1);
    assert.equal(blinkAt(id + 1, t), 0);
    assert.ok(blinkAt(id, t - 0.08) < blinkAt(id, t + 0.08));
    assert.equal(blinkAt(id, t + 0.24), 0);
  }
});
