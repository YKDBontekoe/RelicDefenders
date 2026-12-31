import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { emptyEstate } from '../packages/content/frontier/estate';
import { field } from '../packages/content/frontier/land';
import { anchor } from '../packages/content/frontier/placement';
import { siegeRules } from '../packages/content/frontier/siege';
import { RegionId, novaGrade, uniqueFrom, uniques } from '../packages/content';
import { applyReward, coreVault, economy, portalBonus } from '../packages/progression';
import { buildHero } from '../packages/progression/build';
import { estateAccount } from '../packages/progression/estate';
import { previewLoot } from '../packages/progression/loot';
import { HZ, initPhysics } from '../packages/sim';
import { spawn } from '../packages/sim/spawn';
import { creditKill } from '../packages/sim/rewards';
import { originAttack } from '../packages/sim/damage';
import { advance, cleared, finishSiege } from '../packages/sim/frontier/stakes';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { fieldConfig, found, homestead, land } from './frontier.fixture';

await initPhysics();

function twoKeepers(x = 0, difficulty = 0) {
  const { world, p, player, id, action, estate, ctx } = homestead();
  const helper = randomUUID(),
    party = randomUUID();
  if (x) Object.assign(player, anchor(land.seed, { x, z: -4 }));
  action({ ...found, x });
  estate().rewards = siegeRules.prizes.filter((kind) => kind !== 'crown');
  const second = emptyEstate();
  if (x) second.position = { x, z: -4 };
  second.rewards = siegeRules.prizes.filter((kind) => kind !== 'moon');
  world.load({ owner: helper, name: 'Quill', estate: second });
  world.join(party, helper, 'Quill', [buildHero(p, p.heroes[0])], []);
  action({ type: 'siege', confirm: true, difficulty, risks: [] });
  const siege = world.sieges.owners.get(id)!;
  const { save } = world.change(
    party,
    helper,
    { revision: estate().revision, request: randomUUID(), action: { type: 'reinforce', siege: siege.b.id } },
    estateAccount(p),
    world.now,
  );
  save.estate.revision++;
  world.load(save);
  return { world, helper, id, siege, p, ctx };
}

