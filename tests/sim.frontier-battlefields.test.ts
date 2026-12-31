import { estateAccount } from '../packages/progression/estate';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { frontierStyle, siegeNear } from '../apps/client/render/world/siegeWeather';
import { DefenseId, ClassId, maps } from '../packages/content';
import { anchor } from '../packages/content/frontier/placement';
import { siegeRules, scout } from '../packages/content/frontier/siege';
import { HZ, initPhysics } from '../packages/sim';
import { finishSiege } from '../packages/sim/frontier/stakes';
import { spawn } from '../packages/sim/spawn';
import { phases, bossTell, bossImpact } from '../packages/sim/encounters';
import { at } from '../packages/sim/arena';
import { hurt } from '../packages/sim/party';
import { EnemyId } from '../packages/content/ids';
import { hostileArea } from '../packages/sim/damage';
import { piece, found, fieldConfig, homestead } from './frontier.fixture';

await initPhysics();
const start = { type: 'siege', confirm: true, difficulty: 0 } as const;
void test('the complete horde breaches closed walls but never walks through an intact face', (t) => {
  const { world, id, action, p, order, seconds, player, castle } = homestead();
  t.after(() => world.dispose());
  p.money.gold = 10000;
  player.z = 6;
  action({ ...found, z: 12 });
  player.z = 9;
  for (const dir of [-1, 1]) {
    order(...[-4, 0, 4].map((x) => piece('wall', x, 6 * dir)));
    order(...[-4, 0, 4].map((z) => piece('wall', 6.3 * dir, z, 0, Math.PI / 2)));
  }
  seconds(60);
  action({ ...start, risks: [] });
  const s = world.sieges.owners.get(id)!;
  world.connect(id, false);
  assert.equal(s.a.nav.blocked(0, 18), true);
  assert.equal(s.a.nav.blocked(0, 16), false);
  const { x, z } = s.a.nav.nearest({ x: 1, y: 3, z: 18 });
  assert.equal(s.a.nav.blocked(x, z), false);
  let insideBeforeBreach = false;
  for (let i = 0; i < 14000 && !s.lost; i++) {
    world.step(world.now + 1000 / HZ);
    if (
      !castle().lost.length &&
      s.a.foes.some((e) => Math.max(Math.abs(e.view.x), Math.abs(e.view.z - 12)) < 5)
    )
      insideBeforeBreach = true;
  }
  assert.equal(insideBeforeBreach, false);
  assert.ok(castle().lost.some((q) => q.kind === 'wall'));
  assert.ok(s.lost);
});

void test('grace pauses only the interval, a prolonged absence starts the next wave and never auto-pays', (t) => {
  const { world, id, action, order, p, seconds, estate } = homestead(ClassId.Engineer);
  t.after(() => world.dispose());
  action(found);
  const defense = { kind: DefenseId.BoltTurret, hero: p.heroes[0].id, surface: 'ground' as const };
  order(...[-4, 4].map((x) => ({ ...piece('defense', x, 0), defense })));
  seconds(25);
  action({ ...start, risks: [] });
  const s = world.sieges.owners.get(id)!;
  for (let i = 0; i < 3600 && s.b.combat; i++) world.step(world.now + 1000 / HZ);
  assert.ok(!s.b.combat);
  world.connect(id, false);
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) world.step(world.now + 1000 / HZ);
  };
  tick(31);
  assert.equal(s.b.remaining, siegeRules.interval * HZ);
  world.connect(id, true);
  tick(27);
  assert.equal(s.b.remaining, siegeRules.interval * HZ - 27);
  world.connect(id, false);
  tick(s.b.grace + s.b.remaining - 1);
  assert.equal(s.b.remaining, 1);
  assert.throws(() => world.sieges.secure(fieldConfig.runId, id, estate().revision, 1, world.now), /owner/);
  tick(1);
  assert.equal(s.b.combat, true);
  assert.equal(s.b.wave, 2);
  assert.equal(estate().history.secured, 0);
  assert.equal(world.privateState(id).frontier!.spoils?.gold, 27);
});

