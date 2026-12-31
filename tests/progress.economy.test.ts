import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { random } from '../packages/content/random';
import { parseAction } from '../packages/db/validation';
import {
  type Gear,
  type LootRules,
  type Sense,
  appraise,
  applyReward,
  bagSpace,
  breakdown,
  buyCost,
  canonicalSlots,
  dropOdds,
  economy,
  forecastLoot,
  lootRules,
  missionLoot,
  offerPrice,
  possibleUpgrade,
  previewLoot,
  quality,
  receive,
  refreshChallenges,
  rollItem,
  rollQuality,
  salvageYield,
  secondaryRewards,
  senseEffects,
  senses,
  signatureChance,
  SlotId,
  stallPrice,
  tiers,
  treasure,
  wouldSalvage,
} from '../packages/progression';
import { drop, fixture, reward } from './progress.fixture';

void test('an issued drop contract keeps its original goal and progress through the economy update', () => {
  const { p, ctx } = fixture();
  for (const [category, prior, next] of [
    ['daily', 2, 15],
    ['weekly', 20, 200],
  ] as const) {
    const active = (c: (typeof p.challenges)[number]) => c.category === category && c.metric === 'drops';
    const sample = structuredClone(p);
    for (let day = 0; day < 45; day++) {
      const now = ctx.now + day * economy.mira.day;
      refreshChallenges(sample, now);
      const contract = sample.challenges.find(active);
      if (!contract) continue;
      assert.equal(contract.goal, next);
      contract.goal = prior;
      contract.progress = prior - 1;
      const issued = structuredClone(contract);
      refreshChallenges(sample, now);
      assert.deepEqual(sample.challenges.find(active), issued);
      break;
    }
    assert.equal(sample.challenges.find(active)?.goal, prior);
  }
});

void test('512 queued grants retain their exact pre-overhaul item, including targeting, signatures and Rift levels', () => {
  const { p, h } = fixture();
  const hash = createHash('sha256');
  for (let i = 0; i < 512; i++) {
    p.target = (i % 17) - 1;
    h.level = 1 + (i % 100);
    const loot = drop(p, {
      seed: (i * 1527) >>> 0,
      wave: 1 + (i % 15),
      bonus: 3 * (i % 20),
      map: i % 10,
      boss: i % 4 ? -1 : i % 10,
      roll: { level: h.level, target: p.target, pity: i % 15 },
    });
    hash.update(JSON.stringify(previewLoot(p, loot, i % 8)));
  }
  // Generated against the untouched 30d8f96 preview path.
  assert.equal(hash.digest('hex'), '8eea040c1d8ce5126d7998874f714b4ed641910c743300c6880b08f76c11b547');
});

void test('the deck, prestige, target and Sense are captured when equipment hits the floor', () => {
  const { p, h, act } = fixture();
  assert.deepEqual(treasure(p), { sense: 'keen', strength: 1 });
  act({ type: 'create', classId: 1, name: 'Juniper' });
  p.heroes[1].level = 50;
  assert.equal(treasure(p).strength, 50);
  h.level = 100;
  act({ type: 'prestige', hero: h.id, confirm: true });
  assert.equal(h.level, 1);
  assert.equal(treasure(p).strength, 100);
  act({ type: 'options', target: SlotId.Helm, sense: 'artisan' });
  const resolve = missionLoot(() => p);
  const event = drop(p, { source: 'enemy', seed: 991, secondarySeed: 822 });
  event.roll = resolve(event);
  const gear = previewLoot(p, event, 4);
  const side = secondaryRewards(event, 4, false);
  act({ type: 'deck', deck: [p.heroes[1].id] });
  act({ type: 'options', target: SlotId.Boots, sense: 'seeker' });
  assert.equal(treasure(p).strength, 50);
  assert.equal(resolve(event).sense, 'seeker');
  assert.equal(event.roll.sense, 'artisan');
  assert.equal(event.roll.strength, 100);
  assert.deepEqual(previewLoot(p, event, 4), gear);
  assert.deepEqual(secondaryRewards(event, 4, false), side);
  assert.throws(() => parseAction({ type: 'options', sense: 'fortune' }));
  assert.throws(() => parseAction({ type: 'options', sense: 'keen', strength: 100 }));
});

