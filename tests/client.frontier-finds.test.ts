import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyEstate } from '../packages/content/frontier/estate';
import { field, sitesNear } from '../packages/content/frontier/land';
import { metres } from '../packages/content/frontier/placement';
import {
  chartSites,
  guideToLandmark,
  findTreasure,
  trackingTreasure,
  markedSite,
  wayfinding,
  dismissGuide,
} from '../apps/client/play/wayfinding';
import type { FrontierView, FrontierPocket, Player } from '../packages/sim/types';
import { galleryEstate } from './frontier.gallery';
import { fieldFocus } from '../apps/client/play/fieldKit';
import { fixture } from './progress.fixture';
import { land } from './frontier.fixture';

void test('a table lights the nearest unsearched find, including beyond the current map and around occupied sites', (t) => {
  t.after(dismissGuide);
  const p = { ...field.spawn, id: 'owner' } as Player;
  const sites = sitesNear(land.seed, p, field.view);
  const available = sitesNear(land.seed, p, field.districts)
    .filter((q) => q.kind === 'treasure')
    .sort((a, b) => metres(p, a) - metres(p, b));
  const w: FrontierView = { land, sites, holdings: [], group: [], geometry: 1, assaults: [], now: 1 };
  const estate = emptyEstate(),
    info = { estate } as FrontierPocket;
  const target = () => wayfinding(w, p, info, false)?.destination;
  const begin = () => findTreasure(w, p, estate);
  assert.match(begin(), /Buried coffer/);
  assert.equal(markedSite('owner'), available[0].id);
  assert.equal(markedSite('other'), undefined);
  assert.ok(trackingTreasure('owner'));
  assert.match(begin(), /dismissed/);
  assert.equal(target(), undefined);
  for (const q of sites) estate.searched[q.id] = 2;
  const far = available.find((q) => metres(q, p) > field.view)!;
  begin();
  assert.deepEqual(target(), far);
  assert.equal(markedSite('owner'), far.id);
  Object.assign(p, { x: far.x + 18, y: far.y, z: far.z });
  w.sites = sitesNear(land.seed, p, field.view).filter((q) => q.id !== far.id);
  assert.notDeepEqual(target(), far);
  assert.notEqual(markedSite('owner'), far.id);
  dismissGuide();
  w.sites.push(far);
  begin();
  assert.deepEqual(target(), far);
  estate.searched[far.id] = 2;
  assert.equal(target(), undefined);
  assert.ok(!trackingTreasure('owner'));
  w.now = 2;
  begin();
  assert.deepEqual(target(), far);
  Object.assign(p, { x: far.x });
  assert.equal(target(), undefined);
  assert.ok(!trackingTreasure('owner'));
  assert.deepEqual(estate.waypoints, []);
});

void test('the desk receives the first prompt over a rug, and gives up the prompt during construction', (t) => {
  t.after(dismissGuide);
  const { p: profile } = fixture();
  const p = { x: 0, y: 3, z: 12.62, pitch: -0.112, yaw: 0, id: profile.id, state: 'alive' } as Player;
  const e = galleryEstate(land.seed, p.id, 200000000, true);
  const desk = e.castle!.parts.find((part) => part.kind === 'cartography')!;
  const w: FrontierView = {
    land,
    sites: sitesNear(land.seed, p, field.view),
    holdings: [],
    group: [],
    geometry: 1,
    assaults: [],
    now: 1,
  };
  const option = () => fieldFocus(w, p, e, profile)?.list[0];
  for (const pitch of [0, -0.112, -0.21]) {
    p.pitch = pitch;
    assert.equal(option()?.text, 'Find unopened treasure');
  }
  findTreasure(w, p, e);
  assert.equal(option()?.text, 'Dismiss treasure trail');
  desk.unfinished = true;
  assert.notEqual(option()?.tool, 'treasure');
});

void test('a private cache trail replaces the spent marker for its hero and ends when the claim expires', (t) => {
  t.after(dismissGuide);
  const p = { ...field.spawn, id: 'owner' } as Player;
  const camp = sitesNear(land.seed, p, field.view).find((q) => q.kind === 'camp')!;
  const site = { ...camp, cleared: true as const };
  const loot = { ...camp, name: 'Raider supplies' };
  const w: FrontierView = { land, sites: [site], holdings: [], group: [], geometry: 1, assaults: [], now: 1 };
  const estate = emptyEstate(),
    info = { estate, caches: [loot] } as FrontierPocket;
  const target = () => wayfinding(w, p, info, false)?.destination;
  const pin = chartSites(w, info.caches)[0];
  assert.equal(pin.kind, 'treasure');
  assert.equal(pin.name, loot.name);
  assert.deepEqual(chartSites(w), [site]);
  assert.equal(chartSites(w, info.caches).length, 1);
  guideToLandmark(p, pin);
  assert.deepEqual(target(), pin);
  delete info.caches;
  assert.equal(target(), undefined);
  assert.equal(markedSite(p.id), undefined);
  w.sites = [camp];
  guideToLandmark(p, camp);
  assert.deepEqual(target(), camp);
  w.sites = [site];
  assert.equal(target(), undefined);
  assert.equal(markedSite(p.id), undefined);
  const gift = chartSites(w, [{ ...loot, id: 'rescue/west/0' }]);
  assert.equal(gift.length, 2);
});