void test('all ten bosses progress their phases and resolve telegraphs on the open terrain, including summoned adds', (t) => {
  const { world, id, action } = homestead();
  t.after(() => world.dispose());
  action(found);
  action({ ...start, risks: ['harsh', 'lastStand'] });
  const s = world.sieges.owners.get(id)!;
  const a = s.a,
    c = s.c;
  const m = a.members.get(id)!;
  const land = world.frame(id, fieldConfig).frontier!;
  const sky = frontierStyle(land, [0, 4, 0], siegeNear(land, id, [0, 4, 0]));
  assert.equal(sky.weather, 'storm');
  assert.ok(sky.mood.density > 0.06);
  for (let boss = 0; boss < maps.length; boss++) {
    const where = { x: 4, y: 3, z: 4 };
    const e = spawn(a, EnemyId.Grunt, 0, boss, false, where);
    e.view.hp = Math.round(e.view.maxHp * 0.22);
    const count = a.foes.length;
    for (let i = 0; i < 3; i++) phases(a, e);
    assert.equal(e.view.phase, 3);
    assert.ok(a.foes.length > count);
    bossTell(a, e, c);
    assert.ok(e.view.tell > 0);
    assert.ok(e.warning);
    bossImpact(a, e);
    assert.ok(Number.isFinite(e.view.x + e.view.y + e.view.z));
  }
  const stage = s.capture();
  assert.ok(stage.battle!.zones.length > 0);
  assert.ok(stage.battle!.enemies.some((q) => q.warning));
  m.invuln = 0;
  hurt(a, m, 999999, at(c));
  assert.equal(s.seat.get(id)!.lives, 0);
  s.b.wave = 5;
  s.b.scouting = scout(s.b.seed, 5, 0, s.b.risks, 1);
  s.b.spawned = s.b.count;
  for (const e of a.foes) e.view.hp = 0;
  a.zones.length = 0;
  world.step(world.now);
  assert.equal(s.b.combat, false);
  assert.equal(s.seat.get(id)!.lives, 1);
  world.step(world.now);
  assert.equal(m.view.state, 'alive');
});

void test('simultaneous sieges isolate damage, distant frames, weather, grants and defeat', (t) => {
  const a = homestead(),
    b = homestead(0, randomUUID());
  t.after(() => {
    a.world.dispose();
    b.world.dispose();
  });
  for (const h of [a, b]) h.action(found);
  const copy = structuredClone(b.world.estates.get(b.id)!);
  Object.assign(copy.estate.castle!, anchor(a.world.land.seed, { x: 330, z: 0 }));
  copy.estate.position = { x: 330, z: -5 };
  a.world.load(copy);
  const party = randomUUID();
  a.world.join(party, b.id, b.p.name, b.world.explorers.get(b.id)!.deck, []);
  const second = a.world.change(
    party,
    b.id,
    { request: randomUUID(), revision: copy.estate.revision, action: { ...start, risks: ['night'] } },
    estateAccount(b.p),
    a.world.now,
  );
  second.save.estate.revision++;
  a.world.load(second.save);
  a.action({ ...start, risks: [] });
  assert.equal(a.world.sieges.owners.size, 2);
  const one = a.world.sieges.owners.get(a.id)!,
    two = a.world.sieges.owners.get(b.id)!;
  const hp = two.c.hp;
  const frame = a.world.frame(a.id, fieldConfig);
  assert.equal(frame.frontier!.assaults.length, 1);
  assert.ok(!JSON.stringify(frame).includes(b.id));
  assert.ok(!frame.enemies.some((e) => e.x > 140));
  assert.equal(two.a.foes.length, one.a.foes.length);
  hostileArea(one.a, one.c, 1, 100000);
  a.world.step(a.world.now);
  assert.ok(one.lost);
  const outcome = finishSiege(a.world.land.seed, one.capture(), a.world.now, true);
  assert.equal(outcome.grants.length, 0);
  outcome.save.estate.revision++;
  a.world.load(outcome.save);
  assert.equal(a.world.sieges.owners.size, 1);
  assert.equal(two.c.hp, hp);
  assert.equal(two.lost, false);
  assert.equal(a.world.privateState(b.id).frontier!.recent, undefined);
  assert.ok(a.world.privateState(a.id).frontier!.recent?.lost);
});

void test('a siege tracks only its own boss while other encounters stay visible and the camera stays free', (t) => {
  const { world, id, action, seconds } = homestead();
  t.after(() => world.dispose());
  action(found);
  action({ ...start, risks: [] });
  const siege = world.sieges.owners.get(id)!;
  const position = { x: 7, y: 3, z: -5 };
  const leader = spawn(siege.a, EnemyId.Grunt, 0, 0, false, position);
  seconds(0.04);
  // Project before the wilderness puts the unassigned roaming group to sleep.
  const roaming = spawn(world.field, EnemyId.Grunt, 0, 1, false, { ...position, x: 70 });
  const snapshot = world.frame(id, fieldConfig);
  const chief = snapshot.frontier!.assaults[0].leader!;
  assert.ok(snapshot.enemies.some((e) => e.id === roaming.view.id));
  assert.equal(chief.id, leader.view.id);
  assert.equal(chief.boss, leader.view.boss);
  assert.equal(chief.hp, leader.view.hp);
  assert.equal(snapshot.bossIntro, 0);
  leader.view.hp = 0;
  seconds(0.04);
  assert.equal(world.frame(id, fieldConfig).frontier!.assaults[0].leader, undefined);
});