void test('all hooks use independent samples, bounded affixes and the configured probability', () => {
  const { p, h } = fixture();
  h.level = 100;
  p.target = SlotId.Helm;
  const n = 7500;
  const rand = random(991);
  const tally = { keen: 0, artisan: 0, prospector: 0, seeker: 0 };
  let active = 0,
    old = 0,
    seeker = 0,
    extra = 0,
    baseline = 0;
  for (let i = 0; i < n; i++) {
    const event = drop(p, {
      seed: Math.floor(rand() * 2 ** 32),
      secondarySeed: Math.floor(rand() * 2 ** 32),
      source: 'enemy',
      bonus: 0,
    });
    const roll = (sense: Sense) => {
      event.roll = { level: 100, target: p.target, sense, strength: 100, pity: 0 };
      const g = previewLoot(p, event, 0);
      if (g.discovery) tally[sense]++;
      return g;
    };
    const plain = roll('prospector');
    const side = secondaryRewards(event, 0, false);
    extra += side.materials;
    const keen = roll('keen');
    const normal = secondaryRewards(event, 0, false);
    baseline += normal.materials;
    assert.ok(side.materials >= normal.materials);
    assert.ok(keen.tier >= plain.tier);
    assert.equal(keen.slot, plain.slot);
    active += Number(keen.tier >= 2);
    old += Number(plain.tier >= 2);
    const pristine = roll('artisan');
    if (pristine.discovery)
      assert.ok(pristine.affixes.every((a) => quality(a) >= 50 && a.value >= a.min && a.value <= a.max));
    const aim = roll('seeker');
    seeker += Number(aim.slot === p.target);
    assert.equal(plain.tier, aim.tier);
    assert.equal(plain.level, aim.level);
    assert.deepEqual(normal, secondaryRewards(event, 0, false));
  }
  for (const key of Object.keys(senses) as Sense[]) assert.ok(tally[key] > 0);
  assert.ok(Math.abs(seeker / n - 0.75) < 0.02);
  assert.ok(Math.abs(extra / baseline - 1.5) < 0.08);
  assert.ok(Math.abs(tally.artisan / n - 0.25) < 0.02);
  assert.ok(Math.abs(tally.keen / n - 0.25) < 0.02);
  assert.ok(active > old);
  assert.ok(Math.abs(active / n - (1 - (1 - 0.042) * (1 - 0.25 * 0.042))) < 0.01);
});

void test('difficulty clips the low end including reductions, never raises the maximum and adds a socket roll', () => {
  const rand = random(118);
  let two = 0,
    one = 0,
    discount = 0;
  for (let i = 0; i < 4000; i++) {
    const seed = Math.floor(rand() * 2 ** 32);
    const sample = (difficulty: number, pristine = false) =>
      rollItem('', random(seed), canonicalSlots[i % canonicalSlots.length], 0, 6, 40, 0, -1, [], {
        difficulty,
        pristine,
      });
    const ordinary = sample(0);
    one += ordinary.sockets.length;
    for (const d of [1, 2, 3, 4, 5, 6]) {
      const current = sample(d);
      if (d === 3) two += current.sockets.length;
      assert.ok(current.sockets.length >= ordinary.sockets.length);
      for (const [j, a] of current.affixes.entries()) {
        if (a.min < 0) discount++;
        assert.equal(a.max, ordinary.affixes[j].max);
        assert.equal(a.min, ordinary.affixes[j].min);
        assert.ok(a.value >= a.min && a.value <= a.max);
        assert.ok(quality(a) >= [0, 0, 10, 20, 30, 30, 30][d]);
      }
    }
  }
  assert.ok(two > one * 1.15 && discount > 0);
});

void test('forecast odds reflect guarantees, difficulty, party and the exact Keen Eye transform', () => {
  for (const [d, rank] of economy.ranks.entries()) {
    const twice = senseEffects('keen', 100).double;
    const plain = dropOdds(d, 0);
    const best = dropOdds(d, 0, twice);
    assert.ok(Math.abs(plain.reduce((n, x) => n + x, 0) - 100) < 1e-8);
    assert.ok(Math.abs(best[0] / 100 - rank.common * (1 - twice + twice * rank.common)) < 1e-8);
    const q = forecastLoot(0, 0, d, 1);
    const keen = forecastLoot(0, 0, d, 1, 2, [], 0, twice);
    assert.equal(q.waves, 5);
    assert.ok(q.odds.slice(2).reduce((a, b) => a + b) > plain.slice(2).reduce((a, b) => a + b));
    assert.ok(keen.odds[0] < q.odds[0]);
    assert.ok(q.total > forecastLoot(0, 0, d, 1, 1).total);
    // Four seats yield about 1.69 times as many enemies and a 4^0.43 divisor per seat.
    const party = forecastLoot(0, 0, d, 4);
    assert.ok(party.total < q.total && party.total > q.total * 0.9);
    assert.equal(party.minimum[1], q.minimum[1]);
    assert.equal(party.minimum[2], q.minimum[2]);
    assert.ok(Math.abs(q.odds.reduce((n, x) => n + x, 0) - 100) < 1e-8);
  }
});

