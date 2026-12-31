import assert from 'node:assert/strict';
import test from 'node:test';
import { landmarkSolids } from '../packages/content/frontier/locations';
import { anchor } from '../packages/content/frontier/placement';
import { castleRules, cores, parts } from '../packages/content/frontier/rules';
import { scout, siegeRules } from '../packages/content/frontier/siege';
import { HZ, initPhysics } from '../packages/sim';
import { hostileArea } from '../packages/sim/damage';
import { dispatch } from '../packages/sim/frontier/horde';
import { finishSiege } from '../packages/sim/frontier/stakes';
import { applyDelta, applyPrivateDelta, delta, privateDelta } from '../packages/contracts/patch';
import { found, homestead, piece, fieldConfig, land } from './frontier.fixture';
import { battlefield } from './frontier.load';

await initPhysics();
const start = { type: 'siege', confirm: true, difficulty: 0 } as const;

void test('one broken wall clears both collision worlds without recreating a neighbor or mutating baselines', (t) => {
  const { world, id, action, order, seconds } = homestead(2);
  t.after(() => world.dispose());
  action(found);
  order(piece('wall', 0, 5), piece('wall', 4, 5));
  seconds(12);
  action({ ...start, risks: [] });
  const s = world.sieges.owners.get(id)!;
  const before = world.frame(id, fieldConfig),
    privateBefore = world.privateState(id);
  const worlds = [s.a, world.field];
  const retained = worlds.map((a) => a.scene.solids.find((q) => q.x === 4 && q.z === 5));
  const clear = (x: number) => worlds.map((a) => a.physics.clear({ x, y: 4, z: 4 }, { x, y: 4, z: 6 }));
  assert.deepEqual(clear(0), [false, false]);
  assert.deepEqual(clear(4), [false, false]);
  hostileArea(s.a, { x: 0, z: 5, y: 4 }, 0.2, 8500);
  world.step(world.now + 1000 / HZ);
  assert.deepEqual(clear(0), [true, true]);
  assert.deepEqual(clear(4), [false, false]);
  for (const [i, a] of worlds.entries()) {
    assert.ok(retained[i]);
    assert.ok(a.scene.solids.includes(retained[i]));
    assert.equal(a.nav.blocked(0, 5), false);
    assert.equal(a.nav.blocked(4, 5), true);
  }
  const after = world.frame(id, fieldConfig, before),
    privateAfter = world.privateState(id, privateBefore);
  assert.equal(after.effects.filter((f) => f.rubble === 'stone').length, 1);
  assert.equal(before.frontier!.holdings[0].parts.length, 2);
  assert.equal(after.frontier!.holdings[0].parts[0], before.frontier!.holdings[0].parts[1]);
  assert.equal(
    privateAfter.frontier!.estate.castle!.parts[0],
    privateBefore.frontier!.estate.castle!.parts[1],
  );
  assert.equal(privateAfter.frontier!.estate.beforeSiege, privateBefore.frontier!.estate.beforeSiege);
  assert.equal(privateAfter.frontier!.estate.castle!.lost.length, 1);
  assert.equal(privateBefore.frontier!.estate.castle!.lost.length, 0);
  assert.deepEqual(applyDelta(before, delta(before, after)), after);
  assert.deepEqual(
    applyPrivateDelta(privateBefore, privateDelta(privateBefore, privateAfter)!),
    privateAfter,
  );
});

void test('simultaneous developed castles keep independent weapon grids, pending spawns and audiences', (t) => {
  const { world, viewers } = battlefield({ parts: 2200, weapons: 180, foes: 360, battles: 2, observers: 1 });
  t.after(() => world.dispose());
  for (const s of world.sieges.owners.values()) {
    assert.equal(s.c.parts.length, 2200);
    assert.equal(s.a.structures.length, 180);
    assert.equal(s.a.foes.length, siegeRules.maxActive);
    assert.ok(s.b.count >= 10000);
  }
  for (let i = 0; i < 30; i++) world.step(world.now + 1000 / HZ);
  for (const [i, id] of viewers.entries()) {
    const frame = world.frame(id, fieldConfig);
    assert.equal(frame.frontier!.assaults.length, 1);
    assert.equal(frame.frontier!.holdings.length, 1);
    assert.equal(frame.frontier!.assaults[0].owner, viewers[i - (i % 2)]);
    assert.ok(frame.enemies.every((v) => Math.abs(v.x - frame.players[0].x) < 145));
    assert.ok(frame.enemies.length >= 300);
    assert.ok(frame.towers.every((t) => !t.hero && !t.spent));
    assert.equal(!!world.privateState(id).frontier!.active, i % 2 === 0);
  }
});

