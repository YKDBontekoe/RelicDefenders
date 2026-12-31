import test from 'node:test';
import assert from 'node:assert/strict';
import { field, sitesNear, villageTrail } from '../packages/content/frontier/land';
import { marketLane } from '../packages/content/frontier/geography';
import { onBridge } from '../packages/content/frontier/passages';
import { footprint, metres } from '../packages/content/frontier/placement';
import { wardenAt, onLand } from '../packages/content/frontier/trails';
import type { Holding, VisiblePart } from '../packages/content/frontier/estate';
import { occupy } from '../packages/content/frontier/solids';
import { ModeId } from '../packages/content/ids';
import { layout, beneath, type Point } from '../packages/content/layout';
import { circuitPost, circuitGates } from '../packages/content/frontier/circuits';
import { litRoute, alongRoute } from '../apps/client/render/world/trailPath';
import { trail } from '../apps/client/render/world/fieldSurface';
import { cartRuts } from '../apps/client/render/world/fieldTracks';
import { build } from '../apps/client/render/core/sculpt';
import { detour, obstructs } from '../packages/content/frontier/footpath';
const seed = 47213;
const villages = sitesNear(seed, field.spawn, 950).filter((q) => q.kind === 'settlement');
const scene = () => layout(0, seed, 0, ModeId.Frontier);
void test('all six incoming trade roads leave room for a rider and the lights turn with the street to each warden', () => {
  const roads = new Set<number>();
  for (const town of villages) {
    const map = scene();
    occupy(map, [], [town]);
    const entry = marketLane(town.biome, 0);
    roads.add(entry);
    for (let i = 40; i >= -2; i -= 0.5) {
      const p = onLand(seed, town, marketLane(town.biome, i), i);
      assert.ok(
        map.solids.every((q) => !beneath(q, p.x, p.z, 0.72)),
        town.name,
      );
      assert.ok(trail(p.x, p.z, town.biome) < 0.001, town.name);
    }
    const target = wardenAt(seed, town);
    let p = onLand(seed, town, -10.16, 164.27);
    for (let i = 0; i < 130 && metres(p, target) > 2.35; i++) {
      const path = litRoute(map, seed, p, target, town);
      assert.ok(path.length > 1, town.name);
      const next = alongRoute(path, 1.66);
      assert.ok(
        map.solids.every((q) => !beneath(q, next.x, next.z, 0.38)),
        town.name + ' ' + i,
      );
      p = onLand(seed, next, 0, 0);
    }
    assert.ok(metres(p, target) <= 2.35, town.name);
  }
  assert.equal(roads.size, 6);
});

void test('guide lights detour around cottages, find each shrine and respect every gate', () => {
  let bends = 0;
  for (const village of villages) {
    const { shrine, hunt } = villageTrail(seed, village);
    const map = scene();
    occupy(map, [], [village, shrine, hunt]);
    const post = circuitPost(seed, village);
    const gates = [post, ...circuitGates(seed, village)];
    const trips: [Point, Point][] = [
      [wardenAt(seed, village), shrine],
      [hunt, wardenAt(seed, village)],
    ];
    for (let j = 0; j < 12; j++) {
      trips.push([onLand(seed, village, 31 * Math.cos(j), 31 * Math.sin(j)), onLand(seed, village, 0, -2)]);
    }
    for (let j = 1; j < gates.length; j++) trips.push([gates[j - 1], gates[j]]);
    for (const [from, to] of trips) {
      const path = litRoute(map, seed, from, to);
      assert.ok(path.length > 1, village.name + ' ' + from.x + ',' + from.z + ' → ' + to.x + ',' + to.z);
      if (path.length > 2) bends++;
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1].at,
          b = path[j].at;
        assert.ok(
          !map.solids.some((q) => obstructs(a, b, q)),
          village.name + ' ' + a.x + ',' + a.z + ' → ' + b.x + ',' + b.z,
        );
      }
    }
  }
  assert.ok(bends > 0);
});

void test('a sealed destination never draws a line through the walls', () => {
  const to = { x: 0, y: 0, z: 0 };
  const from = { x: -12, y: 0, z: 0 };
  const walls = [-1, 1].flatMap((d) => [
    { kind: 'wall' as const, x: d * 4, y: 0, z: 0, w: 1, d: 8, h: 4 },
    { kind: 'wall' as const, x: 0, y: 0, z: d * 4, w: 8, d: 1, h: 4 },
  ]);
  assert.equal(
    detour(from, to, walls, () => 0),
    undefined,
  );
});

