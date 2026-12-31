import assert from 'node:assert/strict';
import test from 'node:test';
import { Director } from '../apps/client/render/core/camera';
import { DAY, type Stage } from '../apps/client/render/core/pipeline';
import { at, build, type M, type V, point, T } from '../apps/client/render/core/sculpt';
import { J } from '../apps/client/render/actors/costumes';
import { handwork } from '../apps/client/render/world/instruments';
import { craftDisplay } from '../apps/client/render/world/villageCrafts';
import { marketBirds, feeding } from '../apps/client/render/world/villageFlock';
import { houseModel, stallFloor } from '../apps/client/render/world/villageHouses';
import { stableHands } from '../apps/client/render/world/villageLife';
import { marketCorner, marketDay } from '../apps/client/render/world/villageMarket';
import { regionStyle } from '../apps/client/render/world/regions';
import { circuitGates } from '../packages/content/frontier/circuits';
import { biomes, elevation, field, sitesNear, type Site } from '../packages/content/frontier/land';
import { buildings, landmarkSolids, tether } from '../packages/content/frontier/locations';
import { tales } from '../packages/content/frontier/tales';
import { wardenAt } from '../packages/content/frontier/trails';
import { marketSign } from '../packages/content/frontier/villageRoads';
import { beneath } from '../packages/content/layout';

const seed = 47213;
const sites = sitesNear(seed, field.spawn, 950);
const towns = tales.map((t) => sites.find((q) => q.name === t.home)!);

function frame(q: Site, time: number, still: boolean) {
  const camera = new Director();
  camera.eye = [q.x, q.y + 1.9, q.z - 14];
  const e = { camera, time, dt: 1 / 60, resolution: 1, mood: DAY, low: false, still };
  const rigs = new Map<string, (M | undefined)[]>();
  const stage: Stage = {
    light() {},
    draw(key, _recipe, _root, _color, _alpha, _layer, joints) {
      if (joints) rigs.set(key, joints);
    },
  };
  const stable = buildings(seed, q).find((p) => p.form === 'stable')!;
  marketDay(stage, camera, e, q, seed);
  stableHands(stage, stable, e, true);
  marketBirds(stage, camera, e, q, seed);
  return rigs;
}

void test('all six workshops keep the riding gates, west street, wardens and both market approaches clear', () => {
  const displays = new Set<number>();
  for (const q of towns) {
    const shop = marketCorner(seed, q);
    const blocked = landmarkSolids(seed, q);
    const passages = [wardenAt(seed, q), tether(seed, q), marketSign(seed, q), ...circuitGates(seed, q)];
    for (const p of [
      shop.worker,
      shop.guest,
      at(shop.root, [1.549, 0, 1.188]),
      at(shop.root, [-1.549, 0, 1.188]),
    ]) {
      assert.ok(Math.abs(elevation(seed, p[0], p[2]) - p[1]) < 0.032, q.name + ' ground');
      assert.ok(
        blocked.every((s) => !beneath(s, p[0], p[2], 0.61)),
        q.name + ' buildings',
      );
      assert.ok(
        passages.every((s) => Math.hypot(s.x - p[0], s.z - p[2]) > 1.76),
        q.name + ' routes',
      );
      assert.ok(p[0] - q.x > 2.45 && p[2] - q.z < -4.43, q.name + ' market');
    }
    for (const detail of [0, 1]) {
      const mesh = build((s) => craftDisplay(s, q.biome), detail);
      assert.ok(mesh.vertices.length && mesh.vertices.every(Number.isFinite));
      if (detail) displays.add(mesh.vertices.length);
    }
  }
  assert.equal(displays.size, towns.length);
});

