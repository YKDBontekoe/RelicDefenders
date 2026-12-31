import test from 'node:test';
import assert from 'node:assert/strict';
import { field, elevation, sitesNear, type Cell } from '../packages/content/frontier/land';
import { bank, cartTrack, localAxis } from '../packages/content/frontier/geography';
import { castleRules, cores } from '../packages/content/frontier/rules';
import type { FrontierView } from '../packages/sim/types';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { type M, type V, T, ID, at, build, position } from '../apps/client/render/core/sculpt';
import { trail } from '../apps/client/render/world/fieldSurface';
import { grove } from '../apps/client/render/world/fieldGrove';
import { districtWaysides, nearbyWaysides, type Wayside } from '../apps/client/render/world/waysides';
import { sheepPose } from '../apps/client/render/world/waysideFlocks';
import { drawWaysides } from '../apps/client/render/world/waysideScenes';
import { rabbitRun } from '../apps/client/render/world/waysideWildlife';
import { grounded } from '../apps/client/render/world/waysideGround';

const seed = 47213;
const dist = (a: Cell, b: Cell) => Math.hypot(a.x - b.x, a.z - b.z);
const home = districtWaysides(seed, 0, 0);
const fold = home.find((p) => p.kind === 'fold')!;
const crafts = new Map<number, Wayside>();
const habitats = new Map<number, Wayside>();
for (let i = -1; i <= 1; i++)
  for (let j = -1; j <= 1; j++) {
    const trade = districtWaysides(seed, i, j).find((p) => p.kind === 'trade');
    if (trade) crafts.set(trade.biome, trade);
    const habitat = districtWaysides(seed, i, j).find(
      (p) => p.kind === 'wildlife' && p.biome === trade?.biome,
    );
    assert.ok(habitat, 'The fixture needs a wildlife location in district ' + i + ',' + j);
    habitats.set(habitat.biome, habitat);
  }

void test('working areas and roadside flocks leave the lanes, carts, landmarks and stable courses clear', () => {
  assert.equal(crafts.size, 6);
  for (const n of [seed, 0, 0xffffffff]) {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const stops = districtWaysides(n, i, j);
        for (const q of stops) {
          const { x, z, biome, radius } = q;
          const u = localAxis(x, field.districts),
            v = localAxis(z, field.districts);
          assert.ok(trail(x, z, biome) > radius + 3);
          assert.ok(cartTrack(u, v) > radius + 5);
          assert.ok(bank(biome, u, v) > radius);
          for (const other of stops) if (q !== other) assert.ok(dist(q, other) > radius + other.radius);
          for (const site of sitesNear(n, q, 40)) {
            if (site.kind === 'settlement')
              assert.ok(
                Math.max(Math.abs(x - site.x), Math.abs(z - site.z)) > radius + castleRules.settlementMargin,
              );
            assert.ok(dist(q, site) > radius + 10);
          }
        }
      }
  }
  assert.deepEqual(
    districtWaysides(seed, 0, 0),
    home,
    'revisiting a district after eviction restores the same stops',
  );
});

void test('hares land before turning and the animals of all six regions pause with reduced motion', () => {
  assert.equal(habitats.size, 6);
  for (const q of habitats.values()) {
    const species = ['hare', 'fox', 'hare', 'fox', 'hare', 'heron'][q.biome];
    const key = 'wayside/' + species + '/' + q.biome;
    const shot = frame(q, 0.63);
    assert.equal(shot.get(key)?.length, 2);
    assert.notDeepEqual(shot, frame(q, 4.23));
    assert.deepEqual(frame(q, 0.63, true), frame(q, 4.23, true));
  }
  for (let n = 0; n <= 120; n++) {
    const p = rabbitRun(n * 0.1);
    assert.ok(Math.abs(p.x) < 1.76 && p.lift >= 0 && p.lift < 0.39);
    if (Math.abs(p.yaw) !== Math.PI / 2) assert.equal(p.lift, 0);
    if (n % 5 === 0) assert.equal(p.lift, 0);
  }
});

