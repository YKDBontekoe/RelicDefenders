import test from 'node:test';
import assert from 'node:assert/strict';
import {
  biomeAt,
  biomes,
  checkLand,
  elevation,
  landRay,
  sitesNear,
  field,
} from '../packages/content/frontier/land';
import { emptyEstate } from '../packages/content/frontier/estate';
import { walkSurface } from '../apps/client/render/actors/locomotion';
import { ModeId } from '../packages/content/ids';
import { layout, groundAt } from '../packages/content/layout';
import { applyDelta, delta } from '../packages/contracts/patch';
import { initPhysics, configSchema } from '../packages/sim';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { basicHero, config } from './sim.fixture';

await initPhysics();
const land = { seed: 123923, version: field.version };
const options = config({ mode: ModeId.Frontier, seed: land.seed });
void test('world entry rejects unversioned terrain, foreign maps, scaling and mission modifiers', () => {
  assert.throws(() => checkLand({ ...land, version: field.version + 1 }));
  assert.throws(() => checkLand({ ...land, seed: -1 }));
  assert.ok(configSchema.safeParse(options).success);
  for (const override of [{ difficulty: 3 }, { map: 1 }, { modifiers: [2] }, { scaling: 'sync' }]) {
    assert.equal(configSchema.safeParse({ ...options, ...override }).success, false);
  }
  const regions = new Set<number>();
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) regions.add(biomeAt(land.seed, i * field.districts, j * field.districts));
  assert.equal(regions.size, biomes.length);
});

void test('both sides of every signed chunk seam agree for movement, picking, combat and reload', () => {
  const scene = layout(options.map, land.seed, 0, ModeId.Frontier);
  const a = sitesNear(land.seed, { x: 16, z: -19 }, 150);
  const b = sitesNear(land.seed, { x: -10, z: -71 }, 300);
  for (const q of a)
    assert.deepEqual(
      q,
      b.find((t) => t.id === q.id),
    );
  for (let i = -42; i < 45; i++) {
    const x = i * field.chunk,
      z = -i * 0.67 + 2.35;
    const y = elevation(land.seed, x, z);
    assert.ok(Math.abs(y - elevation(land.seed, x - 1e-6, z)) < 1e-5);
    assert.ok(Math.abs(y - elevation(land.seed, x + 1e-6, z)) < 1e-5);
    assert.equal(groundAt(scene, x, z, y + 1), y);
    assert.equal(walkSurface(scene, options.map, x, z, y), y);
    const t = landRay(land.seed, { x, y: y + 11, z }, { x: -0.23, y: -0.87, z: 0.31 }, 70);
    assert.ok(Math.abs(elevation(land.seed, x - t * 0.23, z + t * 0.31) - (y + 11 - t * 0.87)) < 1e-6);
  }
});
void test('a moving viewer sees other parties nearby, with independent privacy, blocks and baselines', () => {
  const world = new FrontierWorld(land, options.runId);
  try {
    for (let i = 0; i < 12; i++) {
      const id = 'u' + i;
      const estate = emptyEstate();
      estate.relocated = i * 100;
      if (i === 2) estate.position = { x: 170, z: 40 };
      world.load({ owner: id, name: id, estate });
      world.join('party' + i, id, id, [basicHero()], i === 3 ? ['u0'] : []);
    }
    const a = world.frame('u0', options);
    assert.equal(a.players.length, 10);
    for (const [i, p] of a.players.entries()) {
      assert.equal(world.field.nav.blocked(p.x, p.z), false);
      for (const q of a.players.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 1.9);
    }
    assert.equal(a.frontier?.group.length, 1);
    assert.equal(world.privateState('u1').frontier?.estate.relocated, 100);
    assert.ok(!JSON.stringify(a).includes('relocated'));
    for (let seq = 1; seq <= 460; seq++) {
      assert.ok(world.input('u0', { seq, x: 1, z: 0, yaw: 0, pitch: 0 }));
      world.step(1000 + (seq * 1000) / 30);
    }
    const b = world.frame('u0', options, a);
    assert.ok(b.players[0].x > field.chunk);
    assert.ok(b.players.some((p) => p.id === 'u2'));
    assert.ok(!b.players.some((p) => p.id === 'u3'));
    assert.deepEqual(applyDelta(a, delta(a, b)), b);
    assert.equal(a.tick, 0);
    world.connect('u0', false);
    world.step(18000);
    assert.ok(!world.frame('u1', options).players.some((p) => p.id === 'u0'));
    world.connect('u0', true);
    world.join('new-party', 'u0', 'u0', [basicHero()], []);
    world.leave('party0', 'u0');
    assert.equal(world.explorers.get('u0')?.party, 'new-party');
  } finally {
    world.dispose();
  }
});
