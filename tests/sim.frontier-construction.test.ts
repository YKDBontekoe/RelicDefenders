import { estateAccount } from '../packages/progression/estate';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initPhysics } from '../packages/sim';
import { frontierSchema } from '../packages/sim/frontier/schema';
import { workUntil } from '../packages/sim/frontier/work';
import { weaponAt } from '../packages/sim/frontier/armory';
import { BuildingSite, anchor, landProblem } from '../packages/content/frontier/placement';
import { biomes } from '../packages/content/frontier/land';
import { cores, parts, castleRules as rules } from '../packages/content/frontier/rules';
import {
  hireCost,
  invested,
  salvage,
  repairQuote,
  yieldPerDay,
  yields,
} from '../packages/content/frontier/economy';
import { towerQuote } from '../apps/client/play/fieldPlacement';
import { fieldConfig, homestead, piece, found, land } from './frontier.fixture';

await initPhysics();
void test('claim checks approach, radius, protected services, maximum expansion and ownership', (t) => {
  const { world, p, id, player, action, estate, castle } = homestead();
  t.after(() => world.dispose());
  assert.throws(() => action({ ...found, x: 24 }), /steps/);
  assert.throws(() => action({ ...found, z: -3 }), /arrivals/);
  assert.equal(p.money.gold, 400);
  action(found);
  assert.equal(p.money.gold, 320);
  assert.throws(() => action({ ...found, x: 5 }), /already own/);
  assert.throws(() => action({ type: 'hire' }, 0), /changed/);
  const c = castle(),
    at = anchor(land.seed, { x: 0, z: 0 });
  assert.equal(landProblem(land.seed, at, [c], id), '');
  assert.match(landProblem(land.seed, at, [{ ...c, x: 239 }]), /reserved/);
  assert.equal(landProblem(land.seed, at, [{ ...c, x: 240 }]), '');
  for (const q of [
    { x: 0, z: -160 },
    { x: 212, z: 60 },
  ])
    assert.match(landProblem(land.seed, anchor(land.seed, q), []), /space/);
  const command = { request: randomUUID(), revision: estate().revision, action: { type: 'hire' as const } };
  assert.throws(() => world.change('foreign-party', id, command, estateAccount(p), world.now), /Return/);
  assert.throws(
    () => world.change(fieldConfig.runId, id, command, estateAccount({ ...p, id: 'helper' }), world.now),
    /Wrong castle/,
  );
  player.riding = 0;
  assert.throws(() => action({ type: 'hire' }), /foot/);
  delete player.riding;
  player.x = 27;
  assert.throws(() => action({ type: 'hire' }), /territory/);
  assert.equal(p.money.gold, 320);
});

void test('construction accepts only bounded intent and validates the whole cost, geometry and batch', (t) => {
  const { world, p, action, order, castle } = homestead();
  t.after(() => world.dispose());
  const wall = piece('wall', 0, 5);
  const cmd = (action: unknown) =>
    frontierSchema.safeParse({ request: randomUUID(), revision: 0, action }).success;
  for (const entry of [
    { ...wall, cost: 0 },
    { ...wall, tier: 5 },
    { ...wall, kind: 'defense' },
    { ...wall, hp: 50000 },
    { ...wall, kind: 'constructor' },
    { ...wall, y: NaN },
    { ...wall, yaw: 12 },
    { ...wall, z: -121 },
  ]) {
    assert.equal(cmd({ type: 'order', pieces: [entry] }), false);
  }
  assert.equal(
    cmd({ type: 'order', pieces: Array.from({ length: rules.queueBatch + 1 }, () => wall) }),
    false,
  );
  assert.equal(cmd({ ...found, owner: 'foreign' }), false);
  assert.equal(cmd({ type: 'repair', ids: [1, 1], confirm: true }), false);
  action(found);
  for (const [item, issue] of [
    [piece('wall', 0, 0), /core/],
    [piece('wall', 26, 5), /radius/],
    [piece('wall', 4, 4, 5), /height/],
    [piece('wall', 6, 6, -1), /ground/],
    [piece('wall', 6, 6, 2), /surface/],
    [piece('wall', 6, 6, 0, 0.2), /quarter/],
    [piece('reinforced', 0, 5), /Upgrade/],
    [piece('royal', 0, 5), /prize/],
    [piece('wall', 0, 13), /closer/],
  ] as const)
    assert.throws(() => order(item), issue);
  assert.throws(() => order(wall, wall), /overlap/);
  assert.equal(castle().parts.length, 0);
  p.money.gold = 30;
  assert.throws(() => order(wall, { ...wall, x: 4 }), /enough gold/);
  assert.equal(p.money.gold, 30);
  assert.equal(castle().parts.length, 0);
  p.money.gold = 300;
  order(piece('foundation', 0, 5), piece('wall', 0, 5, 0.4));
  assert.equal(p.money.gold, 260);
  assert.equal(castle().jobs.length, 2);
  const site = new BuildingSite(land.seed, castle(), castle().parts);
  assert.match(site.problem({ ...wall, tier: 1, defense: undefined }), /overlap/);
  assert.equal(site.problem({ ...piece('battlement', 0, 5, 3.6), tier: 1, defense: undefined }), '');
});

