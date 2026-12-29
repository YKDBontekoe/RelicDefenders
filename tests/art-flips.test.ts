import assert from 'node:assert/strict';
import test from 'node:test';
import { decode, encode } from '@msgpack/msgpack';
import { abilities, classes, weapons, WeaponId } from '../packages/content';
import { layout } from '../packages/content/layout';
import { applyDelta, delta } from '../packages/contracts/patch';
import { bodyAt, HZ, move } from '../packages/sim/move';
import type { Body } from '../packages/sim/types';
import { actor } from '../apps/client/render/actors/actors';
import { J } from '../apps/client/render/actors/costumes';
import { Traversal } from '../apps/client/render/actors/locomotion';
import { Director } from '../apps/client/render/core/camera';
import type { Stage } from '../apps/client/render/core/pipeline';
import { dot, type M, position, sub, T, vector } from '../apps/client/render/core/sculpt';
import { combatState } from './client.fixture';
import { loadPrediction } from './client.prediction';
import { testRoom } from './patch.fixture';

const origin = { x: 0, y: 0, z: -9 };
const scene = layout(10);
const directions = ['forward', 'backward', 'left', 'right'] as const;
function jumping(direction: (typeof directions)[number]): Body {
  return { ...bodyAt(origin), jumps: 2, grounded: false, flip: { direction, tick: 21, seq: 5 } };
}

void test('only a fresh second jump records the dominant facing-space axis without changing the impulse', () => {
  for (const [x, z, direction] of [
    [0, 0, 'forward'],
    [0, 1, 'forward'],
    [0, -1, 'backward'],
    [1, 0, 'right'],
    [-1, 0, 'left'],
    [0.46, 0.9, 'forward'],
    [0.91, -0.5, 'right'],
    [-0.98, 0.77, 'left'],
    [1, -1, 'backward'],
  ] as const) {
    for (const yaw of [0, 1.37, -2.94]) {
      const p = bodyAt(origin);
      const cmd = { x, z, yaw, pitch: 0.31, jump: true };
      move(p, { ...cmd, seq: 1 }, scene);
      assert.equal(p.flip, undefined);
      const vy = p.vy;
      move(p, { ...cmd, seq: 2 }, scene);
      assert.equal(p.jumps, 1);
      move(p, { ...cmd, seq: 3, jump: false }, scene);
      const model = { ...p, jumps: 0 };
      move(model, { ...cmd, seq: 4 }, scene);
      move(p, { ...cmd, seq: 4 }, scene);
      assert.equal(p.vy, vy);
      assert.deepEqual(p, { ...model, jumps: 2, flip: { direction, seq: 4, tick: 4 } });
      for (let seq = 5; seq <= 10; seq++) {
        move(p, { ...cmd, x: -x, z: -z, seq, jump: seq % 2 === 0 }, scene);
        assert.deepEqual(p.flip, { direction, seq: 4, tick: 4 });
      }
      for (let seq = 11; seq < 60; seq++) move(p, { ...cmd, seq, jump: false }, scene);
      assert.ok(p.grounded);
      assert.equal(p.jumps, 0);
      assert.equal(p.flip, undefined);
    }
  }
});

void test('turns anticipate, tuck, rotate once and release at the same rate on all displays', () => {
  for (const direction of directions) {
    for (const fps of [30, 60, 120, 144]) {
      const p = jumping(direction);
      const travel = new Traversal();
      const f = travel.flip;
      const side = direction === 'left' || direction === 'right';
      const sign = direction === 'backward' || direction === 'right' ? -1 : 1;
      let previous = 0,
        sum = 0,
        anticipation = 0,
        peak = 0;
      for (let i = 0; i <= fps; i++) {
        // Restamp the same sequence on every reconciliation.
        p.flip!.tick++;
        travel.sample(p, 0, 1 / fps, false);
        assert.equal(side ? f.pitch : f.roll, 0);
        const angle = sign * (side ? f.roll : f.pitch);
        const delta = Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous));
        assert.ok(Math.abs(delta * fps) < 20);
        sum += delta;
        previous = angle;
        anticipation = Math.min(anticipation, angle);
        peak = Math.max(peak, f.tuck);
        if (i / fps > 0.55) assert.ok(!f.active && f.tuck === 0);
      }
      assert.ok(anticipation < -0.05 && peak === 1);
      assert.ok(Math.abs(sum - 2 * Math.PI) < 1e-6);
    }
  }
});

