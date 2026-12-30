import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nearby } from '../apps/client/render/core/footing';
import { indoorSiege, indoorSites } from '../packages/content/indoor';
import { approachHeight, beneath, groundAt, layout, waterAt, type Layout } from '../packages/content/layout';
import { positionLifts } from '../packages/content/lifts';

function compare(scene: Layout, label: string) {
  const check = (x: number, z: number) => {
    const local = nearby(scene, x, z);
    const at = `${label} at ${x}, ${z}`;
    for (const ceiling of [0.5, 3, Infinity])
      assert.equal(groundAt(local, x, z, ceiling), groundAt(scene, x, z, ceiling), at);
    assert.equal(approachHeight(local, x, z), approachHeight(scene, x, z), at);
    assert.equal(waterAt(local, x, z), waterAt(scene, x, z), at);
    // Surface impacts accept a face slightly outside its footprint. Order decides ties.
    assert.deepEqual(
      local.solids.filter((s) => beneath(s, x, z, 0.07)),
      scene.solids.filter((s) => beneath(s, x, z, 0.07)),
      at,
    );
  };
  for (let x = -60; x <= 60; x += 1.7) for (let z = -60; z <= 60; z += 1.7) check(x, z);
  // Footprint edges and tile seams are where a lookup would first go wrong.
  for (const s of [...scene.solids, ...scene.water])
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        check(s.x + (u * s.w) / 2, s.z + (v * s.d) / 2);
        check(Math.round(s.x / 3) * 3, s.z + (v * s.d) / 2 + v * 0.07);
      }
}

void test('Local floor lookups match a full scan on every map and arena', () => {
  for (let map = 0; map <= 10; map++)
    for (const state of [0, 1]) compare(layout(map, 17, state), `map ${map} state ${state}`);
  for (let map = 0; map < indoorSites.length; map++)
    if (indoorSites[map]) compare(layout(map, 17, 0, indoorSiege), `arena ${map}`);
});

void test('A sampled floor follows a moving lift', () => {
  const scene = layout(8, 17);
  const lifts = scene.solids.filter((s) => s.kind === 'lift');
  assert.ok(lifts.length);
  const heights = [0, 40, 80, 120].map((step) => {
    positionLifts(scene, step);
    return lifts.map((s) => {
      const y = groundAt(nearby(scene, s.x, s.z), s.x, s.z);
      assert.equal(y, groundAt(scene, s.x, s.z));
      return y;
    });
  });
  assert.ok(new Set(heights.map(String)).size > 1);
});

void test('Points beyond the tiles or without a position scan the whole scene', () => {
  const scene = layout(0);
  for (const x of [500, -500, NaN, Infinity]) assert.equal(nearby(scene, x, 0), scene);
});

void test('Replacing the solids or pools of a sampled layout takes effect at once', () => {
  const scene = layout(0);
  nearby(scene, 0, 0);
  scene.solids = [{ kind: 'bridge', x: 0, y: 1, z: 0, w: 2, d: 2, h: 0.5 }];
  scene.water = [];
  assert.equal(groundAt(nearby(scene, 0, 0), 0, 0), 1.5);
  scene.water = [{ x: 0, y: 0.2, z: 0, w: 2, d: 2 }];
  assert.equal(waterAt(nearby(scene, 0, 0), 0, 0), scene.water[0]);
});
