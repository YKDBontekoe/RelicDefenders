import { estateAccount } from '../packages/progression/estate';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { DefenseId, enemyById, maps } from '../packages/content';
import {
  siegeRules as r,
  siegeBearing,
  compass,
  scout,
  siegeMultiplier,
  waveGold,
  type Risk,
} from '../packages/content/frontier/siege';
import { castleRules } from '../packages/content/frontier/rules';
import { repairQuote, repairBalance, emergencyQuote } from '../packages/content/frontier/economy';
import { emptyEstate } from '../packages/content/frontier/estate';
import { buildHero } from '../packages/progression/build';
import { HZ, initPhysics } from '../packages/sim';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { finishSiege } from '../packages/sim/frontier/stakes';
import { workUntil } from '../packages/sim/frontier/work';
import { restoreStep } from '../packages/sim/frontier/emergency';
import { hostileArea, hit, originAttack } from '../packages/sim/damage';
import { hurt } from '../packages/sim/party';
import { active } from '../packages/sim/arena';
import { applyDelta, delta } from '../packages/contracts/patch';
import type { FrontierSave } from '../packages/sim/types';
import { piece, homestead, found, fieldConfig, land } from './frontier.fixture';

await initPhysics();
const start = (risks: Risk[] = [], difficulty = 0) => ({
  type: 'siege' as const,
  difficulty,
  risks,
  confirm: true as const,
});
function towers(h: ReturnType<typeof homestead>, count = 2) {
  const defense = { hero: h.p.heroes[0].id, kind: DefenseId.BoltTurret, surface: 'ground' as const };
  h.order(
    ...[
      [-4, 0],
      [4, 0],
      [0, 4],
      [-5, 4],
      [5, 4],
      [5, -4],
      [-5, -4],
      [0, 7],
    ]
      .slice(0, count)
      .map(([x, z]) => ({ ...piece('defense', x, z), defense })),
  );
  h.seconds(110);
}
function tick(world: FrontierWorld, n = 1, until?: () => boolean) {
  for (let i = 0; i < n && !until?.(); i++) world.step(world.now + 1000 / HZ);
}
function commit(world: FrontierWorld, save: FrontierSave) {
  save.estate.revision++;
  world.load(save);
}
function setup(t: { after: (fn: () => void) => unknown }, count = 2) {
  const h = homestead(2);
  t.after(() => h.world.dispose());
  h.action(found);
  if (count) towers(h, count);
  return h;
}

void test('only a present owner can lock a valid set of risks, and difficulty has no castle-price term', (t) => {
  const { world, p, id, player, action, estate } = setup(t, 0);
  player.z = -8;
  assert.throws(() => action(start()), /Approach/);
  player.z = -5;
  assert.throws(() => action(start(['elite', 'elite'])), /once/);
  assert.throws(() => action(start(['night', 'harsh'])), /weather/);
  assert.throws(() => action(start([], 10006)));
  const hp = active(world.explorers.get(id)!.member).maxHp;
  const risks: Risk[] = ['reinforced', 'night', 'lastStand', 'fragile', 'noRepairs', 'noBuilding'];
  action(start(risks, 1));
  const siege = world.sieges.owners.get(id)!;
  assert.equal(siege.b.defenders[0].lives, 1);
  assert.ok(active(siege.a.members.get(id)!).maxHp < hp);
  assert.equal(estate().history.started, 1);
  assert.deepEqual(siege.b.risks, risks);
  assert.throws(() => action(start()), /owner/);
  assert.throws(() => world.sieges.secure(fieldConfig.runId, id, estate().revision, 1, world.now), /wave/);
  assert.equal(siege.view().multiplier, siegeMultiplier(1, risks));
  assert.ok(siege.view().multiplier > 2);
  assert.throws(() => action({ type: 'emergency', part: 0 }), /damaged/);
  assert.equal(p.money.gold, 320);
  const solo = scout(99, 10, 1, risks, 1);
  assert.equal(solo.count * 2, scout(99, 10, 1, risks, 3).count);
  assert.equal(solo.major, true);
  assert.equal(scout(42, 5, 0, [], 1).major, false);
  assert.equal(scout(42, 9, 0, [], 1).boss, -1);
  assert.ok(scout(42, 100, 0, [], 1).count >= 2000);
});

