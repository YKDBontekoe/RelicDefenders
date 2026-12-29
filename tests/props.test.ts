import assert from 'node:assert/strict';
import test from 'node:test';
import { exhibitTower } from '../apps/client/render/world/exhibits';
import { defenses } from '../packages/content';
import { layout, point } from '../packages/content/layout';
import { defenseBox } from '../packages/content/props';
import { initPhysics, Mission } from '../packages/sim';
import { bodyAt, move, slideBody } from '../packages/sim/move';
import { loadPrediction } from './client.prediction';
import { fixture } from './progress.fixture';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();
const scene = layout(0, 256);
const forward = { x: 0, z: 1, yaw: 0, pitch: 0 };
const idle = { ...forward, z: 0, seq: 1 };

void test('the client and server stop at a turret, follow its relocation and release the space on sale', async (t) => {
  const game = new Mission(config());
  t.after(() => game.dispose());
  game.join('p', 'p', [basicHero()]);
  const send = commands(game);
  assert.equal(send('p', { type: 'place', slot: 0, ...point(0, -5), yaw: 0 }), null);
  const pred = await loadPrediction();
  pred.resetPrediction();
  pred.profile.value = { ...fixture().p, id: 'p' };
  pred.pocket.value = game.privateState('p');
  let s = game.snapshot();
  pred.receive(s);
  function walk(n: number) {
    for (let i = 0; i < n; i++) {
      const frame = pred.predict(forward, s);
      const local = pred.localPlayer(pred.renderState(s, 16, 0, 0))!;
      game.input('p', frame);
      game.step();
      s = game.snapshot();
      assert.equal(local.z, s.players[0].z);
      pred.receive(s);
    }
    return s.players[0].z;
  }
  const id = s.towers[0].id;
  const first = walk(22);
  assert.ok(first > -6 && first < -5.9);
  assert.equal(send('p', { type: 'move', id, ...point(0, -2.3), yaw: 0 }), null);
  s = game.snapshot();
  const next = walk(22);
  assert.ok(Math.abs(next - first - 2.7) < 1e-5);
  assert.equal(send('p', { type: 'sell', id }), null);
  s = game.snapshot();
  assert.ok(walk(8) > -2.3);
  assert.ok(pred.corrections.every((d) => d === 0));
});

void test('towers stop a blink, support a landing and disappear on destruction', () => {
  const tower = { ...exhibitTower(8, 0), ...point(0, -5) };
  const objects = { world: { towers: [tower], objectives: [], enemies: [] } };
  const blink = bodyAt(scene.spawn);
  move(blink, { ...idle, moveSkill: 'teleport' }, scene, {}, ['teleport'], objects);
  assert.ok(blink.z > -6 && blink.z < -5.9);
  const b = { ...bodyAt(point(0, -5, 2)), grounded: false, vy: -30 };
  move(b, idle, scene, {}, [], objects);
  assert.ok(b.grounded);
  assert.equal(b.y, defenseBox(scene, tower).h);
  tower.hp = 0;
  for (let i = 0; i < 20; i++) move(b, idle, scene, {}, [], objects);
  assert.equal(b.y, 0);
  slideBody(blink, scene, 0, 3, false, objects);
  assert.ok(blink.z > -5);
});

void test('wall footprints turn with their bases, and a hero can step on a low trap', () => {
  const tower = { ...exhibitTower(0, 0), ...point(0, -5) };
  const objects = { world: { towers: [tower], objectives: [], enemies: [] } };
  const b = bodyAt(point(1.25, -8));
  slideBody(b, scene, 0, 5, false, objects);
  assert.ok(b.z < -5);
  tower.yaw = Math.PI / 2;
  slideBody(b, scene, 0, 3, false, objects);
  assert.ok(b.z > -5);
  tower.kind = 1;
  const walker = bodyAt(scene.spawn);
  slideBody(walker, scene, 0, 3, false, objects);
  assert.ok(Math.abs(walker.z + 5) < 0.001);
  assert.ok(walker.y > 0 && walker.y < 0.48);
});

void test('switches, caches and bridge lanterns block heroes at their own elevations', () => {
  for (const [x, z, y, distance] of [
    [-4, -7, 0, 3],
    [0, 13, 3.8, 1.2],
    [9.497, -1.413, 0, 2],
  ]) {
    const b = bodyAt(point(x, z - distance, y));
    slideBody(b, scene, 0, distance + 0.5);
    assert.ok(b.z < z - 0.4 && b.z > z - 1.1, JSON.stringify(b));
  }
  const b = bodyAt(scene.spawn);
  slideBody(b, scene, 0, -8);
  assert.ok(b.z > -14 && b.z < -12);
  slideBody(b, scene, 0, -3, false, { world: { objectives: [], enemies: [], towers: [] } });
  assert.ok(b.z < -14, 'an absent Heartstone must leave no invisible barrier');
});

void test('the bridge stays buildable between the approach lights', (t) => {
  const game = new Mission(config());
  t.after(() => game.dispose());
  game.join('p', 'p', [basicHero()]);
  const send = commands(game);
  const place = (x: number) => send('p', { type: 'place', slot: 0, ...point(x, -1.16, 0.42), yaw: 0 });
  assert.match(place(9)!, /prop/);
  assert.equal(place(7), null);
});

void test('every chassis has a finite box at max tier and overhead mounts leave room to walk', () => {
  for (const [id, def] of defenses.entries()) {
    const tower = { ...exhibitTower(id, Math.PI / 3, 5), ...point(0, -5, 3.8) };
    for (const surface of ['ground', 'wall', 'ceiling'] as const) {
      if (def.surface !== 'any' && def.surface !== surface) continue;
      tower.surface = surface;
      const b = defenseBox(scene, tower);
      assert.ok(
        [b.w, b.d, b.h].every((v) => Number.isFinite(v) && v > 0),
        def.name,
      );
      if (surface === 'wall') assert.ok(b.x > tower.x && b.z > tower.z && b.y < tower.y);
      if (surface !== 'ceiling') continue;
      assert.ok(Math.abs(b.y + b.h - tower.y) < 0.001);
      const walker = bodyAt(scene.spawn);
      slideBody(walker, scene, 0, 5, false, { world: { towers: [tower], objectives: [], enemies: [] } });
      assert.ok(walker.z > tower.z);
    }
  }
});

void test('a furnished arch blocks at its posts and keeps the central passage open', () => {
  const arch = { id: 'arch', kind: 11, ...point(0, -5), yaw: 0, variant: 0 };
  const objects = { world: { towers: [], objectives: [], enemies: [] }, decor: [arch] };
  const centre = bodyAt(scene.spawn);
  slideBody(centre, scene, 0, 5, false, objects);
  assert.ok(centre.z > arch.z);
  const side = bodyAt(point(1.16, -8));
  slideBody(side, scene, 0, 5, false, objects);
  assert.ok(side.z < arch.z);
});