void test('unclaimed boss rolls reserve pity in order and never repeat the guaranteed fifteenth', () => {
  const { p } = fixture();
  const resolve = missionLoot(() => p);
  const event = drop(p, { source: 'boss', boss: 0, bonus: 0, minimum: 2 });
  while (previewLoot(p, { ...event, roll: { level: 1, target: -1, pity: 13 } }, 0).unique >= 0) event.seed++;
  for (let i = 0; i < 14; i++) {
    const roll = resolve(event);
    assert.equal(roll.pity, i);
    assert.equal(roll.signature, undefined);
  }
  assert.equal(signatureChance(14, 0), 100);
  const hit = resolve(event);
  assert.equal(hit.signature, true);
  assert.equal(previewLoot(p, { ...event, roll: hit }, 0).unique, 0);
  assert.equal(resolve(event).pity, 0);
  assert.equal(p.pity[0], 0);
});

void test('rules convert each old threshold, require separate high confirmations and respect advanced filters', () => {
  const { p, act, ctx } = fixture();
  assert.deepEqual(lootRules(p).tiers, []);
  for (let i = -1; i <= 3; i++) {
    p.salvage = i;
    assert.deepEqual(
      lootRules(p).tiers,
      Array.from({ length: i + 1 }, (_, j) => j),
    );
    assert.equal(p.lootRules, undefined);
  }
  const save = (rules: LootRules, confirmTier?: number) =>
    act(parseAction({ type: 'lootRules', rules, confirmTier }));
  assert.throws(() => save({ tiers: [4] }));
  assert.throws(() => save({ tiers: [4, 7] }, 4));
  assert.throws(() => save({ tiers: [7] }, 6));
  save({ tiers: [4] }, 4);
  save({ tiers: [4, 7] }, 7);
  assert.throws(() => save({ tiers: [0, 0] }));
  assert.throws(() => save({ tiers: [0], minQuality: 70, maxQuality: 69 }));
  assert.throws(() => save({ tiers: [0], slots: [1] }));
  const i = rollItem(ctx.uuid(), ctx.rand, 0, 0, 0, 1, 0);
  const q = rollQuality(i);
  const rules = { tiers: [0, 2], minLevel: 1, maxLevel: 1, minQuality: q, maxQuality: q, slots: [0] };
  save(rules);
  assert.ok(wouldSalvage(p, i));
  assert.ok(!wouldSalvage(p, i, i.id));
  for (const variation of [
    { tier: 1 },
    { slot: 2 },
    { level: 2 },
    { starter: true },
    { favorite: true },
    { unique: 0 },
    { sockets: ['rune'] },
  ]) {
    assert.ok(!wouldSalvage(p, { ...i, ...variation }));
  }
  save({ ...rules, minQuality: 0, maxQuality: q - 1 });
  assert.ok(!wouldSalvage(p, i));
});

void test('an empty compatible position, another hero or a non-dominated improvement keeps incoming gear', () => {
  const { p, h, ctx, act } = fixture();
  for (const j of [0, 1]) {
    const worn = p.items.find((i) => i.id === h.gear[j])!;
    worn.tier = 3;
    worn.level = 20;
  }
  const incoming = rollItem(ctx.uuid(), ctx.rand, 0, 0, 3, 20, 0);
  p.lootRules = { tiers: [3, 4] };
  for (const [tier, level, result] of [
    [3, 20, 0],
    [4, 20, 1],
    [3, 21, 1],
    [4, 19, 0],
    [2, 21, 0],
  ]) {
    assert.equal(possibleUpgrade(p, { ...incoming, tier, level }), !!result);
  }
  assert.ok(possibleUpgrade(p, { ...incoming, slot: SlotId.LeftRing }));
  assert.ok(wouldSalvage(p, incoming));
  act({ type: 'create', name: 'Bee', classId: 1 });
  assert.ok(!wouldSalvage(p, incoming));
  act({ type: 'deck', deck: [h.id] });
  assert.ok(wouldSalvage(p, incoming));
});

