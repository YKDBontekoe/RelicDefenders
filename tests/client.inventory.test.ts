import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReward,
  bagSpace,
  capacity,
  dropId,
  dropFromRun,
  economy,
  salvageTotal,
  salvageYield,
  type Gear,
} from '../packages/progression';
import { compareGear, compareTarget } from '../apps/client/play/pickups';
import { upgradesHero, verdict } from '../apps/client/ui/builds/verdict';
import { inventoryFilters, inventoryKey, storageWarning, visibleGear } from '../apps/client/ui/builds/filter';
import { fixture, reward, drop } from './progress.fixture';

void test('recent equipment follows the last recorded run through checkpoint delivery and storage changes', () => {
  const { p, ctx } = fixture();
  const recent = () => visibleGear(p, { ...inventoryFilters(null), forge: false, recent: 'mission' });
  assert.deepEqual(recent(), []);
  const first = reward(p);
  const run = first.config.runId;
  first.loot = [drop(p, { id: dropId(run, 1) })];
  applyReward(p, first, ctx);
  assert.equal(recent().length, 1);
  const next = 'cabba9e0-0000-4000-8000-0000ffffffff';
  const delivery = reward(p, {
    config: { ...first.config, runId: next },
    loot: [drop(p, { id: dropId(next, 1) })],
  });
  assert.equal(delivery.loot[0].id, 'cabba9e0-0000-4000-8000-000000000000');
  applyReward(p, { ...delivery, result: 'checkpoint' }, ctx);
  assert.equal(recent()[0].sourceDrop, first.loot[0].id);
  applyReward(p, { ...delivery, loot: [drop(p, { id: dropId(next, 2) })] }, ctx);
  const items = recent();
  assert.equal(items.length, 2);
  items[0].location = 'vault';
  items[1].location = 'overflow';
  assert.deepEqual(recent(), items);
  p.items.splice(p.items.indexOf(items[0]), 1);
  assert.deepEqual(recent(), [items[1]]);
  assert.ok(dropFromRun('example', dropId('example', 5)));
  assert.ok(!dropFromRun('example', dropId('example-extra', 5)));
});

void test('latest equipment includes deliveries from outside missions and ignores starter kits', () => {
  const { p } = fixture();
  const browse = (location = 0) =>
    visibleGear(p, { ...inventoryFilters(null), location, forge: false, recent: 'latest' });
  assert.deepEqual(browse(), []);
  const gear = Array.from({ length: 22 }, (_, i): Gear => ({
    ...p.items[0],
    starter: false,
    id: 'delivery-' + i,
    location: i === 1 || i === 20 ? 'vault' : 'bag',
  }));
  p.items.push(...gear, { ...p.items[0], id: 'new-hero-starter' });
  assert.deepEqual(browse(), gear.slice(-20).reverse());
  assert.deepEqual(browse(3), [gear[20]]);
  assert.equal(p.items.at(-1)?.id, 'new-hero-starter');
});

void test('inventory preferences validate filters and isolate accounts and realms', () => {
  const { p } = fixture();
  const saved = { type: 12, tier: 2, location: 4, sort: 3, query: 'Tower' };
  assert.deepEqual(inventoryFilters(saved), saved);
  assert.deepEqual(
    inventoryFilters({ query: 42, type: 1, tier: -3, sort: 5, location: 6 }),
    inventoryFilters(null),
  );
  assert.notEqual(inventoryKey(p), inventoryKey({ ...p, realm: 'seasonal' }));
  assert.notEqual(inventoryKey(p), inventoryKey({ ...p, id: 'another' }));
  assert.equal(
    new Set([
      inventoryKey(p),
      inventoryKey(p, 'latest'),
      inventoryKey(p, 'mission'),
      inventoryKey(p, 'source'),
    ]).size,
    4,
  );
  assert.notEqual(inventoryKey(p, 'mission'), inventoryKey({ ...p, realm: 'seasonal' }, 'mission'));
});

