import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReward,
  bagSpace,
  buildHero,
  canTrade,
  capacity,
  categories,
  compatibleCurse,
  curseStats,
  curses,
  itemStats,
  outcomes,
  resale,
  sealOutcome,
  sealQuote,
  seals,
  setEquipment,
  tiers,
  toLoadout,
  unseal,
  validateMerchant,
  vend,
} from '../packages/progression';
import { SlotId } from '../packages/progression/catalog';
import { FacilityId } from '../packages/content';
import { initPhysics, Mission } from '../packages/sim';
import { parseAction } from '../packages/db/validation';
import { validateStation } from '../apps/server/stations';
import { compareGear } from '../apps/client/play/pickups';
import { config } from './sim.fixture';
import { fixture, reward } from './progress.fixture';

void test('the seven published seal weights cover every bin and every curse has a compatible partner', () => {
  validateMerchant();
  const exact = outcomes.map(() => 0);
  for (let i = 0; i < 1000; i++) exact[sealOutcome(i / 1000)]++;
  assert.deepEqual(exact, [150, 250, 300, 180, 90, 25, 5]);
  assert.throws(() => sealOutcome(1));
  assert.equal(compatibleCurse([0], 3), false);
  assert.equal(compatibleCurse([0], 0), false);
  for (const [id, curse] of curses.entries()) {
    assert.ok(curses.some((_, other) => compatibleCurse([id], other)));
    assert.ok(Object.values(curse.stats).some((n) => n > 0) && Object.values(curse.stats).some((n) => n < 0));
  }
});

void test('simulated sales follow the advertised odds and remove gold at every outcome', (t) => {
  const { p, ctx, h } = fixture();
  const count = 30_000,
    tallies = outcomes.map(() => 0);
  let spend = 0,
    returned = 0;
  const seen = new Set<number>();
  for (let i = 0; i < count; i++) {
    h.level = (i % 100) + 1;
    const category = i % categories.length,
      band = i % seals.length;
    const { request, min, max } = sealQuote(p, category, band);
    p.money.gold = request.price;
    unseal(p, request, ctx);
    const gear = p.items.at(-1)!;
    const m = gear.merchant!;
    tallies[m.outcome]++;
    assert.equal(p.money.gold, 0);
    assert.ok(gear.bound && !canTrade(gear));
    assert.ok(gear.level >= min && gear.level <= max && gear.level <= 100);
    assert.ok(categories[category].slots.includes(gear.slot));
    const spec = outcomes[m.outcome];
    assert.ok(gear.tier >= spec.low && gear.tier <= spec.high);
    assert.equal(gear.affixes.length, tiers[gear.tier].affixes);
    assert.equal(m.curses.length, spec.curses);
    m.curses.forEach((id, j) => {
      assert.ok(compatibleCurse(m.curses.slice(0, j), id));
      seen.add(id);
    });
    const buyback = resale(gear);
    assert.ok(buyback > 0 && buyback < request.price);
    vend(p, { type: 'vend', item: gear.id });
    assert.equal(p.money.gold, buyback);
    assert.equal(p.lastUnseal, undefined);
    spend += request.price;
    returned += buyback;
  }
  for (const [id, n] of tallies.entries()) {
    const rate = outcomes[id].weight / 1000;
    assert.ok(Math.abs(n - count * rate) < 5 * Math.sqrt(count * rate * (1 - rate)));
  }
  assert.equal(seen.size, curses.length);
  t.diagnostic(JSON.stringify({ count, tallies, spend, returned, net: spend - returned }));
});

void test('unknown, stale, unaffordable, full, remote and forged merchant requests fail safely', () => {
  const { ctx, p, act } = fixture();
  const { request } = sealQuote(p, 0, 0);
  assert.ok(request.price < sealQuote(p, 1, 0).request.price);
  assert.ok(request.price < sealQuote(p, 0, 1).request.price);
  for (const a of [request, { type: 'vend', item: p.items[0].id }]) {
    assert.deepEqual(parseAction(a), a);
    for (const id of [undefined, FacilityId.Marketplace, FacilityId.Blacksmith])
      assert.throws(() => validateStation(id, 'act', a), /Cursed Merchant/);
    validateStation(FacilityId.CursedMerchant, 'act', a);
  }
  for (const changes of [
    { price: -1 },
    { revision: 1.5 },
    { category: categories.length },
    { band: seals.length },
    { tier: 7 },
    { outcome: 6 },
    { curses: [0] },
  ])
    assert.throws(() => parseAction({ ...request, ...changes }));
  assert.throws(() => act({ ...request, price: 1 }), /changed/);
  assert.throws(() => act({ ...request, revision: 1 }), /changed/);
  p.money.gold = request.price - 1;
  assert.throws(() => act(request), /Requires/);
  assert.equal(p.money.gold, request.price - 1);
  p.money.gold = request.price;
  const base = p.items[0];
  for (let i = 0; i < capacity(p); i++) p.items.push({ ...base, id: ctx.uuid(), location: 'bag' });
  assert.equal(bagSpace(p), 0);
  assert.throws(() => act(request), /Bag full/);
  assert.equal(p.money.gold, request.price);
  assert.equal(p.lastUnseal, undefined);
  applyReward(p, reward(p, { result: 'pickup' }), ctx);
  assert.equal(p.items.at(-1)!.location, 'overflow');
});