void test('a restarted builder queue completes ordered handoffs at original finish times', (t) => {
  const { world, p, action, order, castle, estate, seconds } = homestead();
  t.after(() => world.dispose());
  action(found);
  p.money.gold = 10000;
  order(
    piece('gate', 0, 5),
    piece('wall', 4, 5),
    piece('wall', -4, 5),
    piece('pillar', 7, 5),
    piece('light', -7, 5),
  );
  const [gate, wall, third, fourth, fifth] = castle().jobs;
  assert.deepEqual(
    castle().jobs.map((j) => j.worker),
    [1, 2, 0, 0, 0],
  );
  assert.throws(() => action({ type: 'queue', id: gate.id, move: 'cancel' }), /waiting/);
  action({ type: 'queue', id: fourth.id, move: 'first' });
  assert.equal(castle().jobs[2].id, fourth.id);
  const before = p.money.gold;
  action({ type: 'queue', id: fifth.id, move: 'cancel' });
  assert.equal(p.money.gold, before + parts.light.cost);
  assert.equal(castle().parts.length, 4);
  const restarted = JSON.parse(JSON.stringify(estate()));
  seconds(6);
  assert.equal(castle().jobs[1].start, wall.finish);
  assert.equal(castle().jobs[1].id, fourth.id);
  seconds(5);
  assert.equal(castle().jobs[1].id, third.id);
  assert.equal(castle().jobs[1].start, wall.finish + 5000);
  workUntil(land.seed, restarted, world.now);
  assert.deepEqual(restarted.castle.jobs, castle().jobs);
  seconds(23);
  assert.equal(castle().jobs.length, 0);
  assert.ok(castle().parts.every((q) => !q.unfinished));
  const gold = p.money.gold,
    price = hireCost(estate().builders);
  action({ type: 'hire' });
  assert.equal(p.money.gold, gold - price);
  assert.equal(estate().builders, 3);
  action({ type: 'gate', id: gate.part });
  assert.equal(castle().parts[0].open, true);
});

