import test from 'node:test';
import assert from 'node:assert/strict';
import { actor, type ActionPose } from '../apps/client/render/actors/actors';
import { bodyScale, J } from '../apps/client/render/actors/costumes';
import type { Stage } from '../apps/client/render/core/pipeline';
import { at, build, type M, position, sub, T, type V, vector } from '../apps/client/render/core/sculpt';
import { muzzle, strikingPoint, stringGrip, weaponModel } from '../apps/client/render/actors/weapons';
import { classes, weapons } from '../packages/content';
import { defaultAppearance } from '../packages/progression/catalog';

const distance = (a: V, b: V) => Math.hypot(...sub(a, b));
function pose(
  id: number,
  action: Partial<ActionPose> = {},
  classId = classes.findIndex((c) => c.affinity.includes(id)),
) {
  let rig: (M | undefined)[] = [],
    parts: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _model, _root, _tint, _opacity, _layer, joints) {
      if (key.startsWith('hero')) rig = joints!;
      if (key.startsWith('weapon/')) parts = joints ?? [];
    },
  };
  const model = actor(
    stage,
    T(),
    { classId, weapon: id },
    { time: 0.3, battle: true, pitch: -0.1, ...action },
  );
  const joint = (key: number) => position(rig[key]!);
  return { ...model, joint, parts, tip: at(model.weaponPose, strikingPoint(id)) };
}

await test('Sword cuts reverse direction, chain from the far guard and finish with an overhead blow or a thrust', () => {
  for (const id of [9, 13]) {
    const tip = (combo: number, strike: number, carry = 0) => pose(id, { combo, strike, carry }).tip;
    const first = tip(1, 0.15),
      second = tip(2, 0.15);
    assert.ok(first[0] > 1 && first[1] > 1.6 && tip(1, 0.45)[0] < -1);
    assert.ok(second[0] < -1 && second[1] < 0.8 && tip(2, 0.45)[0] > 1);
    for (const combo of [1, 2, 3]) {
      assert.ok(tip(combo, 0.3)[2] > 1.35);
      assert.ok(distance(tip(combo, 1), tip(1, 0)) < 1e-6);
    }
    assert.ok(tip(1, 1, 1)[0] < -0.6);
    assert.ok(distance(tip(1, 1, 1), tip(2, 0, 1)) < 1e-6);
    assert.ok(pose(id, { strike: 0.15, reducedMotion: true }).tip[0] < first[0]);
  }
  assert.ok(pose(9, { combo: 3, strike: 0.17 }).tip[1] > 2.5);
  assert.ok(pose(9, { alt: true, strike: 0.48 }).tip[1] < 0.15);
  const thrust = pose(13, { combo: 3, strike: 0.3 });
  assert.ok(Math.abs(thrust.tip[0]) < 0.2 && thrust.tip[2] > 1.6);
  assert.ok(pose(13, { block: true }).joint(J.handL)[2] > thrust.joint(J.handL)[2] + 0.15);
});

await test('Every weapon stays within arm reach at full pitch and both feet hold their ground', () => {
  for (const [id, spec] of weapons.entries()) {
    for (const classId of classes.keys()) {
      const { width, height } = bodyScale(defaultAppearance(classId), classId);
      const rest = pose(id, {}, classId);
      for (const pitch of [-1.08, -0.1, 1.08]) {
        for (const combo of spec.melee ? [1, 2, 3, 4] : [1, 4]) {
          for (let frame = 0; frame <= 12; frame++) {
            const strike = frame / 12;
            const { weaponPose, secondaryPose, joint, tip } = pose(
              id,
              {
                pitch,
                strike,
                combo,
                alt: combo === 4,
                ready: 1,
                block: id === 13 && combo === 4,
                draw: id === 5 ? strike * 22 : 0,
                reload: spec.reload && combo === 4 ? strike : 0,
              },
              classId,
            );
            for (const [shoulder, hand, foot] of [
              [J.left, J.handL, J.footL],
              [J.right, J.handR, J.footR],
            ]) {
              const [x, y, z] = sub(joint(hand), joint(shoulder));
              assert.ok(
                Math.hypot(x / width, y / height, z) <= 0.612,
                `${spec.name} arm on hero ${classId}, pose ${combo} at ${strike}`,
              );
              assert.deepEqual(joint(foot), rest.joint(foot));
            }
            assert.ok(distance(joint(id === 5 ? J.handL : J.handR), position(weaponPose)) < 1e-6);
            if (spec.melee) {
              assert.ok(tip[1] > 0, `${spec.name} went through the floor`);
              const grip = secondaryPose
                ? position(secondaryPose)
                : at(weaponPose, [0, id === 11 ? -0.283 : -0.164, 0]);
              assert.ok(distance(joint(J.handL), grip) < 1e-6);
            }
          }
        }
      }
    }
  }
});