void test('the two wheel tracks meet at the edge of a signed chunk on level terrain', () => {
  const edge = (x: number, z: number, at: number) => {
    const mesh = build((s) => cartRuts(s, seed, { x, z }));
    const v = mesh.vertices;
    assert.ok(v.length > 0 && v.every(Number.isFinite));
    const ends: { x: number; z: number }[] = [];
    for (let i = 0; i < v.length; i += 8) {
      const x0 = x * field.chunk + v[i],
        z0 = z * field.chunk + v[i + 2];
      if (Math.abs(z0 - at) < 0.46 && Math.abs(x0) < 1.25) ends.push({ x: x0, z: z0 });
    }
    return ends;
  };
  const south = [...edge(-1, -1, 0), ...edge(0, -1, 0)];
  const north = [...edge(-1, 0, 0), ...edge(0, 0, 0)];
  // At z=0 the road rises 0.312 metres sideways per metre forward. Compare both edges
  // of both wheel marks in the plane normal to that curve.
  const norm = Math.hypot(1, 0.312);
  for (const d of [-1, 1])
    for (const side of [-1, 1]) {
      const x = (d * 0.837 + side * 0.132) / norm,
        z = -x * 0.312;
      for (const ends of [south, north])
        assert.ok(
          ends.some((p) => metres(p, { x, z }) < 0.00001),
          JSON.stringify({ x, z, ends }),
        );
    }
});

void test('a sealed keep leads its owner to the latch, then through the passage only after it opens', () => {
  const map = scene();
  const keep: Holding = {
    x: 0,
    y: 3,
    z: 0,
    owner: 'traveler',
    id: 'home',
    name: 'Home',
    level: 1,
    geometry: 1,
    hp: 2200,
    maxHp: 2200,
    parts: [],
  };
  function add(kind: VisiblePart['kind'], x: number, z: number, yaw = 0) {
    keep.parts.push({
      kind,
      id: keep.parts.length + 1,
      x,
      y: 0,
      z,
      yaw,
      tier: 1,
      variant: 0,
      hp: 400,
      maxHp: 400,
    });
  }
  add('gate', 0, 6);
  add('wall', 0, -6);
  for (const side of [-1, 1]) {
    for (const z of [-4, 0, 4]) add('wall', side * 6, z, Math.PI / 2);
    for (const z of [-6, 6]) add('wall', side * 4, z);
  }
  const from = { x: -3, z: -2, y: 3 },
    to = { x: 0, z: 16, y: 3 };
  occupy(map, [structuredClone(keep)], []);
  const guest = litRoute(map, seed, from, to);
  assert.equal(guest.length, 1);
  const trail = litRoute(map, seed, from, to, undefined, keep);
  const last = trail.at(-1)!;
  assert.equal(last.exit, true);
  assert.ok(last.dist > 6);
  assert.ok(last.at.z < 5.4 && last.at.z > 4 && Math.abs(last.at.x) < 0.01);
  const crosses = (path: typeof trail) =>
    path.some(
      (q, i) =>
        i > 0 &&
        map
          .spatial!.unique(from, 33)
          .some((w) => w.y < 4.4 && w.y + w.h > 3.45 && obstructs(path[i - 1].at, q.at, w)),
    );
  assert.equal(crosses(trail), false);
  assert.ok(!keep.parts[0].open);
  keep.parts[0].open = true;
  keep.geometry++;
  occupy(map, [keep], []);
  const next = litRoute(map, seed, from, to, undefined, keep);
  assert.deepEqual(next.at(-1)?.at, to);
  assert.equal(next.at(-1)?.exit, undefined);
  assert.equal(crosses(next), false);

  // A lowered deck reaches north from this same entrance. When raised the owner
  // must be shown a spot clear of its entire sweep, on either side.
  keep.parts[0] = { ...keep.parts[0], kind: 'drawbridge', z: 9.8, open: true };
  keep.geometry++;
  occupy(map, [structuredClone(keep)], []);
  for (const [a, b] of [
    [from, to],
    [to, from],
  ]) {
    const stop = litRoute(map, seed, a, b, undefined, keep).at(-1)!;
    assert.equal(stop.exit, true);
    assert.equal(onBridge(footprint(keep, keep.parts[0]), keep.parts[0].yaw, stop.at), false);
  }
  keep.parts[0].open = undefined;
  keep.geometry++;
  occupy(map, [keep], []);
  assert.deepEqual(litRoute(map, seed, to, from, undefined, keep).at(-1)?.at, from);
});