void test('early contacts finish smoothly and reduced motion never replays an old cue', () => {
  const p = jumping('left');
  const travel = new Traversal();
  travel.sample(p, 1, 0, false);
  travel.sample(p, 1, 0.21, false);
  let angle = travel.flip.roll;
  assert.ok(angle > 0.5);
  for (let i = 0; i < 16; i++) {
    travel.sample(bodyAt(origin), 1, 1 / 60, false);
    const delta = travel.flip.roll - angle;
    assert.ok(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < 0.54);
    angle = travel.flip.roll;
  }
  assert.ok(!travel.flip.active);
  for (const tick of [20, 42]) {
    const late = new Traversal();
    late.sample(p, 0, 0, false, tick);
    assert.ok(!late.flip.active);
  }
  const quiet = new Traversal();
  for (const still of [true, false]) {
    quiet.sample(p, 0, 0.12, still);
    assert.ok(!quiet.flip.active);
  }
});

void test('rejoining in flight preserves the old turn and accepts a reused sequence on the next jump', () => {
  const f = new Traversal().flip;
  const previous = { ...jumping('left'), ack: 9, connected: true };
  f.sample(previous, 0, false);
  f.sample(previous, 0.21, false);
  const angle = f.roll;
  assert.ok(angle > 0);
  f.sample({ ...previous, connected: false, ack: 0 }, 1 / 60, false);
  assert.ok(f.roll > angle);
  f.sample({ ...previous, ack: 1 }, 0.5, false);
  f.sample({ ...previous, ack: 2 }, 1 / 60, false);
  assert.ok(!f.active);
  f.sample({ ...bodyAt(origin), ack: 3 }, 1 / 60, false);
  const next = { ...jumping('right'), ack: 5 };
  f.sample(next, 0, false);
  f.sample(next, 0.21, false);
  assert.ok(f.roll < 0);
});

void test('the head passes the belt on the intended side of a turned, nonuniform rig', () => {
  let bones: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _model, _root, _tint, _opacity, _layer, joints) {
      if (key.startsWith('hero')) bones = joints!;
    },
  };
  for (const [direction, x, z] of [
    ['forward', 0, 1],
    ['backward', 0, -1],
    ['left', -1, 0],
    ['right', 1, 0],
  ] as const)
    for (const yaw of [0, -1.68, 2.92]) {
      const body = jumping(direction);
      const travel = new Traversal();
      travel.sample(body, yaw, 0, false);
      travel.sample(body, yaw, 0.21, false);
      const root = T(-2, 3.74, 4.2, yaw);
      const expected = vector(root, [x, 0, z]);
      for (const classId of classes.keys()) {
        const pose = actor(stage, root, { classId }, { time: 0.21, battle: true, travel, jump: true });
        const relative = sub(pose.head, position(bones[J.belt]!));
        assert.ok(dot(relative, expected) > 0.25, classes[classId].name + ' ' + direction);
      }
    }
});

void test('turns preserve every primary grip during fire, casts and melee on the six hero rigs', () => {
  let bones: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _model, _root, _tint, _opacity, _layer, joints) {
      if (key.startsWith('hero')) bones = joints!;
    },
  };
  for (const direction of directions) {
    const p = jumping(direction);
    const travel = new Traversal();
    travel.sample(p, 0, 0, false);
    for (let i = 0; i < 7; i++) {
      const time = i * 0.075;
      travel.sample(p, 0, 0.075, false);
      for (const classId of classes.keys())
        for (const weapon of weapons.keys()) {
          const pose = actor(
            stage,
            T(0, 2.5, -2, 1.077),
            { classId, weapon, skin: 1 },
            {
              time,
              travel,
              battle: true,
              speed: 6,
              strike: time,
              jump: true,
              ready: 1,
              shotAge: time,
              ultimate: {
                id: abilities.findIndex((a) => a.classId === classId && a.ultimate),
                progress: time,
              },
            },
          );
          assert.ok(bones.every((m) => !m || m.every(Number.isFinite)));
          const grip = bones[weapon === WeaponId.Bow ? J.handL : J.handR]!;
          assert.ok(Math.hypot(...sub(position(grip), position(pose.weaponPose))) < 1e-6);
        }
    }
  }
});

void test('the camera, reticle direction and aim stay fixed relative to a regular jump', () => {
  const snapshot = combatState();
  const p = snapshot.players[0];
  Object.assign(p, jumping('right'));
  snapshot.tick = p.flip!.tick;
  const control = structuredClone(snapshot);
  delete control.players[0].flip;
  const camera = new Director();
  const reference = new Director();
  for (let i = 0; i < 36; i++) {
    const view = { mode: 'mission', snapshot, me: p.id, yaw: 2.44, pitch: 0.254, aiming: true } as const;
    camera.update(view, 1450, 840, 1 / 60);
    reference.update({ ...view, snapshot: control }, 1450, 840, 1 / 60);
    if (i === 14) assert.ok(camera.travel.flip.roll < -1);
    for (const key of ['eye', 'forward', 'up', 'right', 'fov'] as const)
      assert.deepEqual(camera[key], reference[key]);
  }
});