void test('stock, hidden Rare commissions, appraised fixed case and material exchange use independent prices', () => {
  const { p, h, act, ctx } = fixture();
  h.level = 50;
  p.money.gold = 1000000;
  const revision = p.revision;
  const refresh = () => act({ type: 'restock', revision });
  assert.equal(p.mira?.stock.length, 8);
  const initial = p.mira.seed;
  refresh();
  assert.notEqual(p.mira.seed, initial);
  assert.ok(p.mira.stock.filter((g) => g.tier >= 4).length <= 1);
  assert.throws(refresh);
  const request = { type: 'display', tier: 7, slot: SlotId.MainHand, weapon: 2, level: 1, revision } as const;
  act(request);
  const item = p.display!.item;
  const price = appraise(item);
  assert.equal(p.display!.price.gold, price);
  assert.equal(p.display!.price.shards, 30);
  assert.equal(breakdown(item).total, price);
  act({ type: 'pin', item: item.id, pinned: true });
  const held = structuredClone(p.display);
  const stockSeed = p.mira.seed;
  applyReward(p, reward(p, { loot: [] }), ctx);
  assert.notEqual(p.mira.seed, stockSeed);
  assert.throws(refresh);
  ctx.now += economy.mira.day;
  refresh();
  assert.deepEqual(p.display, held);
  act({ ...request, slot: SlotId.Helm, tier: 5 });
  assert.throws(() => act(request));
  assert.throws(() => act({ type: 'restock', revision: revision + 1 }));
  const full = buyCost(p, 'armor', SlotId.Helm).gold!;
  const egg = buyCost(p, 'egg', 0).gold!;
  p.home.rooms.fill(3);
  assert.equal(buyCost(p, 'egg', 0).gold, egg);
  assert.equal(buyCost(p, 'armor', SlotId.Helm).gold, stallPrice(p, full, false));
  const exact = structuredClone(p.display!);
  const start = p.money.gold;
  act({ type: 'purchase', item: exact.item.id, revision });
  assert.deepEqual(p.items.at(-1), exact.item);
  assert.equal(start - p.money.gold, exact.price.gold);
  assert.throws(() => act({ type: 'purchase', item: exact.item.id, revision }));
  act({ type: 'buy', kind: 'armor', id: SlotId.Helm });
  assert.equal(p.items.at(-1)!.tier, 2);
  assert.equal(p.items.at(-1)!.level, 50);
  const original = p.materials[0];
  act({ type: 'exchange', from: 0, to: 1, quantity: 1, revision });
  assert.equal(p.materials[0], original - 3);
  assert.equal(p.materials[1], 1);
  assert.equal(p.money.shards, 0);
});

void test('bulk disposal refuses stale or protected selections before removing any gear, and never gives salvage gold', () => {
  const { p, ctx, h, act } = fixture();
  assert.equal(bagSpace(p), 120);
  const add = (tier: number) => {
    const i = rollItem(ctx.uuid(), ctx.rand, 0, 0, tier, 1, 0);
    receive(p, i);
    return i;
  };
  const lower = add(2),
    spare = add(1),
    high = add(4);
  const sell = (rows: Gear[], confirmTier?: number) =>
    act({ type: 'sell', items: rows.map((i) => i.id), revision: p.revision, confirmTier });
  const money = { ...p.money };
  for (const item of [high, lower, p.items[0]]) assert.throws(() => sell([lower, item]));
  for (const v of [
    { location: 'escrow' as const },
    { favorite: true },
    { starter: true },
    { unique: 1 },
    { sockets: ['rune'] },
  ]) {
    const original = { ...spare };
    Object.assign(spare, v);
    assert.throws(() => sell([lower, spare]));
    Object.assign(spare, original);
  }
  act({ type: 'loadout', op: 'save', name: 'Test', hero: h.id, index: 0 });
  h.loadouts[0].gear[0] = spare.id;
  assert.throws(() => sell([lower, spare]));
  assert.throws(() => sell([high]));
  assert.throws(() => act({ type: 'salvage', items: [lower.id], revision: p.revision + 1 }));
  assert.throws(() => act({ type: 'salvage', items: [high.id], revision: p.revision }));
  assert.throws(() => act({ type: 'craft', item: high.id, op: 'salvage' }));
  assert.deepEqual(p.money, money);
  assert.equal(bagSpace(p), 117);
  sell([high], 4);
  assert.equal(p.money.gold, money.gold + offerPrice(high));
  const gold = p.money.gold;
  act({ type: 'salvage', items: [lower.id], revision: p.revision });
  assert.equal(p.money.gold, gold);
  assert.equal(p.money.essence, money.essence + 3);
  assert.equal(p.materials[0], 4);
  assert.ok(p.items.includes(spare));
  for (const tier of tiers.keys()) {
    const amount = salvageYield({ ...lower, tier });
    assert.equal(amount.quantity, Math.floor((tier + 1) / 2));
    assert.equal(amount.essence, 1 + tier);
    assert.equal(amount.crystals, Number(tier >= 4));
  }
});

void test('a recovered siege honors reserved boss rolls and defeat releases only the lost reservations', () => {
  const { p } = fixture();
  p.pity[0] = 13;
  const item = drop(p, { source: 'boss', boss: 0, bonus: 0, minimum: 2 });
  while (previewLoot(p, { ...item, roll: { level: 1, target: -1, pity: 13 } }, 0).unique >= 0) item.seed++;
  const haul = [{ ...item, roll: missionLoot(() => p)(item) }];
  const resolve = () =>
    missionLoot(
      () => p,
      () => haul,
    );
  assert.equal(haul[0].roll.pity, 13);
  haul.push({ ...item, roll: resolve()(item) });
  assert.equal(haul[1].roll.signature, true);
  assert.equal(resolve()(item).pity, 0);
  haul.length = 0;
  assert.equal(resolve()(item).pity, 13);
  assert.equal(p.pity[0], 13);
});
