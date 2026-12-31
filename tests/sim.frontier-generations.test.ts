import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyEstate } from '../packages/content/frontier/estate';
import {
  biomeAt,
  checkLand,
  elevation,
  field,
  ford,
  isLegacy,
  siteAt,
  terrainSeed,
} from '../packages/content/frontier/land';
import { ModeId } from '../packages/content/ids';
import { applyDelta, delta } from '../packages/contracts/patch';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { initPhysics, configSchema } from '../packages/sim';
import { basicHero, config } from './sim.fixture';
import { loadPrediction } from './client.prediction';

await initPhysics();

void test('saved generators accept only their original 32-bit seeds', () => {
  for (const seed of [0, 0x7fffffff, 0x80000000, 0xffffffff]) {
    const active = { seed, version: field.version };
    const original = { seed, version: 1 };
    assert.equal(terrainSeed(active), seed);
    assert.ok(!isLegacy(terrainSeed(active)));
    assert.ok(isLegacy(terrainSeed(original)));
    assert.equal(terrainSeed(original) >>> 0, seed);
    assert.throws(() => checkLand({ ...active, seed: terrainSeed(original) }));
    assert.equal(
      configSchema.safeParse(config({ mode: ModeId.Frontier, seed: terrainSeed(original) })).success,
      false,
    );
  }
  for (const version of [0, -1, 1.5, field.version + 1])
    assert.throws(() => terrainSeed({ seed: 1, version }));
  for (const seed of [-1, 1.5, 0x100000000, Infinity, NaN])
    assert.throws(() => terrainSeed({ seed, version: 1 }));
});

void test('original world heights, crossings, villages and buried seals survive climate generation', () => {
  const seed = terrainSeed({ version: 1, seed: 47213 });
  // Recorded before introducing climate fields, including a signed shoreline
  // and a distant point where the two versions share a terrain cache slot.
  for (const [x, z, biome, height] of [
    [-577.55, 77.24, 2, 6.125],
    [-109, 577, 5, 6.340200035597063],
    [194, 127, 0, 10.08090694994328],
    [-216.2, -314.67, 4, 10.280376090044731],
    [-965, 347, 3, 5.6336448111928386],
    [8503, 2985, 4, 22.481731415561143],
    [259937, 184919, 1, 6.275750121583796],
  ]) {
    assert.equal(biomeAt(seed, x, z), biome);
    assert.ok(Math.abs(elevation(seed, x, z) - height) < 1e-10);
    // Load the same coordinates with the same stored seed, then return.
    elevation(47213, x, z);
    assert.ok(Math.abs(elevation(seed, x, z) - height) < 1e-10);
  }
  assert.equal(ford(seed, -125, 392)?.y, 6.125);
  assert.equal(ford(seed, -99, 391), undefined);
  const town = siteAt(seed, { x: 20, z: -4 })!;
  assert.deepEqual([town.name, town.id, town.biome, town.x, town.z], ['Thornmere', '20,-4', 1, 974, -166]);
  assert.ok(Math.abs(town.y - 8.936458845809103) < 1e-10);
  assert.equal(siteAt(seed, { x: -4, z: -11 })?.seal, 4);
  assert.equal(siteAt(seed, { x: 1, z: -11 })?.seal, 2);
  assert.equal(siteAt(terrainSeed({ version: 1, seed: 0 }), { x: 20, z: -4 })?.name, 'Rimegate');
  assert.equal(siteAt(terrainSeed({ version: 1, seed: 0xffffffff }), { x: 20, z: -4 })?.name, 'Hearthcross');
});

void test('prediction switches generators on the same seed while public baselines remain untagged', async () => {
  const client = await loadPrediction();
  const seed = 47213;
  const options = config({ mode: ModeId.Frontier, seed });
  const observed = [];
  for (const version of [1, field.version, 1]) {
    const land = { seed, version };
    const world = new FrontierWorld(land, options.runId);
    try {
      const owner = 'traveler';
      const estate = emptyEstate();
      estate.position = { x: 8503, z: 2985 };
      world.load({ owner, name: 'Reed', estate });
      world.join(options.runId, owner, 'Reed', [basicHero()], []);
      const first = world.frame(owner, options);
      world.step(1000);
      const second = world.frame(owner, options, first);
      const received = applyDelta(first, delta(first, second));
      assert.ok(received);
      assert.deepEqual(received, second);
      assert.deepEqual(received.frontier?.land, { seed, version });
      assert.equal(received.config.seed, seed);
      assert.ok(configSchema.safeParse(received.config).success);
      const scene = client.scene(received);
      assert.ok(scene.land);
      assert.equal(scene.land.seed, world.terrain);
      const floor = world.field.nav.height(8503, 2985);
      assert.equal(floor, elevation(scene.land.seed, 8503, 2985));
      observed.push(floor);
    } finally {
      world.dispose();
    }
  }
  assert.notEqual(observed[0], observed[1]);
  assert.equal(observed[0], observed[2]);
});
