import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roadDistance } from '../apps/client/render/world/paving';
import { isTerrace } from '../apps/client/render/world/terraces';
import { random } from '../apps/client/render/core/sculpt';
import { indoorSiege } from '../packages/content';
import { castle } from '../packages/content/castle';
import { RegionId } from '../packages/content/ids';
import { layout, type Layout, type Point } from '../packages/content/layout';

/** Every road and sill on the map, with no spatial lookup. */
function exhaustive(scene: Layout, map: number) {
  const width = map === RegionId.EmberfallKeep ? 1.812 : map > RegionId.GalehookIsles ? 1.422 : 1.602;
  const roads: [Point, Point][] = scene.lanes.flatMap((path) =>
    path.slice(1).map((b, i): [Point, Point] => [path[i], b]),
  );
  for (const p of scene.facilities) {
    if (p.z >= castle.hall) continue;
    const wide = Math.abs(p.x) > Math.abs(p.z),
      deep = Math.abs(p.z) > Math.abs(p.x);
    roads.push([{ x: wide ? 0 : p.x, y: 0, z: deep ? 0 : p.z }, p]);
  }
  const sills = [...scene.water, ...scene.solids.filter((q) => q.approach && !isTerrace(q))];
  return (x: number, z: number) => {
    let near = Infinity;
    for (const [a, b] of roads) {
      const dx = b.x - a.x,
        dz = b.z - a.z,
        length = dx * dx + dz * dz;
      if (length < 0.0001) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / length));
      near = Math.min(near, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    }
    let d = near - width;
    for (const q of sills)
      d = Math.max(d, Math.min(q.w / 2 - Math.abs(x - q.x), q.d / 2 - Math.abs(z - q.z)) - 0.026);
    return d;
  };
}

await test('Local road lookups match a scan of the whole map, on and beyond the field', () => {
  let compared = 0;
  const arenas = [
    ...Array.from({ length: 11 }, (_, map) => [map, 0]),
    ...[0, 1, 2, 3].map((map) => [map, indoorSiege]),
  ];
  for (const [map, mode] of arenas)
    for (const state of [0, 1]) {
      const scene = layout(map, 714, state, mode);
      const local = roadDistance(scene, map),
        all = exhaustive(scene, map);
      const rng = random(map * 31 + state);
      for (let i = 0; i < 4000; i++) {
        // A fifth of the samples fall outside the lookup tiles.
        const x = (rng() - 0.5) * 2.4 * scene.bounds,
          z = (rng() - 0.5) * 2.4 * scene.bounds;
        const expected = all(x, z),
          actual = local(x, z);
        assert.ok(
          actual === expected || Math.abs(actual - expected) < 1e-9,
          `Map ${map} at ${x}, ${z}: ${actual} instead of ${expected}`,
        );
        compared++;
      }
      // Tile edges are where a missing road would open a seam.
      for (let x = -scene.bounds; x <= scene.bounds; x += 3)
        for (let z = -scene.bounds; z <= scene.bounds; z += 3)
          assert.ok(Math.abs(local(x, z) - all(x, z)) < 1e-9);
    }
  assert.equal(compared, 4000 * 2 * arenas.length);
});