void test('an off-deck builder retains the real hero, price, tower stats and branching upgrades in a public world', (t) => {
  const { world, p, id, act, action, order, seconds, castle } = homestead();
  t.after(() => world.dispose());
  act({ type: 'create', classId: 2, name: 'Mason' });
  p.money.gold = 10000;
  const hero = p.heroes[1];
  p.deck = [p.heroes[0].id];
  action(found);
  const kind = hero.defenses[0];
  const link = { kind, hero: hero.id, surface: 'ground' as const, branch: -1, evolution: -1, priority: 0 };
  const pieceA = { ...piece('defense', -4, 3), defense: { hero: hero.id, surface: link.surface, kind } };
  assert.throws(() => order({ ...pieceA, defense: { ...pieceA.defense, hero: p.deck[0] } }), /unlock/);
  const before = p.money.gold,
    quote = towerQuote(p, link);
  order(pieceA);
  assert.equal(before - p.money.gold, quote.unit);
  assert.equal(world.frame(id, fieldConfig).towers.length, 0);
  seconds(rules.defenseSeconds);
  const { id: part } = castle().parts[0];
  const first = world.frame(id, fieldConfig);
  assert.equal(first.towers[0].range, quote.tower.range);
  assert.equal(first.towers[0].hero, '');
  assert.ok(!JSON.stringify(first.frontier).includes(hero.id));
  assert.equal(world.privateState(id).frontier!.estate.castle!.parts[0].defense?.hero, hero.id);
  for (let i = 1; i < 5; i++) {
    if (i === 2 || i === 4) assert.throws(() => action({ type: 'upgrade', id: part }), /Choose/);
    action({ type: 'upgrade', id: part, branch: i === 2 ? 1 : i === 4 ? 2 : undefined });
    seconds(rules.defenseSeconds);
  }
  const value = weaponAt(castle(), castle().parts[0], 1);
  assert.equal(value.view.tier, 5);
  assert.equal(value.view.evolution, 2);
  assert.equal(value.view.branch, 1);
  assert.equal(value.view.hero, hero.id);
  assert.ok(value.view.range > quote.tower.range);
  action({ type: 'move', id: part, x: 5, z: 2, y: 0, yaw: Math.PI / 4 });
  action({ type: 'priority', id: part, priority: 3 });
  const t5 = world.frame(id, fieldConfig).towers[0];
  assert.equal(t5.priority, 3);
  assert.equal(t5.maxHp, value.view.maxHp);
  assert.equal(t5.x, 5);
  assert.equal(t5.id, first.towers[0].id);
});

void test('damage, repairs, salvage, blueprint reconstruction and relocation preserve actual value', (t) => {
  const { world, p, player, action, order, castle, estate, seconds } = homestead();
  t.after(() => world.dispose());
  p.money.gold = 10000;
  action(found);
  order(piece('wall', 0, 5));
  seconds(6);
  const q = castle().parts[0];
  q.hp = q.maxHp / 2;
  const normal = repairQuote(q),
    emergency = repairQuote(q, true);
  assert.ok(normal.cost < emergency.cost && normal.duration < emergency.duration);
  q.discount = q.maxHp / 2;
  const discount = repairQuote(q);
  assert.ok(discount.cost < normal.cost && discount.duration < normal.duration);
  const before = p.money.gold;
  action({ type: 'repair', ids: [q.id], confirm: true });
  assert.equal(before - p.money.gold, discount.cost);
  seconds(10);
  assert.equal(castle().parts[0].hp, q.maxHp);
  action({ type: 'savePlan', name: 'Palisade' });
  const plan = estate().plans[0];
  assert.equal('hp' in plan.pieces[0], false);
  assert.throws(() => action({ type: 'rebuild', id: plan.id, confirm: true }), /empty/);
  castle().parts[0].hp = 510;
  const refund = salvage(castle().parts[0]),
    balance = p.money.gold;
  action({ type: 'demolish', id: q.id, confirm: true });
  assert.equal(p.money.gold, balance + refund);
  assert.equal(refund, 5);
  action({ type: 'rebuild', id: plan.id, confirm: true });
  assert.equal(p.money.gold, balance + refund - parts.wall.cost);
  const start = castle().jobs[0].start,
    price = Math.ceil(invested(castle()) * rules.relocation);
  const remaining = p.money.gold;
  player.x = 20;
  action({ type: 'relocate', x: 20, z: 0, confirm: true });
  assert.equal(remaining - p.money.gold, price);
  assert.equal(castle().x, 20);
  assert.equal(castle().jobs[0].start, start);
  assert.throws(() => action({ type: 'relocate', x: 10, z: 0, confirm: true }), /cooldown/);
  assert.equal(castle().x, 20);
  action({ type: 'renamePlan', id: plan.id, name: 'South wall' });
  assert.equal(estate().plans[0].name, 'South wall');
  action({ type: 'deletePlan', id: plan.id, confirm: true });
  assert.equal(estate().plans.length, 0);
});