void test('the Greenvale farm keeps its barley entrance, orchard aisle and cross lane free of wild trunks', () => {
  const lens = new Director();
  lens.eye = [-51, 6, -108];
  const world: FrontierView = {
    land: { seed, version: field.version },
    group: [],
    holdings: [],
    assaults: [],
    sites: [],
    geometry: 0,
    now: 0,
  };
  const e = { camera: lens, time: 0, dt: 1 / 60, resolution: 1, mood: DAY, low: false };
  const shapes = new Set<string>();
  const stage: Stage = {
    draw(key, _model, m = ID) {
      shapes.add(key.split('/')[0]);
      if (!key.startsWith('wild')) return;
      const v = m[11] + 76,
        u = m[3] + 51 + 0.157 * v;
      const lane = Math.abs(u) < 2 && Math.abs(v) < 25;
      const cross = Math.abs(v) < 1.6 && Math.abs(u) < 29;
      const entrance = Math.abs(u) < 27 && Math.abs(v) > 21 && Math.abs(v) < 25;
      assert.equal(lane || cross || entrance, false, key + ' blocks the farm at ' + m[3] + ',' + m[11]);
    },
    light() {},
  };
  for (const x of [-2, -1])
    for (const z of [-3, -2]) {
      grove(stage, world, { x, z }, lens, e);
    }
  assert.ok(shapes.has('crop') && shapes.has('wildtree'));
});

void test('previewing a claim clears the fold, as do built parcels, ruins and moving encounters', () => {
  const world: FrontierView = {
    land: { seed, version: field.version },
    group: [],
    holdings: [],
    assaults: [],
    sites: [],
    geometry: 0,
    now: 0,
  };
  const entry = field.spawn;
  const visible = (preview?: Cell) => nearbyWaysides(world, entry, preview).some((p) => p.kind === 'fold');
  assert.equal(visible(), true);
  assert.equal(visible(entry), false);
  assert.equal(visible(), true);
  for (const [i, level] of cores.entries()) {
    world.holdings = [
      {
        x: fold.x + level.radius + 2,
        y: 3,
        z: fold.z,
        level: i + 1,
        name: 'Test',
        id: 'site',
        owner: 'owner',
        hp: 1,
        maxHp: 1,
        geometry: 1,
        parts: [],
      },
    ];
    assert.equal(visible(), false);
    world.holdings[0].ruinsUntil = 60000;
    assert.equal(visible(), false);
    world.holdings[0].x += 20;
    assert.equal(visible(), true);
  }
  world.holdings = [];
  for (const kind of ['rift', 'caravan'] as const) {
    world.sites = [{ x: fold.x, y: 3, z: fold.z, kind, id: 'temporary', name: kind, biome: 0 }];
    assert.equal(visible(), false);
  }
  world.sites = [];
  assert.equal(visible(), true);
});

const meshes = new Set<string>();
function frame(q: Wayside, time: number, still = false, low = false) {
  const lens = new Director();
  lens.eye = [q.x, elevation(seed, q.x, q.z) + 2, q.z - 11];
  lens.forward = [0, 0, 1];
  const draws = new Map<string, M[][]>();
  const stage: Stage = {
    draw(key, model, root = ID, _color, _opacity, _layer, joints, detail = 1) {
      const address = key + '/' + detail;
      if (!meshes.has(address)) {
        const mesh = typeof model === 'function' ? build(model, detail) : model;
        assert.ok(mesh.indices.length > 0 && mesh.vertices.every(Number.isFinite), address);
        meshes.add(address);
      }
      const matrices = [root, ...(joints ?? []).map((m) => m ?? root)];
      for (const matrix of matrices) if (matrix) assert.ok(matrix.every(Number.isFinite), key);
      if (!draws.has(key)) draws.set(key, []);
      draws.get(key)!.push(matrices);
    },
    light() {},
  };
  drawWaysides(stage, lens, { camera: lens, time, dt: 1 / 60, resolution: 1, mood: DAY, low, still }, seed, [
    q,
  ]);
  return draws;
}