void test('foot soldiers slip past an intact flank into an open breach while heavy attackers strike the wall', (t) => {
  const { world, id, order, seconds, action } = homestead();
  t.after(() => world.dispose());
  action(found);
  order(piece('wall', 4, 6), piece('wall', -4, 6));
  seconds(30);
  action({ ...start, risks: [] });
  const s = world.sieges.owners.get(id)!;
  world.connect(id, false);
  const spot = { x: 3.74, y: 3, z: 7.68 };
  const foe = spawn(s.a, EnemyId.Shieldbearer, 0, -1, false, spot);
  const direction = s.walls.breach.target(foe);
  assert.equal(direction.attack, undefined);
  assert.ok(direction.at.x < foe.view.x);
  for (let i = 0; i < 200 && foe.view.z > 3.7; i++) world.step(world.now + 1000 / HZ);
  assert.ok(foe.view.z <= 3.7, 'Infantry should enter at the gap');
  const brute = spawn(s.a, EnemyId.Brute, 0, -1, false, spot);
  const strike = s.walls.breach.target(brute);
  assert.equal(strike.attack, 'core');
  assert.ok(Math.abs(strike.at.z - 6.3) < 0.01, 'Attack the physical face');
});

void test('an open approach keeps a broad assault front until a real obstacle funnels it', (t) => {
  const { world, id, action } = homestead();
  t.after(() => world.dispose());
  action(found);
  action({ ...start, risks: [] });
  const siege = world.sieges.owners.get(id)!;
  world.connect(id, false);
  const a = siege.a;
  const line = Array.from({ length: 15 }, (_, index) => {
    const x = (index - 7) * 2;
    return spawn(a, EnemyId.Grunt, 0, -1, false, { x, y: a.nav.height(x, 39), z: 39 });
  });
  siege.b.spawned = siege.b.count;
  for (let i = 0; i < Math.round((20 * HZ) / line[0].speed); i++) world.step(world.now + 1000 / HZ);
  const across = line.map((e) => e.view.x);
  const width = Math.max(...across) - Math.min(...across);
  assert.ok(width > 11 && width < 22, 'width after 20 m of marching ' + width.toFixed(2));
  assert.ok(new Set(across.map((x) => Math.round(x))).size >= 10, 'distinct paths');
  for (const { view: p } of line) assert.ok(p.z < 24 && p.z > 17, 'all attackers advance towards the core');
  for (let i = 0; i < 2400 && !siege.lost; i++) world.step(world.now + 1000 / HZ);
  assert.ok(siege.lost, 'the widened front can still converge on a bare core');
});

void test('troops on top of each other and across a spatial boundary can step aside without losing ground', (t) => {
  const { world, id, action } = homestead();
  t.after(() => world.dispose());
  action(found);
  action({ ...start, risks: [] });
  const siege = world.sieges.owners.get(id)!;
  world.connect(id, false);
  const a = siege.a;
  const pairs = [0, 0.07].map((x, i) =>
    [-1, 1].map((side) => {
      const z = 24 + i * 8;
      return spawn(a, EnemyId.Grunt, 0, -1, false, { x: side * x, y: a.nav.height(side * x, z), z });
    }),
  );
  siege.b.spawned = siege.b.count;
  for (let i = 0; i < Math.round((3 * HZ) / pairs[0][0].speed); i++) world.step(world.now + 1000 / HZ);
  for (const [i, pair] of pairs.entries()) {
    const [l, r] = pair.map((q) => q.view);
    assert.ok(Math.abs(l.x - r.x) > 0.88, 'shoulder gap ' + Math.abs(l.x - r.x).toFixed(2));
    assert.ok(Math.max(l.z, r.z) < 24 + i * 8 - 2.1, 'formation still making progress');
  }
});

void test('saboteurs pass a blind flank to fire at the battery while artillery bombards the exposed wall', (t) => {
  const { world, id, order, seconds, p, action } = homestead(ClassId.Engineer);
  t.after(() => world.dispose());
  action(found);
  const defense = { kind: DefenseId.BoltTurret, hero: p.heroes[0].id, surface: 'ground' as const };
  order(piece('wall', 4, 6), { ...piece('defense', -4, 2), defense });
  seconds(45);
  action({ ...start, risks: [] });
  const siege = world.sieges.owners.get(id)!;
  world.connect(id, false);
  const { a, walls } = siege;
  const flank = { x: 1.1, y: 3, z: 12.21 };
  const ranged = spawn(a, EnemyId.Saboteur, 0, -1, false, flank);
  const artillery = spawn(a, EnemyId.SiegeBeast, 0, -1, false, flank);
  const step = walls.breach.target(ranged);
  assert.equal(step.attack, undefined, 'take the open route instead of whittling down the flank');
  assert.ok(step.at.z < ranged.view.z);
  const shot = walls.breach.target(artillery);
  assert.equal(shot.attack, 'core');
  assert.ok(shot.at.z > 6, 'artillery still bombards the wall');
  const attacker = spawn(a, EnemyId.Saboteur, 0, -1, false, { x: -3.2, y: 3, z: 6.7 });
  const target = walls.breach.target(attacker);
  assert.equal(target.attack, 'core');
  assert.ok(target.at.x < -2 && target.at.z < 4, 'sabotage an exposed defense within range');
});