void test('purchased defenses fight after the last life, stop at the closing kill and auto-advance after exactly 90 seconds', (t) => {
  const { id, world, action, estate, p } = setup(t, 4);
  action(start());
  const s = world.sieges.owners.get(id)!;
  const m = s.a.members.get(id)!;
  for (let n = 2; n >= 0; n--) {
    m.invuln = 0;
    hurt(s.a, m, 100000, s.c);
    assert.equal(s.b.defenders[0].lives, n);
    if (n > 0) tick(world, r.respawn * HZ);
  }
  assert.equal(m.view.state, 'dead');
  const before = world.frame(id, fieldConfig);
  assert.equal(s.view().lastFoes, undefined);
  tick(world, 3600, () => !!s.view().lastFoes);
  const last = s.view().lastFoes!;
  assert.ok(last.length > 0 && last.length <= r.flankSignals);
  assert.ok(
    last.every(
      (q) => q.bearing >= 0 && q.bearing < 8 && s.a.foes.some((e) => e.view.id === q.id && !e.view.hidden),
    ),
  );
  tick(world, 3600, () => !s.b.combat);
  assert.equal(s.view().lastFoes, undefined);
  const after = world.frame(id, fieldConfig, before);
  assert.deepEqual(applyDelta(before, delta(before, after)), after);
  assert.equal(s.b.kills, s.b.count);
  assert.equal(s.b.remaining, 90 * HZ);
  assert.equal(s.b.combat, false);
  assert.equal(m.view.state, 'dead');
  assert.ok(s.a.structures.some((t) => t.view.kills));
  assert.equal(world.privateState(id).frontier!.spoils!.gold, waveGold(1, 1));
  assert.equal(world.privateState(id).banked.length, 0);
  const value = world.sieges.secure(fieldConfig.runId, id, estate().revision, 1, world.now);
  assert.equal(value.grants.length, 1);
  assert.equal(value.grants[0].reward.gold, 27);
  assert.equal(p.money.gold, 180);
  tick(world, 90 * HZ - 1);
  assert.equal(s.b.remaining, 1);
  tick(world);
  assert.equal(s.b.wave, 2);
  assert.equal(s.b.combat, true);
  assert.throws(() => action({ type: 'advance', wave: 1 }), /interval/);
});

void test('a hero eliminated beside the core returns outside the rubble and can immediately repurchase it', (t) => {
  const { world, id, action, p, estate } = setup(t, 0);
  action(start());
  const s = world.sieges.owners.get(id)!;
  const defender = s.a.members.get(id)!;
  defender.view.state = 'dead';
  defender.view.timer = -1;
  s.c.hp = 0;
  const outcome = finishSiege(land.seed, s.capture(), world.now, true);
  commit(world, outcome.save);
  tick(world);
  const at = world.explorers.get(id)!.member.view;
  const ruins = estate().ruins!;
  assert.ok(Math.hypot(at.x - ruins.x, at.z - ruins.z) > 3.8);
  const gold = p.money.gold;
  action({ type: 'claim', x: ruins.x, z: ruins.z });
  assert.ok(estate().castle);
  assert.equal(estate().ruins, undefined);
  assert.ok(p.money.gold < gold);
});