void test('bound gear can be removed normally but a sale cannot consume a saved, socketed or locked piece', () => {
  const { p, h, act } = fixture();
  const { request } = sealQuote(p, 3, 0);
  act(request);
  const item = p.items.at(-1)!;
  const sale = { type: 'vend', item: item.id } as const;
  item.favorite = true;
  assert.throws(() => act(sale), /Unlock/);
  item.favorite = false;
  item.sockets.push('socketed');
  assert.throws(() => act(sale), /socketed/);
  item.sockets.pop();
  setEquipment(p, h, SlotId.Chest, item.id);
  assert.throws(() => act(sale), /Unequip/);
  act({ type: 'loadout', hero: h.id, index: 0, op: 'save' });
  setEquipment(p, h, SlotId.Chest, null);
  assert.throws(() => act(sale), /saved builds/);
  act({ type: 'loadout', hero: h.id, index: 0, op: 'delete' });
  act(sale);
  assert.throws(() => act(sale), /Unknown/);
  assert.ok(p.money.gold < 400);
});

void test('curses on weapons project once into a real multiplayer mission, including their penalty', async () => {
  await initPhysics();
  const { p, h, ctx } = fixture(),
    before = buildHero(p, h);
  const { request } = sealQuote(p, 1, 0);
  unseal(p, request, { ...ctx, merchant: () => 0.9999 });
  const gear = p.items.at(-1)!;
  gear.merchant!.curses = [0, 5];
  const preview = compareGear(p, { id: h.id, weapon: 0 }, gear)!;
  assert.equal(preview.changes.find((c) => c.stat === 'health')?.value, -30);
  setEquipment(p, h, 0, gear.id);
  const build = buildHero(p, h);
  assert.equal(build.stats!.health, (before.stats!.health ?? 0) - 30);
  assert.equal(build.stats!.towerSpeed, (before.stats!.towerSpeed ?? 0) + 80);
  assert.equal(build.stats!.towerHealth, (before.stats!.towerHealth ?? 0) - 40);
  assert.equal(itemStats(p, gear).damage, (build.weapons[0].stats!.damage ?? 0) + 60);
  assert.deepEqual(curseStats([gear, gear]), curseStats([gear]));
  const game = new Mission(config());
  try {
    game.join('wearer', 'Fern', toLoadout(p));
    game.join('ally', 'Hazel', [before]);
    game.step();
    const [wearer, ally] = game.snapshot().players;
    assert.ok(wearer.deck[0].maxHp > 0 && wearer.deck[0].maxHp < ally.deck[0].maxHp);
    assert.ok(!JSON.stringify(game.snapshot()).includes(gear.id));
  } finally {
    game.dispose();
  }
  setEquipment(p, h, 0, h.gear[0] === gear.id ? p.items[0].id : null);
  assert.deepEqual(buildHero(p, h).stats, before.stats);
});

void test('equipping a second copy, reaching a cap and removing gear recalculate the shown and applied changes', () => {
  const { p, h, ctx } = fixture();
  const bare = buildHero(p, h).stats!;
  const tagged = (category: number, ids: number[]) => {
    const { request } = sealQuote(p, category, 0);
    p.money.gold = request.price;
    unseal(p, request, { ...ctx, merchant: () => 0.99 });
    const item = p.items.at(-1)!;
    item.merchant!.curses = ids;
    return item;
  };
  const hat = tagged(2, [0, 1]),
    coat = tagged(3, [0, 5]),
    gloves = tagged(4, [8, 10]);
  const all = curseStats([hat, coat, gloves]);
  assert.equal(all.health, -30);
  assert.equal(all.damage, 100);
  assert.equal(all.armor, -60);
  assert.equal(all.towerHealth, -65);
  const hero = { id: h.id, weapon: 0 };
  for (const gear of [hat, coat, gloves]) {
    const before = buildHero(p, h).stats!;
    const preview = compareGear(p, hero, gear)!;
    assert.equal(preview.slot, gear.slot);
    setEquipment(p, h, gear.slot, gear.id);
    const after = buildHero(p, h).stats!;
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof typeof after>) {
      const diff = Math.round(((after[key] ?? 0) - (before[key] ?? 0)) * 100) / 100;
      assert.equal(preview.changes.find((change) => change.stat === key)?.value ?? 0, diff, key);
    }
  }
  for (const gear of [gloves, coat, hat]) setEquipment(p, h, gear.slot, null);
  assert.deepEqual(buildHero(p, h).stats, bare);
});