void test('the six market roads show local work and the flock keeps still with reduced motion', () => {
  const forms = ['skep', 'bower', 'runners', 'kiln', 'kite/2', 'nets'];
  for (const q of [fold, ...crafts.values()]) {
    const shape = q === fold ? 'dovecote' : forms[q.biome];
    const a = frame(q, 0.173);
    assert.ok(a.has('wayside/' + shape), shape);
    assert.ok(a.has('wayside/worker/' + (q === fold ? 6 : q.biome)));
    assert.ok(a.has('wayside/bird/0') || a.has('wayside/bird/1'));
    assert.notDeepEqual(a, frame(q, 2.351));
    assert.deepEqual(frame(q, 1, true, true), frame(q, 11, true, true));
  }
  const pasture = frame(fold, 2.744);
  assert.equal(pasture.get('wayside/ewe')?.length, 2);
  assert.equal(pasture.get('wayside/lamb')?.length, 2);
  const posts = pasture.get('wayside/post')!.map(([m]) => position(m));
  for (const [m] of pasture.get('wayside/rail')!) {
    for (const p of [at(m, [0, 0, 0]), at(m, [0, 1, 0])]) {
      assert.ok(
        posts.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 1e-6 && p[1] > q[1] && p[1] < q[1] + 1),
      );
    }
  }
});

void test('all four hooves touch their terrain triangles before and after the spring', () => {
  const feet: V[] = [
    [-0.187, 0, 0.331],
    [0.187, 0, 0.331],
    [-0.187, 0, -0.348],
    [0.187, 0, -0.348],
  ];
  for (const [x, z] of [
    [-5, 3],
    [34, -138],
    [-208, -187],
    [480, -111],
  ])
    for (const scale of [0.711, 1.074]) {
      const atTime = (t: number) =>
        sheepPose(seed, T(x, elevation(seed, x, z), z, -0.89, 0, 0, scale), scale, t, true);
      for (const [t, h] of [
        [1, 0],
        [3.06, 0],
        [3.295, 0.36],
        [3.53, 0],
        [7.993, 0],
      ]) {
        const pose = atTime(t);
        for (const [i, hoof] of feet.entries()) {
          const [u, y, v] = at(pose[2 + i], hoof);
          assert.ok(Math.abs(y - elevation(seed, u, v) - h) < 1e-7);
        }
      }
    }
});

void test('rigid footprints follow the two signed grades of their own terrain triangle', () => {
  let extreme = 0;
  for (const [x, z] of [
    [-118.84, -90.79],
    [93.16, 105.21],
    [-222.84, 57.21],
    [453.16, -46.79],
  ]) {
    for (const yaw of [-2.56, -0.39, 0.38, 1.58, 2.139]) {
      const m = grounded(seed, T(x, elevation(seed, x, z), z, yaw, 0, 0, 1.168), 0.111, 0.275);
      for (const a of [-0.111, 0.111])
        for (const b of [-0.275, 0.275]) {
          const [u, y, v] = at(m, [a, 0, b]);
          extreme = Math.max(extreme, Math.abs(y - m[7]));
          assert.ok(Math.abs(y - elevation(seed, u, v)) < 1e-7);
        }
    }
  }
  assert.ok(extreme > 0.01);
});

void test('each fish kite stays tethered from its spool to the windward tip', () => {
  for (const t of [0.21, 0.71, 2.57, 5, 9.86]) {
    const p = frame(crafts.get(4)!, t);
    let anchor = at(p.get('wayside/reel/2')![0][0], [0, 1.118, 0]);
    const lines = p.get('wayside/tether')!;
    assert.equal(lines.length, 3);
    for (const [i, [m]] of lines.entries()) {
      assert.deepEqual(position(m), anchor);
      anchor = position(p.get('wayside/kite/' + i)![0][0]);
      const tip = at(m, [0, 1, 0]);
      assert.ok(tip.every((a, k) => Math.abs(a - anchor[k]) < 1e-6));
    }
  }
});