void test('a ten-thousand-plus formation defers a full front, then dispatches the entire wave in order', (t) => {
  const { world, id, action } = homestead();
  t.after(() => world.dispose());
  action(found);
  action({ ...start, risks: [] });
  const s = world.sieges.owners.get(id)!;
  const { a, b, c } = s;
  for (const e of a.foes) e.view.hp = 0;
  a.sweep();
  b.wave = a.world.wave = 210;
  b.scouting = scout(b.seed, b.wave, b.rank, [], 1);
  b.count = b.scouting.count;
  b.spawned = 0;
  b.waveTicks = 0;
  let sent = 0,
    bosses = 0;
  const seen = new Set<number>();
  for (let i = 0; i < 2500 && b.spawned < b.count; i++) {
    a.world.tick++;
    dispatch(a, b, c);
    assert.ok(a.foes.length <= siegeRules.maxActive);
    if (i < 60) continue;
    if (i === 60) assert.equal(a.foes.length, siegeRules.maxActive);
    for (const e of a.foes) {
      assert.ok(!seen.has(e.view.id));
      seen.add(e.view.id);
      bosses += Number(e.view.boss >= 0);
      e.view.hp = 0;
      sent++;
    }
    a.sweep();
  }
  assert.equal(sent, b.count);
  assert.equal(bosses, 1);
  assert.equal(a.world.toSpawn, 0);
  assert.ok(sent > 10000);
});

void test('a long ride across signed chunk boundaries does not retain far companies or their targets', (t) => {
  const { world, id, player } = homestead();
  t.after(() => world.dispose());
  for (let i = 0; i < 360; i++) {
    const x = (i - 180) * 703,
      z = i % 2 === 0 ? 1083 : -3361;
    Object.assign(player, anchor(land.seed, { x, z }));
    for (let j = 0; j < 12; j++) world.step(world.now + 1000 / HZ);
    assert.ok(world.field.foes.length < 80);
    assert.equal(world.activeCells.size, 1);
    assert.ok(world.field.foes.every((e) => Math.hypot(e.view.x - x, e.view.z - z) < 150));
    if (i % 30 === 0) assert.ok(world.frame(id, fieldConfig).frontier!.sites.length < 100);
  }
  world.leave(fieldConfig.runId, id);
  for (let i = 0; i < 90; i++) world.step(world.now + 1000 / HZ);
  assert.equal(world.field.foes.length, 0);
  assert.equal(world.activeCells.size, 0);
});

void test('repeated defeats preserve only bounded history and saved layouts, charging every reclaim', (t) => {
  const { world, id, p, action, estate, order, seconds } = homestead();
  t.after(() => world.dispose());
  p.money.gold = 10000;
  const attempts = castleRules.history + 5;
  for (let i = 0; i < attempts; i++) {
    action(found);
    if (!i) {
      order(piece('wall', 0, 5));
      seconds(12);
      action({ type: 'savePlan', name: 'Outpost' });
    } else {
      action({ type: 'rebuild', id: estate().plans[0].id, confirm: true });
      seconds(12);
    }
    assert.equal(estate().castle!.parts[0]?.kind, 'wall');
    action({ ...start, risks: [] });
    const s = world.sieges.owners.get(id)!;
    hostileArea(s.a, s.c, 1, 100000);
    world.step(world.now + 1000 / HZ);
    const { save, grants } = finishSiege(land.seed, s.capture(), world.now, true);
    assert.equal(grants.length, 0);
    save.estate.revision++;
    world.load(save);
    world.step(world.now + 1000 / HZ);
    assert.equal(world.sieges.owners.size, 0);
    assert.equal(world.sieges.byMember.size, 0);
    const neighborhood = world
      .frame(id, fieldConfig)
      .frontier!.sites.flatMap((q) => landmarkSolids(land.seed, q));
    assert.deepEqual(world.field.scene.solids, neighborhood);
    assert.equal(estate().plans[0].name, 'Outpost');
  }
  assert.equal(p.money.gold, 10000 - attempts * (cores[0].cost + parts.wall.cost));
  assert.equal(estate().history.rebuilt, (attempts - 1) * (cores[0].cost + parts.wall.cost));
  assert.equal(estate().history.defeats, attempts);
  assert.equal(estate().history.records.length, castleRules.history);
});
