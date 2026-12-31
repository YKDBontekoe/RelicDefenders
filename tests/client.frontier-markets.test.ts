import test from 'node:test';
import assert from 'node:assert/strict';
import { EnemyId } from '../packages/content/ids';
import { field, siteAt, biomes, type Site } from '../packages/content/frontier/land';
import { marketSign, villageRoads, signReach } from '../packages/content/frontier/villageRoads';
import { buildings } from '../packages/content/frontier/locations';
import { emptyEstate } from '../packages/content/frontier/estate';
import { metres } from '../packages/content/frontier/placement';
import { circuitPost, circuitRules } from '../packages/content/frontier/circuits';
import { tales } from '../packages/content/frontier/tales';
import { roadRules } from '../packages/content/frontier/roads';
import { signpost } from '../packages/content/frontier/trails';
import {
  chartThreat,
  landmarkBearing,
  guideToLandmark,
  markedSite,
  dismissGuide,
  followRoad,
  marketJunction,
  wayfinding,
} from '../apps/client/play/wayfinding';
import type { FrontierView, Player, FrontierPocket, Enemy } from '../packages/sim/types';

const seed = 47213;
void test('market directions find all six stable flags without needing a map or granting any waypoints', (t) => {
  t.after(dismissGuide);
  const estate = emptyEstate(),
    info = { estate } as FrontierPocket;
  let town = siteAt(seed, { x: 0, z: -4 })!;
  const ridden = new Set<number>();
  for (let i = 0; i < biomes.length; i++) {
    const w: FrontierView = {
      land: { seed, version: field.version },
      sites: [town],
      holdings: [],
      assaults: [],
      group: [],
      geometry: 1,
      now: 0,
    };
    const sign = marketSign(seed, town);
    const p = { ...sign, id: 'rider', riding: 1 } as Player;
    assert.ok(metres(p, town) > roadRules.reach + signReach);
    assert.ok(metres(p, circuitPost(seed, town)) > circuitRules.reach + signReach);
    for (const q of buildings(seed, town))
      assert.ok(
        Math.abs(q.x - sign.x) > q.w / 2 + 0.65 || Math.abs(q.z - sign.z) > q.d / 2 + 0.65,
        town.name + ' / ' + q.form,
      );
    assert.ok(!ridden.has(town.biome));
    ridden.add(town.biome);
    if (i === biomes.length - 1) break;
    // Finding a village without unlocking its waystone must also work for a rider.
    (estate.rides ??= [])[town.biome] = { ticks: 960, mount: 1 };
    const focus = marketJunction(w, p, estate)!;
    assert.equal(focus.name, 'Village roads');
    const target = focus.list[0].route!;
    assert.ok(!ridden.has(target.biome));
    assert.ok(followRoad(w, p, target).includes(target.name));
    assert.equal(marketJunction(w, p, estate)?.list[0].text, 'Dismiss guide');
    for (const progress of [0, 0.25, 0.5, 0.75]) {
      const at = { ...p, x: p.x + (target.x - p.x) * progress, z: p.z + (target.z - p.z) * progress };
      assert.equal(wayfinding(w, at, info, false)?.destination?.x, target.x);
      assert.equal(wayfinding(w, at, { ...info, combat: 1 }, false)?.destination, undefined);
    }
    assert.equal(wayfinding(w, { ...p, x: target.x, z: target.z - 2 }, info, false)?.destination, undefined);
    assert.equal(estate.waypoints.length, 0);
    town = target;
  }
  assert.equal(ridden.size, biomes.length);
});

void test('a sign points to a single market per biome, stays in bounds, and favors unvisited towns', () => {
  const e = emptyEstate();
  for (const x of [0, field.bounds - 638, -field.bounds + 618]) {
    const { village } = signpost(seed, { x, z: x });
    const trips = villageRoads(seed, village, e);
    assert.equal(trips.length, new Set(trips.map((q) => q.village.biome)).size);
    for (const q of trips) {
      assert.ok(Math.max(Math.abs(q.village.x), Math.abs(q.village.z)) < field.bounds);
      assert.ok(q.village.biome !== village.biome);
      assert.equal(q.distance, metres(village, q.village));
    }
  }
  const { village } = signpost(seed, field.spawn);
  const first = villageRoads(seed, village, e)[0].village;
  e.waypoints.push(first);
  assert.notEqual(villageRoads(seed, village, e)[0].village.biome, first.biome);
  e.waypoints = [];
  e.rewards.push(tales[first.biome].relic);
  assert.notEqual(villageRoads(seed, village, e)[0].village.biome, first.biome);
});

void test('the local chart hides concealed enemies and a private trail follows a moving wagon only while visible', (t) => {
  t.after(dismissGuide);
  const estate = emptyEstate(),
    info = { estate } as FrontierPocket;
  const p = { ...field.spawn, id: 'scout', state: 'alive' } as Player;
  const q: Site = { ...p, id: 'wagon-1', kind: 'caravan', name: 'Amber caravan', x: 58, biome: 0 };
  const w: FrontierView = {
    land: { seed, version: field.version },
    group: [],
    now: 1,
    sites: [q],
    holdings: [],
    assaults: [],
    geometry: 0,
  };
  const foe = { ...p, kind: EnemyId.Grunt, hp: 3, hidden: false } as unknown as Enemy;
  assert.equal(chartThreat(p, foe), true);
  assert.equal(chartThreat(p, { ...foe, hidden: true }), false);
  assert.equal(chartThreat(p, { ...foe, hp: 0 }), false);
  assert.equal(chartThreat(p, { ...foe, kind: EnemyId.TrainingDummy }), false);
  assert.equal(chartThreat(p, { ...foe, x: p.x + field.view }), false);
  const before = structuredClone(estate);
  guideToLandmark(p, q);
  assert.equal(markedSite(p.id), q.id);
  assert.equal(wayfinding(w, p, info, false)?.destination?.x, 58);
  w.sites = [{ ...q, x: 41 }];
  assert.equal(wayfinding(w, p, info, false)?.destination?.x, 41);
  assert.equal(wayfinding(w, { ...p, id: 'other' }, info, false)?.destination, undefined);
  w.sites = [];
  assert.equal(wayfinding(w, p, info, false)?.destination, undefined);
  assert.equal(markedSite(p.id), undefined);
  assert.deepEqual(estate, before);
});

void test('each destination arrow matches the direction of its north-up map pin', () => {
  const p = { x: -72.25, z: 17.625 };
  for (const [i, name] of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].entries()) {
    const yaw = (i * Math.PI) / 4;
    const q = { x: p.x + 29 * Math.sin(yaw), z: p.z + 29 * Math.cos(yaw) };
    const { direction, turn } = landmarkBearing(p, q);
    assert.equal(direction, name);
    assert.ok(Math.abs(Math.cos(turn + Math.PI / 4 - yaw) - 1) < 1e-8);
  }
  assert.equal(landmarkBearing(field.spawn, { x: -28, z: 16 }).direction, 'NW');
});
