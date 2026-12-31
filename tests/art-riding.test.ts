import assert from 'node:assert/strict';
import test from 'node:test';
import { MovementSound } from '../apps/client/play/movementSound';
import { advanceStride } from '../apps/client/render/actors/locomotion';
import { Riding } from '../apps/client/render/actors/riding';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { T, type M } from '../apps/client/render/core/sculpt';
import { elevation, field, sitesNear, ford } from '../packages/content/frontier/land';
import { ModeId } from '../packages/content/ids';
import { layout } from '../packages/content/layout';
import { bodyAt } from '../packages/sim/move';
import type { Player } from '../packages/sim/types';

const seed = 47213;
function ride(x = 0, z = 0) {
  const horse = new Riding();
  const floor = (x: number, z: number) => elevation(seed, x, z);
  const p = { x, y: floor(x, z), z, yaw: 0, riding: 1, grounded: true, vx: 0, vz: 0 } as Player;
  const e = {
    camera: new Director(),
    time: 0,
    dt: 1 / 60,
    resolution: 1,
    mood: DAY,
    low: false,
    still: false,
  };
  const draws = new Map<string, M[]>();
  let rig: (M | undefined)[] = [];
  const stage: Stage = {
    light() {},
    draw(key, _shape, world, _tint, _opacity, _layer, joints) {
      if (joints) rig = joints;
      if (world) {
        const list = draws.get(key) ?? [];
        list.push(world);
        draws.set(key, list);
      }
    },
  };
  const frame = (speed = 0, angle = 0) => {
    p.vx = Math.sin(angle) * speed;
    p.vz = Math.cos(angle) * speed;
    e.time += e.dt;
    draws.clear();
    const before = { ...p };
    const root = horse.sample(stage, p, p.yaw, 0, speed, e, floor, true, seed);
    assert.deepEqual(p, before);
    assert.ok(root.every(Number.isFinite));
    for (const m of rig) assert.ok(m?.every(Number.isFinite));
    return { root, body: rig[0]!, hoof: rig[6]! };
  };
  return { horse, p, e, draws, frame };
}

void test('the mounted rider hears each fresh hoofprint on the frame it lands', () => {
  const { p, e, draws, frame } = ride();
  Object.assign(p, bodyAt(p), { connected: true, state: 'alive', riding: 0 });
  const area = layout(0, seed, 0, ModeId.Frontier);
  const stride = { gait: 0, speed: 0, strafe: 0, x: p.x, z: p.z };
  const sound = new MovementSound();
  const prints = new Set<string>();
  const visible: number[] = [];
  const audible: number[] = [];
  for (let i = 0; i < 180; i++) {
    p.vz = i < 30 ? 0 : i < 90 ? 5 : 12;
    p.z += p.vz * e.dt;
    p.y = elevation(seed, p.x, p.z);
    advanceStride(stride, p, 0, e.dt);
    sound.sample(p, 0, area, e.dt, (cue) => {
      assert.equal(cue, 'step');
      audible.push(i);
    });
    frame(stride.speed);
    const before = prints.size;
    for (const m of draws.get('frontier/print') ?? []) prints.add(m[3] + '/' + m[11]);
    if (prints.size > before) visible.push(i);
  }
  assert.ok(visible.length >= 16);
  assert.deepEqual(audible, visible);
});

void test('rider and steed lean together, wrap through south, steady and dismount to the walking pose', () => {
  const { horse, p, e, frame, draws } = ride();
  for (let i = 0; i < 31; i++) frame(11);
  assert.equal(horse.weight, 1);
  const right = frame(11, Math.PI / 2);
  assert.ok(right.root[4] < 0 && right.body[4] < 0);
  for (let i = 0; i < 85; i++) frame(11, Math.PI - 0.01);
  const wrapped = frame(11, -Math.PI + 0.01);
  assert.ok(wrapped.body[10] < -0.99 && Math.abs(wrapped.root[4]) < 0.005);
  assert.ok(draws.has('frontier/print'));
  e.still = true;
  const calm = frame(11, 0);
  assert.equal(calm.body[4], 0);
  assert.equal(draws.has('frontier/print'), false);
  e.still = false;
  delete p.riding;
  frame();
  assert.ok(horse.weight > 0 && horse.weight < 1);
  for (let i = 0; i < 30; i++) frame();
  assert.equal(horse.weight, 0);
  assert.deepEqual(frame().root, T(p.x, p.y, p.z, p.yaw));
  assert.equal(draws.size, 0);
});

void test('a jump folds the forelegs gradually, lands with a short compression and leaves no airborne tracks', () => {
  const { p, frame, draws } = ride();
  for (let i = 0; i < 32; i++) frame();
  p.grounded = false;
  p.y += 1;
  const first = frame();
  for (let i = 0; i < 20; i++) frame();
  const apex = frame();
  assert.ok(first.hoof[7] < apex.hoof[7] - 0.15);
  assert.ok(apex.hoof[7] > p.y + 0.41);
  assert.equal(draws.has('frontier/print'), false);
  p.y -= 1;
  p.grounded = true;
  for (let i = 0; i < 6; i++) frame();
  const landing = frame();
  assert.ok(landing.body[7] < p.y - 0.067);
  for (let i = 0; i < 35; i++) frame();
  assert.ok(Math.abs(frame().body[7] - p.y) < 0.008);
});

void test('each planted hoof leaves a bounded ripple on the waterline in a ford and fades after stopping', () => {
  const village = sitesNear(seed, field.spawn, 950).find((q) => q.kind === 'settlement' && q.biome === 5)!;
  const { p, frame, draws } = ride(village.x - 14 - 125, village.z + 166 - 88);
  const pool = ford(seed, p.x, p.z)!;
  assert.ok(pool);
  for (let i = 0; i < 122; i++) {
    p.z += 0.041;
    p.y = elevation(seed, p.x, p.z);
    frame(7);
  }
  const rings = draws.get('band10')!;
  assert.ok(rings.length > 0 && rings.length <= 16);
  assert.ok(rings.every((m) => Math.abs(m[7] - pool.y - 0.018) < 0.0001));
  assert.equal(draws.has('frontier/print'), false);
  for (let i = 0; i < 83; i++) frame();
  assert.equal(draws.has('band10'), false);
});