void test('storage alerts use current vault capacity, ignore season mail and preserve the overflow lock', () => {
  const { p } = fixture();
  const add = (location: Gear['location'], n: number) => {
    for (let i = 0; i < n; i++) p.items.push({ ...p.items[0], location, id: location + p.items.length });
  };
  add('season', 400);
  const threshold = Math.floor(capacity(p) * 0.1);
  add('bag', bagSpace(p) - threshold - 1);
  assert.equal(storageWarning(p), '');
  add('bag', 1);
  assert.match(storageWarning(p), /nearly full/);
  add('bag', threshold);
  assert.match(storageWarning(p), /Bag full/);
  add('overflow', economy.storage.overflow - 1);
  assert.match(storageWarning(p), /1 more/);
  add('overflow', 1);
  assert.match(storageWarning(p), /Clear 1/);
});

void test('deck comparison can target either hand without changing equipment', () => {
  const { p, h } = fixture();
  const gear = { ...p.items[0], id: 'ground', level: 50 };
  const before = structuredClone(p);
  for (const slot of [0, 1]) {
    const view = compareGear(p, { id: h.id, weapon: 0 }, gear, slot);
    assert.equal(view?.slot, slot);
    assert.equal(view?.worn?.id, h.gear[slot] ?? undefined);
  }
  assert.equal(compareGear(p, { id: h.id, weapon: 0 }, gear, 2), undefined);
  assert.deepEqual(p, before);
});

void test('the comparison picks an empty position before the lowest-level item and shows both totals', () => {
  const { p, h } = fixture();
  const ring = { ...p.items[0], slot: 8, weapon: -1, affixes: [], effects: [], sockets: [] };
  const gold = { ...ring, id: 'gold', level: 40 };
  const iron = { ...ring, id: 'iron', level: 12 };
  const found = { ...ring, id: 'found', level: 30 };
  p.items.push(gold, iron, found);
  h.gear[8] = gold.id;
  assert.equal(compareTarget(p, h, found)?.slot, 9);
  h.gear[9] = iron.id;
  assert.equal(compareTarget(p, h, found)?.worn?.id, iron.id);
  const view = compareGear(p, { id: h.id, weapon: 0 }, found, -1)!;
  assert.ok(view.changes.length > 0);
  for (const { value, before, after } of view.changes) {
    assert.ok(value > 0);
    assert.ok(Math.abs(after - before - value) < 0.01);
  }
});

void test('only a change without any loss is called an upgrade', () => {
  const up = { value: 4 },
    down = { value: -2 };
  assert.equal(verdict([up, up], false, false).title, 'Upgrade');
  assert.equal(verdict([up, down], false, false).title, 'Trade-off');
  assert.equal(verdict([up], false, true).title, 'Trade-off');
  assert.equal(verdict([down], false, false).title, 'Weaker');
  assert.equal(verdict([], false, false).title, 'No difference');
});

void test('an arrow marks an item only when nothing gets worse for that hero', () => {
  const { p, h } = fixture();
  const plain = { ...p.items[0], slot: 2, weapon: -1, affixes: [], effects: [], sockets: [], level: 20 };
  const regen = { stat: 'regen' as const, value: 5, min: 1, max: 9, locked: false, masterwork: 0 };
  const worn = { ...plain, id: 'worn', affixes: [regen] };
  const better = { ...worn, id: 'better', level: 40 };
  const tradeOff = { ...plain, id: 'trade-off', tier: 6, level: 40 };
  p.items.push(worn, better, tradeOff);
  h.gear[2] = worn.id;
  assert.ok(upgradesHero(p, h, better));
  assert.ok(!upgradesHero(p, h, tradeOff), 'Higher rarity and level still lose the regeneration.');
  assert.ok(!upgradesHero(p, h, worn));
  assert.ok(!upgradesHero(p, h, { ...better, id: 'theirs', sockets: ['unknown rune'] }));
});

void test('salvage total matches single-item yields including starter gear', () => {
  const { p } = fixture();
  const gear = { ...p.items[0], starter: false, tier: 5, region: 1 };
  const one = salvageYield(gear);
  assert.deepEqual(salvageTotal([gear, gear, { ...gear, starter: true }]), {
    essence: 2 * one.essence,
    crystals: 2 * one.crystals,
    materials: { 1: 2 * one.quantity },
  });
});