void test('workers, customers and grooms keep their tools in motion and respect reduced motion', () => {
  for (const q of towns) {
    const first = frame(q, 0.12, false);
    const next = frame(q, 1.82, false);
    const shop = marketCorner(seed, q);
    for (const name of ['village/artisan/' + q.biome, 'visitor/' + shop.helper, 'village/groom']) {
      const tool = first.get(name)?.[handwork.main];
      assert.ok(tool && tool.every(Number.isFinite), q.name + ' ' + name);
      assert.notDeepEqual(next.get(name)?.[handwork.main], tool);
    }
    assert.deepEqual(frame(q, 4.1, true), frame(q, 14.4, true));
  }
});

void test('the local charms swing about their hooks above the warden and the riding lane', () => {
  for (const q of towns) {
    const key = 'village/garland/' + q.biome;
    const rig = frame(q, 0, false).get(key)!;
    const next = frame(q, 1.64, false).get(key)!;
    assert.equal(rig.length, 6);
    for (let i = 1; i < rig.length; i++) {
      const hook: V = [0, 0, 0];
      const tip: V = [0, -0.8, 0];
      assert.deepEqual(at(rig[i]!, hook), at(next[i]!, hook));
      assert.notDeepEqual(at(rig[i]!, tip), at(next[i]!, tip));
      assert.ok(at(rig[i]!, tip)[1] > q.y + 3.6);
    }
  }
});

void test('the handler holds the apple basket with both hands and every hoof meets the stable floor', () => {
  for (const q of towns) {
    const stable = buildings(seed, q).find((p) => p.form === 'stable')!;
    const style = regionStyle(biomes[q.biome].region);
    const mesh = build((s) => houseModel(s, stable, style, tales[q.biome].hue, q.biome), 1);
    assert.ok(mesh.vertices.some((v, i) => i % 8 === 1 && Math.abs(v - stallFloor) < 1e-5));
    const root = T(...point(stable), stable.yaw);
    const deck = at(root, [0, stallFloor, 0])[1];
    for (const time of [0, 0.91, 2.426, 3.8]) {
      const actors = frame(q, time, false);
      const pose = actors.get('village/groom')!;
      for (const [side, hand] of [
        [-1, J.handL],
        [1, J.handR],
      ]) {
        const handle = at(pose[handwork.main]!, [side * 0.299, 0.015, 0]);
        const wrist = at(pose[hand]!, [0, 0, 0]);
        assert.ok(Math.hypot(...handle.map((n, i) => n - wrist[i])) < 1e-5);
      }
      const horse = actors.get('frontier/steed/0')!;
      for (const limb of [6, 10, 14, 18]) {
        const [x, y, z] = at(horse[limb]!, [0, 0, 0]);
        assert.ok(
          Math.abs(deck - y) < 1e-5 &&
            Math.abs(stable.x - x) < stable.w / 2 &&
            Math.abs(stable.z - z) < stable.d / 2,
          q.name,
        );
      }
    }
  }
});

void test('feeding birds stop to peck with a planted foot and follow the verge clear of the race and the road', () => {
  for (const q of [towns[0], towns[1], towns[5]]) {
    const obstacles = landmarkSolids(seed, q);
    let pecked = false;
    for (let i = 0; i < 210; i++) {
      const t = i / 10;
      const flock = [0, 1, 2].map((j) => feeding(t, j));
      for (const p of flock) {
        assert.ok(obstacles.every((s) => !beneath(s, q.x + p.x, q.z + p.z, 0.364)));
        assert.ok(flock.every((f) => f === p || Math.hypot(f.x - p.x, f.z - p.z) > 0.552));
        if (p.peck > 0) assert.equal(p.pace, 0);
      }
      if (i % 10 && flock[0].peck < 0.92) continue;
      const bird = frame(q, t, false).get(q.biome === 5 ? 'village/duck' : 'village/hen')!;
      const tip: V = [0, 0.167, 0.335];
      const beak = at(bird[1]!, tip);
      assert.ok(beak[1] >= q.y);
      assert.ok(Math.abs(Math.min(bird[4]![7], bird[5]![7]) - q.y - 0.019 * 1.129) < 0.001);
      if (beak[1] - q.y < 0.082) pecked = true;
    }
    assert.ok(pecked);
  }
});