void test('named boss cores survive restart, require wave credit and stay private until cash-out', (t) => {
  const { world, id, helper, siege: s, p, ctx } = twoKeepers(0, uniqueFrom);
  t.after(() => world.dispose());
  s.b.wave = siegeRules.restoreEvery - 1;
  s.b.combat = false;
  advance(s.b, s.b.wave);
  s.a.world.wave = s.b.wave;
  const chief = s.b.scouting.boss;
  s.a.streams.core = () => 0;
  const m = s.a.members.get(id)!;
  const defeat = (summoned: boolean) => {
    const boss = spawn(s.a, 0, 0, chief, false, s.c, summoned);
    boss.view.hp = 0;
    creditKill(s.a, boss, originAttack(m, 'weapon', m.build[0].weapons[0], 0, m.view));
    s.a.sweep();
    return boss.serial;
  };
  defeat(true);
  assert.equal(s.b.defenders[0].pendingCores, undefined);
  const serial = defeat(false);
  const expected = [{ twist: uniques[chief].id, grade: novaGrade }];
  assert.deepEqual(s.b.defenders[0].pendingCores, expected);
  assert.deepEqual(s.a.rewards, []);
  assert.equal(world.privateState(id).frontier?.spoils?.cores, undefined);
  assert.doesNotMatch(JSON.stringify(world.frame(helper, fieldConfig)), /pendingCores|finders/);
  const next = new FrontierWorld(land, fieldConfig.runId);
  t.after(() => next.dispose());
  next.load(JSON.parse(JSON.stringify(s.capture())));
  const resumed = next.sieges.owners.get(id)!;
  assert.ok(spawn(resumed.a, 0, 0, -1, false, s.c).serial > serial);
  cleared(resumed.a, resumed.b);
  assert.deepEqual(resumed.seat.get(id)?.spoils.cores, expected);
  assert.equal(resumed.seat.get(helper)?.spoils.cores, undefined);
  assert.ok(resumed.b.defenders.every((d) => !d.pendingCores));
  const lost = resumed.capture();
  lost.estate.castle!.hp = 0;
  assert.deepEqual(finishSiege(land.seed, lost, next.now, true).grants, []);
  const secured = finishSiege(land.seed, resumed.capture(), next.now, false);
  assert.deepEqual(
    secured.grants.map(({ reward }) => reward.cores),
    [expected],
  );
  const { reward } = secured.grants[0];
  assert.deepEqual(reward.bosses, [chief]);
  assert.equal(reward.loot[0].boss, chief);
  const before = { ...p.money };
  const repeat = structuredClone(p);
  repeat.cores = { list: [{ id: randomUUID(), ...expected[0] }], shards: 0, fitted: {} };
  applyReward(repeat, reward, ctx);
  assert.equal(repeat.cores.list.length, 1);
  assert.equal(repeat.cores.shards, economy.cores.echo);
  assert.equal(coreVault(p).list.length, 0);
  applyReward(p, reward, ctx);
  assert.deepEqual(
    coreVault(p).list.map(({ twist, grade }) => ({ twist, grade })),
    expected,
  );
  assert.equal(coreVault(p).list[0].rolls, undefined);
  assert.equal(p.money.gold - before.gold, reward.gold + portalBonus(p, reward.gold));
  for (const key of ['essence', 'crystals', 'valor', 'shards'] as const)
    assert.equal((p.money[key] ?? 0) - (before[key] ?? 0), reward[key]);
});
void test('Frostpass owner and helper get local siege drops without changing combat or rewriting saved items', (t) => {
  const { world, id, siege: s, p } = twoKeepers(-field.districts);
  t.after(() => world.dispose());
  const region = RegionId.FrostveilPass;
  assert.equal(s.a.world.map, RegionId.EmberfallKeep);
  s.a.streams.equipment = () => 0xffffffff;
  const maps: number[] = [];
  for (const m of s.a.members.values())
    m.lootContext = (loot) => {
      maps.push(loot!.map);
      return { level: 1, target: -1, pity: 0 };
    };
  forcePrize(s);
  assert.deepEqual(maps, [region, region]);
  const prior = s.capture();
  for (const d of prior.battle!.defenders) {
    const [item] = d.spoils.loot;
    assert.equal(previewLoot(p, item, 0).region, region);
    // Existing checkpoints retain the region recorded at the original roll.
    item.map = RegionId.EmberfallKeep;
  }
  const next = new FrontierWorld(land, fieldConfig.runId);
  t.after(() => next.dispose());
  next.now = world.now;
  next.load(prior);
  const resumed = next.sieges.owners.get(id)!;
  advance(resumed.b, 1);
  resumed.a.streams.equipment = () => 0xffffffff;
  forcePrize(resumed);
  const paid = finishSiege(land.seed, resumed.capture(), next.now, false);
  assert.equal(paid.grants.length, 2);
  for (const { reward } of paid.grants) {
    assert.equal(reward.config.map, region);
    assert.deepEqual(
      reward.loot.map((q) => q.map),
      [RegionId.EmberfallKeep, region],
    );
  }
});
function forcePrize(s: ReturnType<typeof twoKeepers>['siege']) {
  // Force the rare prize roll and first available design. Keep all other streams untouched.
  s.a.streams.secondary = () => 0;
  const helper = s.b.defenders[1];
  helper.active = HZ * siegeRules.personalActivity;
  helper.score.damage += siegeRules.contribution + 1;
  cleared(s.a, s.b);
}
void test('owner and helper earn different missing designs without exposing their collections or granting them early', (t) => {
  const { world, id, helper, siege: s } = twoKeepers();
  t.after(() => world.dispose());
  forcePrize(s);
  const [owner, friend] = s.b.defenders;
  assert.deepEqual(owner.spoils.plans, ['crown']);
  assert.deepEqual(friend.spoils.plans, ['moon']);
  assert.equal(world.estates.get(id)!.estate.rewards.includes('crown'), false);
  assert.equal(world.estates.get(helper)!.estate.rewards.includes('moon'), false);
  assert.doesNotMatch(JSON.stringify(world.frame(helper, fieldConfig)), /knownPlans|spoils/);
  const paid = finishSiege(land.seed, s.capture(), world.now, false);
  assert.deepEqual(
    paid.grants.map((g) => g.plans),
    [['crown'], ['moon']],
  );
  assert.equal(paid.save.estate.rewards.length, 6);
  const defeated = s.capture();
  defeated.estate.castle!.hp = 0;
  const lost = finishSiege(land.seed, defeated, world.now, true);
  assert.equal(lost.grants.length, 0);
  assert.equal(lost.save.estate.rewards.length, 5);
});

void test('a resumed siege preserves the last unclaimed design and converts a repeat into at-risk Essence', (t) => {
  const { world, id, siege: s } = twoKeepers();
  t.after(() => world.dispose());
  forcePrize(s);
  const next = new FrontierWorld(land, fieldConfig.runId);
  t.after(() => next.dispose());
  next.now = world.now;
  next.load(JSON.parse(JSON.stringify(s.capture())));
  const resumed = next.sieges.owners.get(id)!;
  const [a, b] = resumed.b.defenders.map((d) => d.spoils.essence);
  advance(resumed.b, 1);
  forcePrize(resumed);
  const [owner, friend] = resumed.b.defenders;
  assert.deepEqual(owner.spoils.plans, ['crown']);
  assert.deepEqual(friend.spoils.plans, ['moon']);
  assert.equal(owner.spoils.essence - a, 2 + 6);
  assert.equal(friend.spoils.essence - b, 1 + 3);
  const defeated = resumed.capture();
  defeated.estate.castle!.hp = 0;
  assert.deepEqual(finishSiege(land.seed, defeated, next.now, true).grants, []);
});