void test('a broken support does not cascade, and a lost core produces only seven-day ruins and the undamaged plan', (t) => {
  const { world, id, order, seconds, action, castle, p, estate } = setup(t, 0);
  order(piece('foundation', 0, 5), piece('wall', 0, 5, 0.4), piece('wall', 4, 5));
  seconds(12);
  action({ type: 'savePlan', name: 'North' });
  action(start());
  const s = world.sieges.owners.get(id)!;
  const foundation = castle().parts[0];
  s.walls.injury((point) => point.z === 5 && point.x === 0 && point.y < 3.4, 9999);
  tick(world);
  assert.equal(foundation.hp, 0);
  assert.equal(castle().parts.length, 2);
  assert.equal(castle().lost[0].kind, 'foundation');
  const before = p.money.gold;
  const count = estate().beforeSiege!.pieces.length;
  world.connect(id, false);
  tick(world, 12000, () => s.lost);
  assert.equal(s.lost, true);
  const outcome = finishSiege(land.seed, s.capture(), world.now, true);
  assert.equal(outcome.grants.length, 0);
  assert.equal(outcome.record.destroyed, count);
  assert.equal(outcome.record.destroyedValue, s.b.startingInvestment);
  assert.ok(outcome.record.destroyedValue! > 0);
  commit(world, outcome.save);
  assert.equal(world.privateState(id).frontier?.recent?.received, undefined);
  assert.equal(estate().castle, undefined);
  assert.ok(estate().ruins);
  assert.equal(estate().ruins!.ruinsUntil, Math.ceil(world.now) + 7 * 86400000);
  assert.equal(estate().auto?.pieces.length, count);
  assert.equal(estate().plans[0].name, 'North');
  assert.equal(estate().history.defeats, 1);
  assert.equal(p.money.gold, before);
  const end = estate().ruins!.ruinsUntil!;
  workUntil(land.seed, estate(), end - 1);
  assert.ok(estate().ruins);
  workUntil(land.seed, estate(), end);
  assert.equal(estate().ruins, undefined);
  assert.equal(estate().plans.length, 1);
});

void test('an interrupted battle reloads live enemies, timers, damage, defender lives and unpaid rolls', (t) => {
  const { world, id, action, p, estate } = setup(t, 4);
  action(start());
  const first = world.sieges.owners.get(id)!;
  tick(world, 2400, () => !first.b.combat);
  action({ type: 'advance', wave: 1 });
  tick(world, 110);
  const m = first.a.members.get(id)!;
  hurt(first.a, m, 100000, first.c);
  hostileArea(first.a, first.c, 1.5, 50);
  const saved = JSON.parse(JSON.stringify(first.capture())) as FrontierSave;
  const next = new FrontierWorld(land, randomUUID());
  t.after(() => next.dispose());
  next.now = world.now;
  next.field.world.tick = world.tick;
  next.load(saved);
  const s = next.sieges.owners.get(id)!;
  assert.equal(s.b.wave, 2);
  assert.equal(s.a.foes.length, first.a.foes.length);
  assert.deepEqual(
    s.a.foes.map((e) => e.view.hp),
    first.a.foes.map((e) => e.view.hp),
  );
  assert.equal(s.b.defenders[0].lives, 2);
  assert.equal(s.c.hp, first.c.hp);
  assert.equal(s.b.defenders[0].hero.connected, false);
  assert.deepEqual(s.b.defenders[0].spoils, first.b.defenders[0].spoils);
  next.join(fieldConfig.runId, id, 'Alder', [buildHero(p, p.heroes[0])], []);
  assert.equal(next.explorers.get(id)?.arena, s.a);
  assert.equal(next.privateState(id).frontier?.spoils?.gold, 27);
  tick(next, 3600, () => !s.b.combat);
  assert.ok(!s.b.combat);
  next.leave(fieldConfig.runId, id);
  tick(next, r.grace * HZ);
  assert.equal(s.b.remaining, 90 * HZ);
  tick(next, 90 * HZ);
  assert.ok(s.b.combat);
  assert.equal(s.b.wave, 3);
  assert.equal(estate().revision, saved.estate.revision);
});

void test('emergency repairs charge elapsed work, interrupt on movement and never apply to a helper', (t) => {
  const { id, world, p, action } = setup(t, 0);
  action(start());
  const s = world.sieges.owners.get(id)!;
  const m = s.a.members.get(id)!;
  m.view.z = -3;
  hostileArea(s.a, s.c, 0.4, 500);
  const hp = s.c.hp,
    before = p.money.gold;
  action({ type: 'emergency', part: 0 });
  assert.throws(() => restoreStep(s.capture(), m, estateAccount(p)), /interrupted/);
  tick(world, HZ);
  assert.equal(s.instalment, true);
  const save = s.capture();
  assert.throws(() => restoreStep(save, m, estateAccount({ ...p, id: 'other' })), /interrupted/);
  const gain = restoreStep(save, m, estateAccount(p));
  commit(world, save);
  assert.equal(s.c.hp, hp + gain);
  assert.equal(s.b.repairs, before - p.money.gold);
  m.view.x += 1;
  tick(world, 2);
  assert.equal(s.b.healing, undefined);
});