await test('Runners keep both hands on the weapon as it swings down from guard', () => {
  for (const id of [0, 4, 5]) {
    for (const classId of classes.keys()) {
      const { width, height } = bodyScale(defaultAppearance(classId), classId);
      for (const lowered of [0, 0.25, 0.5, 0.75, 1]) {
        for (const step of [-Math.PI / 2, Math.PI / 2]) {
          const { joint, weaponPose } = pose(id, { lowered, speed: 9, pitch: -1.08, step }, classId);
          for (const [shoulder, hand] of [
            [J.left, J.handL],
            [J.right, J.handR],
          ]) {
            const [x, y, z] = sub(joint(hand), joint(shoulder));
            assert.ok(Math.hypot(x / width, y / height, z) <= 0.612);
          }
          const grip = id === 5 ? J.handL : J.handR;
          const support: V = id === 5 ? stringGrip(0) : [0, -0.009, 0.401];
          assert.ok(distance(joint(grip), position(weaponPose)) < 1e-6);
          assert.ok(distance(joint(id === 5 ? J.handR : J.handL), at(weaponPose, support)) < 1e-6);
        }
      }
    }
  }
});

await test('Broad edges clear the floor during downhill attacks even when the point is higher', () => {
  for (const id of [9, 11, 12])
    for (const finish of [0, 1, 2, 3, 4] as const) {
      const { vertices: v } = build((s) => weaponModel(s, id, 0, 0, finish));
      for (const stance of [{}, { speed: 6 }, { down: true }, { slide: true }]) {
        for (let frame = 0; frame <= 20; frame++) {
          for (const alt of [false, true]) {
            const { weaponPose: m } = pose(id, { ...stance, pitch: -1.08, strike: frame / 20, alt });
            let lowest = Infinity;
            for (let i = 0; i < v.length; i += 8)
              lowest = Math.min(lowest, m[4] * v[i] + m[5] * v[i + 1] + m[6] * v[i + 2] + m[7]);
            assert.ok(lowest > 0, `${weapons[id].name} finish ${finish} at frame ${frame} reached ${lowest}`);
          }
        }
      }
    }
});

await test('The shield elbow stays on one side of the bend plane through a low cut', () => {
  let elbow = pose(13, { pitch: -1.08 }, 4).joint(J.foreL);
  for (let i = 1; i <= 64; i++) {
    const next = pose(13, { strike: i / 64, pitch: -1.08 }, 4).joint(J.foreL);
    assert.ok(distance(elbow, next) < 0.12);
    elbow = next;
  }
});

await test('A parry turns the shield back into the shoulder while the feet and the grip hold', () => {
  const guard = pose(13, { guard: 1 });
  const caught = pose(13, { guard: 1, parry: 1 });
  assert.ok(caught.joint(J.handL)[2] < guard.joint(J.handL)[2] - 0.11);
  assert.ok(distance(caught.joint(J.handL), position(caught.secondaryPose!)) < 1e-6);
  for (const foot of [J.footL, J.footR]) assert.deepEqual(caught.joint(foot), guard.joint(foot));
  assert.deepEqual(pose(13, { guard: 1, parry: 1, reducedMotion: true }).secondaryPose, guard.secondaryPose);
});

await test('The archer celebrates with the free hand and keeps the bow seated in both framing modes', () => {
  for (const battle of [true, false]) {
    for (const time of [0, 0.41, 1.17]) {
      const { joint, weaponPose } = pose(5, { battle, celebrate: true, time }, 3);
      assert.ok(distance(joint(battle ? J.handL : J.handR), position(weaponPose)) < 1e-6);
    }
  }
});

await test('Loading hands follow the magazine or nock, and the bolt leaves its rail on release', () => {
  for (const id of [0, 2]) {
    const { joint, parts, weaponPose } = pose(id, { reload: 0.49 });
    assert.ok(distance(position(parts[1]!), position(weaponPose)) > 0.17);
    assert.ok(distance(joint(J.handL), at(parts[1]!, [0, -0.099, 0.19])) < 1e-6);
  }
  for (const draw of [1, 11, 22]) {
    const bow = pose(5, { draw, ready: 1 });
    for (const part of [1, 2])
      assert.ok(distance(at(bow.parts[part]!, stringGrip(0)), bow.joint(J.handR)) < 1e-6);
    assert.ok(distance(at(bow.parts[2]!, muzzle(5)), bow.muzzle) < 1e-6);
    assert.ok(distance(bow.joint(J.handR), bow.head) > 0.19);
  }
  for (const id of [5, 6]) {
    const { parts, weaponPose } = pose(id, { shotAge: 0.013 });
    const bolt = vector(parts[2]!, [0, 0, 1]);
    assert.ok(Math.hypot(...bolt) < 0.01);
    assert.notDeepEqual(parts[1], weaponPose);
    assert.equal(pose(id, { shotAge: 0.25 }).parts.length, 0);
  }
});