void test('core upgrades preserve missing health, unlock designs and accumulate uncapped offline production', (t) => {
  const { world, p, player, action, order, castle, estate, seconds } = homestead();
  t.after(() => world.dispose());
  p.money.gold = 100000;
  action(found);
  castle().hp -= 220;
  action({ type: 'upgrade', id: 0 });
  seconds(cores[1].seconds);
  assert.equal(estate().knowledge, 2);
  assert.equal(castle().hp, cores[1].hp - 220);
  player.x = 7;
  order(piece('farm', 9, 0));
  seconds(parts.farm.seconds);
  const rate = yieldPerDay(land.seed, castle(), castle().parts[0]);
  assert.ok(Math.abs(rate - 24 * rules.productionFactor * (1 + biomes[0].bonus)) < 0.0001);
  seconds(86400 * 240.5);
  const income = yields(land.seed, castle(), world.now);
  assert.ok(Math.abs(income.gold - rate * 240.5) < 1e-6);
  assert.throws(() => action({ type: 'collect' }), /Collect at/);
  player.x = 0;
  const before = p.money.gold;
  action({ type: 'collect' });
  assert.equal(p.money.gold, before + Math.floor(income.gold));
  assert.throws(() => action({ type: 'collect' }), /accumulating/);
  assert.ok(castle().stock.gold > 0 && castle().stock.gold < 1);
});

void test('a training yard or field of wheat cannot support floating buildings', (t) => {
  const { world, action, castle } = homestead();
  t.after(() => world.dispose());
  action(found);
  const core = { ...castle(), level: 3 };
  for (const kind of ['farm', 'yard', 'lumber', 'mine'] as const) {
    const lower = { kind, x: 10, y: 0, z: 0, yaw: 0, tier: 1 };
    const site = new BuildingSite(land.seed, core, [lower]);
    const problem = site.problem({ ...lower, kind: 'wall', y: parts[kind].h });
    if (kind === 'farm' || kind === 'yard') assert.match(problem, /surface/);
    else assert.equal(problem, '');
  }
});

void test('an affordable order saves the core and gun before broken furniture and never exceeds its quote', (t) => {
  const { world, p, act, action, order, seconds, castle } = homestead();
  t.after(() => world.dispose());
  act({ type: 'create', classId: 2, name: 'Mason' });
  p.money.gold = 10000;
  const hero = p.heroes[1];
  action(found);
  order(piece('chair', -5, -3), piece('wall', 0, 8), {
    ...piece('defense', -4, 3),
    defense: { hero: hero.id, surface: 'ground', kind: hero.defenses[0] },
  });
  seconds(120);
  const c = castle(),
    [chair, wall, gun] = c.parts;
  c.hp -= 1;
  chair.hp = 1;
  wall.hp = Math.ceil(wall.maxHp * 0.2);
  gun.hp = Math.ceil(gun.maxHp * 0.4);
  const budget = repairQuote(c).cost + repairQuote(gun).cost;
  p.money.gold = budget;
  const original = structuredClone(c);
  action({ type: 'repair', ids: 'affordable', confirm: true });
  assert.deepEqual(
    castle().jobs.map((j) => j.part),
    [0, gun.id],
  );
  assert.equal(p.money.gold, 0);
  seconds(45);
  assert.equal(castle().parts[2].hp, gun.maxHp);
  assert.equal(castle().parts[0].hp, chair.hp);

  // The account acquired more gold while looking at the quote. A larger purchase requires a new decision.
  p.money.gold = 500;
  const other = castle().parts.slice(0, 2);
  const price = other.reduce((sum, q) => sum + repairQuote(q).cost, 0);
  assert.ok(price > 1);
  assert.throws(
    () => action({ type: 'repair', ids: 'affordable', confirm: true, limit: price - 1 }),
    /quote/i,
  );
  assert.throws(
    () => action({ type: 'repair', ids: [wall.id], confirm: true, limit: repairQuote(wall).cost - 1 }),
    /quote/i,
  );
  assert.equal(castle().jobs.length, 0);
  assert.equal(p.money.gold, 500);
  assert.deepEqual(castle().parts.slice(0, 2), original.parts.slice(0, 2));
  action({ type: 'repair', ids: 'affordable', confirm: true, limit: price });
  assert.deepEqual(
    castle().jobs.map((j) => j.part),
    [wall.id, chair.id],
  );
  assert.equal(p.money.gold, 500 - price);
});