void test('mastery moves count as siege activity and interrupt emergency repairs', (t) => {
  const { id, world, action } = setup(t, 0);
  action(start());
  const s = world.sieges.owners.get(id)!;
  const m = s.a.members.get(id)!;
  m.view.z = -3;
  active(m).techniques = [1, 0];
  active(m).rest = [0, 0];
  hostileArea(s.a, s.c, 0.4, 500);
  action({ type: 'emergency', part: 0 });
  assert.ok(s.b.healing);
  const before = s.b.defenders[0].active;
  assert.ok(world.input(id, { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0, technique: true }));
  tick(world);
  assert.equal(s.b.healing, undefined);
  assert.equal(s.b.defenders[0].active, before + 1);
});

void test('spectators stay separate, late and idle helpers get no retroactive pay, future waves lock extra numbers only', (t) => {
  const { world, id, action, p, estate } = setup(t, 4);
  const visitor = randomUUID(),
    party = randomUUID();
  world.load({ owner: visitor, name: 'Pear', estate: emptyEstate() });
  world.join(party, visitor, 'Pear', [buildHero(p, p.heroes[0])], []);
  action(start());
  const s = world.sieges.owners.get(id)!;
  tick(world, 2400, () => !s.b.combat);
  const view = world.frame(visitor, fieldConfig);
  assert.equal(view.frontier!.assaults.length, 1);
  assert.equal(world.privateState(visitor).frontier?.spoils, undefined);
  assert.ok(!JSON.stringify(view).includes('spoils'));
  const join = {
    revision: estate().revision,
    request: randomUUID(),
    action: { type: 'reinforce' as const, siege: s.b.id },
  };
  const invited = world.change(party, visitor, join, estateAccount(p), world.now);
  commit(world, invited.save);
  assert.equal(s.b.defenders[1].spoils.gold, 0);
  const fake = { ...p, id: visitor };
  const hire = { ...join, action: { type: 'hire' as const } };
  assert.throws(() => world.change(party, visitor, hire, estateAccount(fake), world.now), /changed/);
  assert.throws(
    () => world.change(party, visitor, { ...hire, revision: 0 }, estateAccount(fake), world.now),
    /owner/,
  );
  assert.throws(() => world.sieges.secure(party, visitor, 0, 1, world.now), /owner/);
  action({ type: 'advance', wave: 1 });
  assert.equal(s.b.count, Math.ceil(scout(s.b.seed, 2, 0, [], 1).count * 1.5));
  assert.equal(s.a.playersAtStart, 1);
  tick(world, 2800, () => !s.b.combat);
  assert.equal(s.b.defenders[1].spoils.gold, 0);
  action({ type: 'advance', wave: 2 });
  const helper = s.a.members.get(visitor)!;
  for (let seq = 1; seq <= 100; seq++) {
    world.input(visitor, { x: seq % 2 ? 0.35 : -0.35, z: 0, pitch: 0, yaw: 0, seq });
    tick(world);
  }
  const enemy = s.a.foes[0];
  const attack = originAttack(helper, 'weapon', { id: 0 }, 0, helper.view);
  hit(s.a, attack, enemy, enemyById[enemy.view.kind].hp * 3);
  world.connect(visitor, false);
  const count = s.b.count;
  tick(world, 4200, () => !s.b.combat);
  assert.equal(s.b.count, count);
  s.b.repairs = 12;
  s.b.rebuilt = 7;
  const end = world.sieges.secure(fieldConfig.runId, id, estate().revision, 3, world.now);
  assert.equal(end.grants.length, 2);
  assert.equal(end.grants[1].reward.gold, Math.floor(waveGold(3, 1) / 2));
  assert.equal(end.grants[0].reward.gold, waveGold(1, 1) + waveGold(2, 1) + waveGold(3, 1));
  assert.equal(end.grants[0].reward.playerId, id);
  assert.equal(end.grants[1].reward.playerId, visitor);
  for (const q of end.grants[0].reward.loot) if (q.wave < 3) assert.ok(!q.party.includes(visitor));
  commit(world, end.save);
  const own = world.privateState(id).frontier!.recent!;
  const helperView = world.privateState(visitor).frontier!.recent!;
  assert.equal(own.received!.gold, end.grants[0].reward.gold);
  assert.equal(own.received!.waves, 3);
  assert.deepEqual(own.received!.loot, end.grants[0].reward.loot);
  assert.equal(helperView.received!.gold, end.grants[1].reward.gold);
  assert.equal(helperView.received!.waves, 1);
  assert.deepEqual(helperView.received!.loot, end.grants[1].reward.loot);
  assert.equal(helperView.repairs + helperView.rebuilt, 0);
  assert.equal(helperView.destroyedValue, undefined);
  assert.equal(estate().history.profit, own.gold - 19);
  assert.ok(!('received' in estate().history.records[0]));
  assert.ok(!JSON.stringify(world.frame(visitor, fieldConfig)).includes('received'));
});