void test('a second-jump firing edge survives room snapshots and plays once on the remote clock', async () => {
  const pred = await loadPrediction();
  pred.resetPrediction();
  const { game, members, arena } = testRoom(false, 2);
  try {
    arena.world.phase = 'combat';
    arena.queue = [{ kind: 0, due: 80, lane: 0, boss: -1, elite: false }];
    let before = game.snapshot();
    let seen = false;
    const travel = new Traversal();
    const id = members[1].id;
    const cmd = { x: -1, z: 0, pitch: 0, yaw: 1.47 };
    pred.receive(before, 0);
    for (let seq = 1; seq <= 40; seq++) {
      assert.ok(game.input(id, { ...cmd, seq, jump: seq === 1 || seq === 5, fire: seq === 5 }));
      game.step();
      if (seq % 2) continue;
      const after = game.snapshot();
      const patch = delta(before, after);
      const got = applyDelta(before, decode(encode(patch)) as typeof patch)!;
      const p = got.players[1];
      assert.deepEqual(p.flip, after.players[1].flip);
      if (seq === 6) {
        assert.equal(p.lastShot?.seq, 5);
        assert.deepEqual(p.flip, { direction: 'left', seq: 5, tick: 5 });
      } else if (p.flip) {
        assert.ok(!JSON.stringify(patch).includes('"flip"'));
      }
      pred.receive(got, (seq * 1000) / HZ);
      for (let i = 0; i < 4; i++) {
        const frame = pred.renderState(got, 1000 / 60, 0, 0, undefined, ((seq + i / 2) * 1000) / HZ);
        travel.sample(frame.players[1], cmd.yaw, 1 / 60, false, frame.remoteTick);
        if ((frame.remoteTick ?? 0) < 5) assert.equal(travel.flip.active, false);
        if (travel.flip.roll > 2.9) seen = true;
      }
      before = after;
    }
    assert.ok(seen && !travel.flip.active);
  } finally {
    game.dispose();
  }
});

void test('all eight raid seats can fire and cast while peers see their directed second jumps', () => {
  const axes = [
    [1, 0, 'right'],
    [-1, 0, 'left'],
    [0, 1, 'forward'],
    [0, -1, 'backward'],
    [0, 0, 'forward'],
    [0.82, 0.22, 'right'],
    [-0.97, 0.94, 'left'],
    [-0.36, -0.63, 'backward'],
  ] as const;
  const { game, members, send } = testRoom(false, axes.length);
  try {
    const turns = members.map(() => new Traversal());
    for (const p of members) assert.equal(send(p.id, { type: 'ready', wave: 1, choice: true }), null);
    game.step();
    let before = game.snapshot();
    assert.equal(before.phase, 'combat');
    const start = before.tick;
    const equipped = before.players.map((p) => p.deck[p.active]);
    for (let seq = 1; seq <= 44; seq++) {
      for (const [i, p] of members.entries()) {
        const [x, z] = axes[i];
        assert.ok(
          game.input(p.id, {
            seq,
            x: seq === 5 ? x : 0,
            z: seq === 5 ? z : 0,
            yaw: i * 0.59 - 2.34,
            pitch: 0.16,
            jump: seq === 1 || seq === 5,
            fire: seq === 5,
          }),
        );
      }
      game.step();
      if (seq === 5) for (const p of members) assert.equal(send(p.id, { type: 'cast', slot: 0 }), null);
      if (seq % 2) continue;
      const after = game.snapshot();
      const patch = delta(before, after);
      const got = applyDelta(before, decode(encode(patch)) as typeof patch)!;
      assert.deepEqual(got.players, after.players);
      for (const [i, p] of got.players.entries()) {
        const direction = axes[i][2];
        const turn = turns[i];
        turn.sample(p, p.yaw, 2 / HZ, false, got.tick);
        if (seq === 6) {
          const h = p.deck[p.active];
          assert.equal(p.lastShot?.seq, 5);
          assert.equal(h.ammo[h.weapon], equipped[i].ammo[h.weapon] - 1);
          assert.ok(h.cooldowns[0] > 0 && h.resource < equipped[i].resource);
          assert.deepEqual(p.flip, { seq: 5, tick: start + 5, direction });
        }
        if (seq === 14) {
          const angle = direction === 'left' || direction === 'right' ? turn.flip.roll : turn.flip.pitch;
          const sign = direction === 'left' || direction === 'forward' ? 1 : -1;
          assert.ok(sign * angle > 2.7 && turn.flip.tuck > 0.9);
        }
        if (seq === 44) assert.ok(p.grounded && !p.flip && !turn.flip.active);
      }
      before = after;
    }
  } finally {
    game.dispose();
  }
});
