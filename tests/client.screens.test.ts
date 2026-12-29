import { fixture } from './progress.fixture';
import { visibleGear } from '../apps/client/ui/builds/filter';
import { matchingEntries } from '../apps/client/ui/journal/filter';
import test from 'node:test';
import assert from 'node:assert/strict';
import { startChoice } from '../packages/contracts';
import { indoorMaps, indoorSiege } from '../packages/content';
import { ModeId } from '../packages/content/ids';
import { layout } from '../packages/content/layout';
import { matchingSites, missionChoice, scoutRoute } from '../apps/client/ui/world/destinations';
import { timelineBars } from '../apps/client/ui/results/timeline';
import { salePrices } from '../apps/client/ui/community/prices';

void test('mission selection recovers from headquarters and invalid indoor maps', () => {
  const choice = { ...startChoice(), difficulty: 1 };
  assert.deepEqual(missionChoice({ ...choice, mode: ModeId.Headquarters, map: 1 }), {
    ...choice,
    mode: ModeId.Campaign,
    map: 0,
  });
  const siege = { ...choice, mode: indoorSiege };
  assert.deepEqual(missionChoice({ ...siege, map: indoorMaps.length }), siege);
  assert.deepEqual(missionChoice({ ...siege, map: 1 }), { ...siege, map: 1 });
});

void test('site search includes matching rooms outside daily runs and respects favorites', () => {
  const query = '  ' + indoorMaps[0].name.toUpperCase() + ' ';
  assert.deepEqual(matchingSites([0], false, false, query, true).rooms, [0]);
  assert.deepEqual(matchingSites([0], false, true, query, true).rooms, []);
  assert.deepEqual(matchingSites([], true, false, query, true).ids, []);
  assert.deepEqual(matchingSites([0], true, false, query, true).ids, [0]);
  assert.deepEqual(matchingSites([0], false, false, '', true), { ids: [0], rooms: [] });
});

void test('scouting only shows a route length when the selected gate exists', () => {
  assert.deepEqual(scoutRoute(null, 0), { gates: undefined, selectedGate: -1, length: undefined });
  const terrain = layout(0);
  const route = scoutRoute(terrain, 0);
  assert.equal(route.selectedGate, 0);
  assert.ok(route.length && route.length > 0);
  assert.equal(route.gates?.length, terrain.lanes.length);
  assert.equal(scoutRoute(terrain, terrain.lanes.length).selectedGate, -1);
});

void test('the damage graph pads quiet intervals and groups long runs without losing the tail', () => {
  assert.deepEqual(timelineBars([], 0), { bars: [[0, 0]], peak: 1, step: 1 });
  assert.deepEqual(timelineBars([[1, 2]], 11).bars, [
    [1, 2],
    [0, 0],
  ]);
  const graph = timelineBars(
    Array.from({ length: 101 }, () => [1, 2]),
    1010,
  );
  assert.equal(graph.step, 2);
  assert.equal(graph.bars.length, 51);
  assert.equal(graph.peak, 6);
  assert.deepEqual(graph.bars.at(-1), [1, 2]);
  assert.equal(
    graph.bars.reduce((sum, [a, b]) => sum + a + b, 0),
    303,
  );
});

void test('market prices round the mean and keep the smallest sale visible', () => {
  const sales = salePrices([1, 500]);
  assert.equal(sales.low, 1);
  assert.equal(sales.high, 500);
  assert.equal(sales.average, 251);
  assert.equal(sales.height(1), '1%');
  assert.equal(sales.height(500), '100%');
  const empty = salePrices([]);
  assert.deepEqual([empty.low, empty.high, empty.average], [0, 0, 0]);
});

void test('the forge excludes escrow and gear sorting preserves the original inventory', () => {
  const { p } = fixture();
  const first = p.items[0];
  const escrow = { ...first, id: 'listed', location: 'escrow' as const, level: 99 };
  p.items = [first, escrow];
  const filters = { query: '', sort: 2, type: -1, tier: -1, location: 0, forge: false };
  assert.deepEqual(visibleGear(p, filters), [escrow, first]);
  assert.deepEqual(visibleGear(p, { ...filters, forge: true }), [first]);
  assert.deepEqual(visibleGear(p, { ...filters, query: '  FERN ' }), [first]);
  assert.deepEqual(p.items, [first, escrow]);
});

void test('codex search masks hidden achievements until discovered', () => {
  const { p } = fixture();
  const [entry] = matchingEntries(p, 'hidden achievement', 'Achievements', 1);
  assert.ok(entry);
  assert.ok(!matchingEntries(p, entry.name, 'Achievements', 0).includes(entry));
  p.collection = [entry.id];
  assert.deepEqual(matchingEntries(p, entry.name, 'Achievements', 3), [entry]);
  assert.ok(!matchingEntries(p, 'hidden achievement', 'Achievements', 1).includes(entry));
});