void test('all ten existing boss identities rotate at five-wave milestones with a stronger tenth wave', () => {
  const ids = new Set<number>();
  for (let i = 1; i <= maps.length; i++) {
    const preview = scout(23, i * 5, 0, [], 1);
    ids.add(preview.boss);
    assert.ok(maps[preview.boss].boss);
    assert.equal(preview.major, i % 2 === 0);
  }
  assert.equal(ids.size, maps.length);
  assert.equal(castleRules.ruinsLifetime, 604800000);
});

void test('the original thunderstrike keeps its target and remaining warning across a restart, only once', (t) => {
  const { world, id, action } = setup(t, 0);
  action(start(['storm']));
  const first = world.sieges.owners.get(id)!;
  world.connect(id, false);
  tick(world, 170, () => !!first.b.lightning);
  assert.ok(first.b.lightning);
  tick(world, 17);
  const saved = JSON.parse(JSON.stringify(first.capture())) as FrontierSave;
  const fresh = new FrontierWorld(land, randomUUID());
  t.after(() => fresh.dispose());
  fresh.now = world.now;
  fresh.load(saved);
  const s = fresh.sieges.owners.get(id)!;
  const hp = s.c.hp;
  assert.equal(s.b.lightning?.end, 23);
  assert.equal(s.a.world.effects.filter((f) => f.text === 'Thunderstrike').length, 1);
  tick(fresh, 22);
  assert.equal(s.c.hp, hp);
  tick(fresh);
  assert.equal(s.b.lightning, undefined);
  assert.ok(s.c.hp < hp);
  const remaining = s.c.hp;
  tick(fresh, 5);
  assert.equal(s.c.hp, remaining);
  assert.equal(s.a.world.effects.filter((f) => f.hostile && f.kind === 'bolt').length, 1);
});

void test('emergency work never spends more than the displayed quote after a second hit to the same wall', (t) => {
  const { world, p, id, order, seconds, action } = setup(t, 0);
  order(piece('wall', 0, 6));
  seconds(7);
  action(start());
  const siege = world.sieges.owners.get(id)!;
  const m = siege.a.members.get(id)!;
  Object.assign(m.view, { z: 4 });
  const wall = siege.c.parts[0];
  wall.hp = wall.maxHp / 2;
  const quote = repairQuote(wall, true);
  const gold = p.money.gold;
  assert.throws(() => action({ type: 'emergency', part: wall.id, limit: quote.cost - 1 }), /Damage changed/);
  action({ type: 'emergency', part: wall.id, limit: quote.cost });
  const save = siege.capture();
  const target = save.estate.castle!.parts[0];
  const b = save.battle!;
  assert.equal(quote.cost, 11);
  assert.ok(!JSON.stringify(siege.view().channel).includes('cost'));
  let paid = 0;
  while (b.healing && paid < 45) {
    b.healing.elapsed = HZ * r.emergencyInterval;
    if (paid === 2) target.hp -= 107;
    restoreStep(save, m, estateAccount(p));
    paid++;
  }
  assert.equal(gold - p.money.gold, quote.cost);
  assert.equal(b.repairs, quote.cost);
  assert.equal(paid * r.emergencyInterval, quote.duration);
  assert.equal(b.healing, undefined);
  assert.equal(target.hp, target.maxHp - 107);
});

