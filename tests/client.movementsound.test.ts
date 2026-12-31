import assert from 'node:assert/strict';
import test from 'node:test';
import { ModeId } from '../packages/content/ids';
import { elevation, field as world, sitesNear } from '../packages/content/frontier/land';
import { layout, type Layout } from '../packages/content/layout';
import { bodyAt, HZ, move } from '../packages/sim/move';
import type { Input } from '../packages/sim/types';
import { soundFor } from '../apps/client/play/audioEffects';
import { MovementSound } from '../apps/client/play/movementSound';
import { combatState } from './client.fixture';

const field = {
  ...layout(0),
  ...{ solids: [], cutouts: [], water: [], objectives: [], targets: [], npcs: [], pads: [] },
  ...{ switches: [], secrets: [], bounds: 500 },
};
const run = { z: 1, sprint: true };

/** Drive the shared movement and listen to every drawn frame, two per simulation step. */
function listen(area: Layout = field) {
  const p = { ...combatState().players[0], ...bodyAt({ x: 0, y: 0, z: 0 }) };
  const body = new MovementSound();
  let heard: { cue: string; volume: number }[] = [];
  let seq = 0;
  const draw = () => body.sample(p, 0, area, 0.5 / HZ, (cue, volume) => heard.push({ cue, volume }));
  draw();
  const step = (input: Partial<Input> = {}, ticks = 1) => {
    heard = [];
    for (let i = 0; i < ticks; i++) {
      const { x, z } = p;
      move(p, { seq: ++seq, x: 0, z: 0, yaw: 0, pitch: 0, ...input }, area);
      const next = { x: p.x, z: p.z };
      Object.assign(p, { x: (x + p.x) / 2, z: (z + p.z) / 2 });
      draw();
      Object.assign(p, next);
      draw();
    }
    return heard.map((h) => h.cue);
  };
  return { p, step, draw, heard: () => heard };
}

void test('riding across a ford splashes on contact, goes quiet in the air and lands once', () => {
  const seed = 47213;
  const { p, step, draw } = listen(layout(0, seed, 0, ModeId.Frontier));
  const town = sitesNear(seed, world.spawn, 950).find((q) => q.kind === 'settlement' && q.biome === 5)!;
  const x = town.x - 14 - 125,
    z = town.z + 166 - 88;
  Object.assign(p, bodyAt({ x, z, y: elevation(seed, x, z) }), { riding: 1 });
  draw();
  assert.deepEqual(step({}, 18), []);
  const hoofbeats = step(run, 16);
  assert.ok(hoofbeats.length > 1 && hoofbeats.every((cue) => cue === 'water'));
  assert.deepEqual(step({ ...run, jump: true }, 5), ['leap']);
  const landing = step({}, 55);
  assert.equal(landing.filter((cue) => cue === 'land').length, 1);
  assert.ok(p.grounded);
  assert.deepEqual(step({}, 15), []);
  delete p.riding;
  assert.deepEqual(step({}, 15), []);
});

void test('a jump, flip and landing sound once each on the frame they happen', () => {
  const { p, step, heard } = listen();
  assert.deepEqual(step({}, 10), []);
  assert.deepEqual(step({ jump: true }), ['leap']);
  assert.deepEqual(step({ jump: true }, 6), []);
  step();
  assert.deepEqual(step({ jump: true }), ['flip']);
  const landing = step({}, 60);
  assert.ok(p.grounded);
  assert.deepEqual(landing, ['land', 'step']);
  const soft = heard()[0].volume;

  p.y = 9;
  p.grounded = false;
  step({}, 60);
  assert.equal(heard()[0].cue, 'land');
  assert.ok(heard()[0].volume > soft, 'a longer fall lands harder');
});

void test('dodges and slides sound at once, and only running feet make steps', () => {
  const { step } = listen();
  const sprint = step(run, 60);
  assert.ok(sprint.every((cue) => cue === 'step'));
  // Two seconds at 9.8 m/s cover about five full strides of 3.84 m.
  assert.ok(sprint.length >= 9 && sprint.length <= 11, `${sprint.length} steps`);
  assert.deepEqual(step({ ...run, dodge: true }, 5), ['dash']);
  step(run, 30);
  const slide = step({ ...run, slide: true }, 12);
  assert.equal(slide[0], 'slide');
  assert.ok(!slide.includes('step'));
  assert.ok(slide.length <= 2);
});

void test('a recall, a fallen hero and a rejoin stay silent', () => {
  const { p, step, draw, heard } = listen();
  step({ jump: true }, 8);
  Object.assign(p, { x: 60, y: 0, z: 40, vy: 0, grounded: true });
  heard().length = 0;
  draw();
  draw();
  assert.deepEqual(heard(), []);
  p.state = 'down';
  p.grounded = false;
  draw();
  p.grounded = true;
  p.state = 'alive';
  draw();
  assert.deepEqual(heard(), []);
});

void test('the room repeats movement sounds for teammates only', () => {
  const at = { id: 1, x: 0, y: 0, z: 0, element: 0, start: 20, end: 40, radius: 0.5, hostile: false };
  assert.equal(soundFor({ ...at, kind: 'jump', owner: 'b' }, 'a'), 'land');
  assert.equal(soundFor({ ...at, kind: 'dash', owner: 'b' }, 'a'), 'dash');
  assert.equal(soundFor({ ...at, kind: 'jump', owner: 'a' }, 'a'), undefined);
  assert.equal(soundFor({ ...at, kind: 'dash', owner: 'a' }, 'a'), undefined);
  assert.equal(soundFor({ ...at, kind: 'heal', owner: 'a' }, 'a'), 'restore');
});