void test('a defender can repair the outside of a gatehouse from exactly five metres from the wall', (t) => {
  const { world, p, id, order, castle, estate, seconds, action } = setup(t, 0);
  p.money.gold = 10000;
  castle().level = estate().knowledge = 3;
  order(piece('gatehouse', 0, 8));
  seconds(62);
  action(start());
  const siege = world.sieges.owners.get(id)!;
  const m = siege.a.members.get(id)!;
  const gate = siege.c.parts[0];
  gate.hp -= 325;
  Object.assign(m.view, { x: 4 + castleRules.repairReach + 0.001, z: 8 });
  assert.throws(() => action({ type: 'emergency', part: gate.id }), /Stand by/);
  m.view.x = 4 + castleRules.repairReach;
  action({ type: 'emergency', part: gate.id });
  assert.equal(siege.b.healing?.part, gate.id);
});

void test('only an accepted new ability interrupts a repair, a rejected or retried cast leaves it running', (t) => {
  const { id, world, action } = setup(t, 0);
  action(start());
  const s = world.sieges.owners.get(id)!;
  const m = s.a.members.get(id)!;
  m.view.z = -3;
  hostileArea(s.a, s.c, 0.4, 500);
  action({ type: 'emergency', part: 0 });
  const cast = { type: 'cast', slot: 0, requestId: 'original-ability' } as const;
  assert.equal(world.action(id, cast), null);
  assert.equal(s.b.healing, undefined);
  action({ type: 'emergency', part: 0 });
  assert.equal(world.action(id, cast), null);
  assert.ok(s.b.healing);
  assert.ok(world.action(id, { ...cast, requestId: 'second-ability' }));
  assert.ok(s.b.healing);
});

void test('siege bearings match the compass at all eight beacon positions, hidden leaders do not give away a bearing', (t) => {
  for (const [i, name] of compass.entries()) {
    const phi = (i * Math.PI) / 4;
    assert.equal(compass[siegeBearing(80 * Math.sin(phi), 80 * Math.cos(phi))], name);
  }
  const { id, world, action } = setup(t, 0);
  action(start());
  const s = world.sieges.owners.get(id)!;
  tick(world, 90, () => s.a.foes.length > 0);
  const chief = s.a.foes[0].view;
  chief.boss = 0;
  chief.hidden = false;
  assert.equal(s.view().leader?.id, chief.id);
  tick(world);
  chief.hidden = true;
  assert.equal(s.view().leader, undefined);
});

void test('a prepaid core repair cannot be sold again when the next attack starts before the builder finishes', (t) => {
  const { id, world, action, castle, p } = setup(t, 0);
  const core = castle();
  core.hp = Math.floor(core.maxHp / 2);
  const gold = p.money.gold;
  const quote = repairQuote(core);
  action({ type: 'repair', ids: [0], confirm: true });
  action(start());
  const s = world.sieges.owners.get(id)!;
  const m = s.a.members.get(id)!;
  m.view.z = -3;
  assert.equal(s.c.jobs[0].task, 'repair');
  assert.throws(() => action({ type: 'emergency', part: 0 }), /builder/i);
  assert.equal(s.b.healing, undefined);
  assert.equal(p.money.gold, gold - quote.cost);
  hostileArea(s.a, s.c, 0.2, 110);
  const damage = core.hp - s.c.hp;
  assert.ok(damage > 0);
  const left = emergencyQuote(s.c, s.c);
  assert.equal(left.missing, damage);
  assert.ok(left.cost < quote.cost);
  action({ type: 'emergency', part: 0, limit: left.cost });
  assert.equal(s.capture().battle?.healing?.work?.amount, damage);
  action({ type: 'emergency', part: null });
  assert.equal(repairBalance(s.c), repairQuote(s.c, false, damage).cost);
  const early = s.capture();
  early.battle!.combat = false;
  const discounted = repairBalance(early.estate.castle!, early.battle!.missing);
  const paid = finishSiege(world.land.seed, early, world.now, false).save.estate;
  workUntil(world.land.seed, paid, world.now + (quote.duration + 1) * 1000);
  assert.equal(paid.castle!.discount, damage);
  assert.equal(repairQuote(paid.castle!).cost, discounted);
  world.step(world.now + (quote.duration + 1) * 1000);
  assert.equal(s.c.hp, s.c.maxHp - damage);
  assert.equal(s.c.jobs.length, 0);
  action({ type: 'emergency', part: 0 });
  assert.equal(s.view().channel?.part, 0);
});
