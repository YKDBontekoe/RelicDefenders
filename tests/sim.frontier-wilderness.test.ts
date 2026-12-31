import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { initPhysics, HZ } from '../packages/sim';
import { CompanionId, EnemyId, FormId } from '../packages/content';
import { emptyEstate } from '../packages/content/frontier/estate';
import { excursions, patrol } from '../packages/content/frontier/encounters';
import { siteAt, sitesNear, field } from '../packages/content/frontier/land';
import { traveling, roadRules } from '../packages/content/frontier/roads';
import { cartTrack } from '../packages/content/frontier/geography';
import { hit, originAttack, hostileArea } from '../packages/sim/damage';
import { dispatchPet, recallPet } from '../packages/sim/companions';
import { bodyAt } from '../packages/sim/move';
import { within, active } from '../packages/sim/arena';
import { basicHero } from './sim.fixture';
import { homestead, land, fieldConfig, found, piece } from './frontier.fixture';

await initPhysics();

function expedition() {
  const h = homestead(2);
  const { world, id } = h;
  const a = world.field,
    m = a.members.get(id)!;
  function step(n = 1) {
    for (let i = 0; i < n; i++) world.step(world.now + 1000 / HZ);
  }
  const weapon = () => originAttack(m, 'weapon', m.build[0].weapons[0], 0, m.view);
  return { ...h, a, m, step, weapon };
}
const camp = siteAt(land.seed, { x: 0, z: 1 })!;
const travel = { action: { type: 'travel' as const, to: 'outskirts' }, request: randomUUID(), revision: 0 };

void test('patrols chase a Ranger double only while its companion is on duty', (t) => {
  const { world, a, step, m } = expedition();
  t.after(() => world.dispose());
  Object.assign(m.view, bodyAt({ ...camp, z: camp.z - 6 }));
  step(12);
  const guard = a.foes.find((e) => !e.view.flying && within(e.view, camp, 6))!;
  const pet = { id: CompanionId.SpiritFox, stage: 2, rare: false, accessory: 0, form: FormId.Ranger };
  m.build[0].pet = pet;
  dispatchPet(a, m, guard.view, a.uid(), originAttack(m, 'pet', pet, 0, m.view));
  step(12);
  const decoy = a.posts[0].double!;
  assert.equal(guard.lure, decoy);
  assert.equal(a.frontier!.target(guard, m)?.attack, decoy.view.id);
  recallPet(a, m);
  assert.equal(decoy.view.hp, 0);
  assert.notEqual(a.frontier!.target(guard, m)?.attack, decoy.view.id);
});

void test('a roaming group fights multiple parties, drops a private cache and cannot pay twice', (t) => {
  const { world, id, a, p, action, step, m, weapon } = expedition();
  t.after(() => world.dispose());
  Object.assign(m.view, bodyAt({ ...camp, z: camp.z - 6 }));
  world.load({ owner: 'visitor', name: 'Visitor', estate: emptyEstate() });
  world.join('other', 'visitor', 'Visitor', [basicHero()], []);
  const other = a.members.get('visitor')!;
  Object.assign(other.view, bodyAt(camp));
  step(12);
  const guards = a.foes.filter((e) => within(e.view, camp, 6));
  assert.equal(guards.length, 4);
  const loot = { type: 'plunder' as const, site: camp.id };
  const at = guards[0].view.z;
  assert.throws(() => action(loot), /own reward/);
  step(11);
  assert.notEqual(guards[0].view.z, at);
  for (const enemy of guards) hit(a, weapon(), enemy, 1e7);
  assert.equal(world.privateState(id).frontier?.caches?.[0].id, camp.id);
  assert.equal(world.privateState('visitor').frontier?.caches, undefined);
  assert.ok(!JSON.stringify(world.frame('visitor', fieldConfig)).includes('Raider supplies'));
  assert.throws(() => world.travel(fieldConfig.runId, id, travel), /combat/);
  assert.throws(() => action(loot), /combat/);
  const cash = p.money.gold;
  step(HZ * excursions.peace);
  Object.assign(m.view, bodyAt(camp));
  action(loot);
  assert.equal(p.money.gold - cash, patrol(land.seed, camp)!.gold);
  assert.throws(() => action(loot), /own reward/);
  assert.equal(world.privateState(id).frontier?.caches, undefined);
  assert.equal(p.money.gold - cash, patrol(land.seed, camp)!.gold);
});

for (const [cell, prize] of [
  [{ x: 6, z: 1 }, 'Glade relic'],
  [{ x: 8, z: 10 }, 'Scout satchel'],
] as const) {
  void test(prize + ' pays for the original patrol at the separate cache marker', (t) => {
    const { world, id, a, p, action, step, m, weapon } = expedition();
    t.after(() => world.dispose());
    const site = siteAt(land.seed, cell)!;
    const patrolAtSite = patrol(land.seed, site)!;
    assert.equal(patrolAtSite.name, prize);
    Object.assign(m.view, bodyAt({ ...site, z: site.z - 6 }));
    step(12);
    const guards = a.foes.filter((e) => within(e.view, site, 7));
    assert.equal(guards.length, patrolAtSite.pack.length);
    for (const foe of guards) hit(a, weapon(), foe, 1e7);
    const cache = world.privateState(id).frontier?.caches?.find((q) => q.id === site.id);
    assert.ok(cache && cache.name === prize);
    assert.equal(cache.z, site.z - 3.8);
    assert.equal(patrol(land.seed, cache), undefined);
    step(HZ * excursions.peace);
    const claim = { type: 'plunder', site: site.id } as const;
    const before = p.money.gold;
    Object.assign(m.view, bodyAt({ ...site, z: site.z + 4 }));
    assert.throws(() => action(claim), /own reward/);
    Object.assign(m.view, bodyAt(cache));
    assert.ok(action(claim).includes(prize));
    assert.throws(() => action(claim), /own reward/);
    assert.equal(p.money.gold - before, patrolAtSite.gold);
  });
}

void test('roaming attacks dismount a traveler and recover them without any damage to a castle', (t) => {
  const { world, a, id, m, step, castle, action, order } = expedition();
  t.after(() => world.dispose());
  action(found);
  order(piece('wall', 0, 4));
  step(120);
  const wall = castle().parts[0],
    hp = wall.hp,
    core = castle().hp;
  hostileArea(a, castle(), 10, 1e6);
  assert.equal(wall.hp, hp);
  assert.equal(castle().hp, core);
  if (m.view.state === 'dead') step(HZ * excursions.respawn);
  step(HZ * excursions.peace);
  Object.assign(m.view, bodyAt(camp));
  world.travel(fieldConfig.runId, id, {
    action: { type: 'ride', mount: 2 },
    request: randomUUID(),
    revision: world.estates.get(id)!.estate.revision,
  });
  const health = active(m).hp;
  for (let i = 0; i < 240 && active(m).hp === health; i++) step();
  assert.ok(active(m).hp < health);
  assert.equal(m.view.riding, undefined);
  hostileArea(a, m.view, 4, 1e6);
  assert.equal(m.view.state, 'dead');
  step(excursions.respawn * HZ);
  assert.equal(m.view.state, 'alive');
  assert.ok(Math.hypot(m.view.x - field.spawn.x, m.view.z - field.spawn.z) < 2);
  assert.equal(castle().hp, core);
  assert.equal(wall.hp, hp);
});

void test('boss and elite patrols sleep outside interest, rift storms rotate and dormant sites cost no AI', (t) => {
  const { world, a, player, step } = expedition();
  t.after(() => world.dispose());
  const sites = sitesNear(land.seed, field.spawn, 1200);
  const boss = sites.find(
    (q) =>
      q.kind === 'boss' &&
      !sites.some((t) => (t.kind === 'settlement' || t.kind === 'stone') && within(q, t, 32)),
  )!;
  Object.assign(player, bodyAt({ ...boss, z: boss.z - 20 }));
  step(12);
  assert.ok(a.foes.some((e) => e.view.boss === patrol(land.seed, boss)?.boss));
  assert.equal(a.world.bossIntro, 0);
  step(172);
  assert.ok(a.foes.some((e) => e.view.boss >= 0 && e.view.tell));
  const start = traveling(land.seed, field.spawn, world.now, 260).find((q) => q.kind === 'rift')!;
  const next = traveling(land.seed, field.spawn, world.now + roadRules.eventSeconds * 1000, 260).find(
    (q) => q.kind === 'rift',
  )!;
  assert.notEqual(start.id, next.id);
  assert.ok(patrol(land.seed, next)?.elite);
  assert.ok(patrol(land.seed, next)?.pack.includes(EnemyId.RiftMage));
  world.connect(player.id, false);
  step(24);
  assert.equal(world.activeCells.size, 0);
  assert.equal(a.foes.length, 0);
});

void test('ground guards round tent corners and reach a traveler behind the fort rampart', (t) => {
  const { world, a, m, step } = expedition();
  t.after(() => world.dispose());
  const forts = sitesNear(land.seed, field.spawn, 910).filter((q) => q.trail && q.kind === 'fort');
  assert.ok(forts.length > 0);
  for (const q of [camp, ...forts]) {
    const fort = q.kind === 'fort';
    Object.assign(m.view, bodyAt({ ...q, x: q.x + (fort ? 0 : 5.61), z: q.z + (fort ? 12 : 9) }));
    step(12);
    const guard = a.foes.find((e) => e.view.kind === EnemyId.Grunt && within(e.view, q, 6));
    assert.ok(guard, q.name);
    Object.assign(guard.view, { x: m.view.x, y: q.y, z: q.z + (fort ? 4 : 1) });
    const v = guard.view,
      start = v.z;
    let arrived = false,
      bypassed = false;
    for (let i = 0; i < 720; i++) {
      const { at, attack } = a.frontier!.target(guard, m)!;
      if (attack === m.view.id) {
        arrived = true;
        break;
      }
      const d = Math.hypot(at.x - v.x, at.z - v.z);
      const k = d ? Math.min(1, 0.129 / d) : 0;
      a.nav.walk(v, v.x + (at.x - v.x) * k, v.z + (at.z - v.z) * k);
      assert.equal(a.nav.blocked(v.x, v.z), false);
      const barrier = fort ? 8.2 : 4.96;
      if (Math.abs(v.z - q.z - barrier) < 0.22 && Math.abs(v.x - m.view.x) > (fort ? 4.93 : 2.41))
        bypassed = true;
      a.world.tick++;
    }
    assert.ok(
      bypassed,
      q.name + ' must leave the blocked line at ' + (guard.view.x - q.x) + ', ' + (guard.view.z - q.z),
    );
    assert.ok(arrived && guard.view.z > start, q.name + ' must reach melee distance');
  }
});

void test('the stalled caravan is shared, but only contributors earn cargo and the merchant waits for relief', (t) => {
  const { world, id, a, p, action, step, m, weapon } = expedition();
  t.after(() => world.dispose());
  const now = world.now;
  const cartAt = (at: number) =>
    traveling(land.seed, field.spawn, at, 284).find((q) => q.kind === 'caravan')!;
  let cart = cartAt(now);
  for (let i = 0; i < roadRules.caravanSeconds; i++) {
    const at = now + i * 1000;
    cart = cartAt(at);
    if (cart.signal && cartAt(at + 45000).signal) {
      world.now = at;
      break;
    }
  }
  assert.equal(cart.signal, 'distress');
  assert.equal(cartAt(world.now + 40000).id, cart.id);
  assert.notEqual(cartAt(world.now + 180000).id, cart.id);
  const move = (x: number, z: number) => Object.assign(m.view, bodyAt({ x, z, y: a.nav.height(x, z) }));
  move(cart.x, cart.z - 4);
  step(12);
  const stop = () => world.frame(id, fieldConfig).frontier!.sites.find((q) => q.id === cart.id);
  const trade = { type: 'supplies', buy: true, site: cart.id } as const;
  assert.throws(() => action(trade), /raiders/);
  assert.equal(stop()?.signal, 'distress');
  const pack = a.foes.filter((e) => within(e.view, cart, 5.5));
  assert.equal(pack.length, 5);
  assert.equal(pack.filter((q) => q.view.elite).length, 1);
  for (const enemy of pack) hit(a, weapon(), enemy, 1e7);
  assert.equal(stop()?.signal, 'rescued');
  const cache = world.privateState(id).frontier?.caches?.find((q) => q.id === cart.id);
  assert.equal(cache?.name, 'Trader’s strongbox');
  assert.ok(cache && Math.abs(cache.x - cart.x) > 3);
  move(0, 0);
  step(12);
  move(cart.x, cart.z);
  step(HZ * excursions.peace);
  assert.equal(stop()?.signal, 'rescued');
  const before = p.money.gold;
  const claim = { type: 'plunder', site: cart.id } as const;
  action(claim);
  assert.equal(p.money.gold, before + 18);
  assert.throws(() => action(claim), /own reward/);
  action(trade);
  world.step(world.now + roadRules.caravanSeconds * 1000);
  step(12);
  assert.equal(stop(), undefined);
  assert.ok(
    world.frame(id, fieldConfig).frontier!.sites.some((q) => q.signal === 'distress' && q.id !== cart.id),
  );
});

void test('rift storms stay outside villages and the rerouted marker leads to a real encounter', (t) => {
  const { world, a, id, player, step } = expedition();
  t.after(() => world.dispose());
  // This slot used to show a purple portal in Hearthcross, but the village ward prevented any enemies spawning.
  const turn = 2997328;
  world.now = turn * roadRules.eventSeconds * 1000;
  const storm = traveling(land.seed, field.spawn, world.now, 260).find((q) => q.kind === 'rift')!;
  const town = siteAt(land.seed, { x: 0, z: -4 })!;
  assert.equal(storm.id, 'rift/0,0/' + turn);
  assert.ok(!within(storm, town, excursions.leash + roadRules.plaza), 'storm inside market patrol range');
  Object.assign(player, bodyAt({ ...storm, z: storm.z - 10 }));
  step(12);
  const marker = world.frame(id, fieldConfig).frontier!.sites.find((q) => q.id === storm.id);
  assert.deepEqual(marker, storm);
  assert.ok(a.foes.some((e) => e.view.kind === EnemyId.RiftMage && within(e.view, storm, 7)));
  const other = traveling(land.seed, { x: storm.x + 55, z: storm.z }, world.now, 72);
  assert.deepEqual(
    other.find((q) => q.id === storm.id),
    marker,
  );
});

void test('recurring storms clear the caravan road, quest landmarks and travel destinations', () => {
  for (const [seed, x, z] of [
    [land.seed, 0, 0],
    [11, -3, 2],
    [77, 2, -1],
    [9204, -4, -1],
  ]) {
    const center = { x: x * field.districts, z: z * field.districts };
    const sites = sitesNear(seed, center, 253);
    for (let i = 0; i < 144; i++) {
      const now = (2997328 + i) * roadRules.eventSeconds * 1000;
      const storm = traveling(seed, center, now, 230).find((q) => q.kind === 'rift')!;
      assert.ok(storm);
      assert.ok(
        cartTrack(storm.x - center.x, storm.z - center.z) > roadRules.stormMargin,
        'blocked caravan route',
      );
      for (const q of sites) {
        const clearance =
          q.kind === 'settlement'
            ? excursions.leash + roadRules.plaza
            : q.kind === 'stone'
              ? excursions.sanctuary
              : roadRules.stormMargin;
        assert.ok(!within(storm, q, clearance), 'storm overlaps ' + q.kind + ' at ' + q.id);
      }
    }
  }
});

void test('claiming near a camp removes the hostile marker wherever guards have to retreat', (t) => {
  const { world, a, id, action, player, step } = expedition();
  t.after(() => world.dispose());
  const marked = () => world.frame(id, fieldConfig).frontier!.sites.some((q) => q.id === camp.id);
  const x = camp.x,
    z = camp.z - 38;
  Object.assign(player, bodyAt({ x, y: a.nav.height(x, z - 5), z: z - 5 }));
  step(12);
  assert.ok(marked());
  assert.ok(a.foes.some((e) => within(e.view, camp, 10)));
  action({ type: 'claim', x, z });
  step(12);
  assert.equal(marked(), false);
  assert.equal(
    a.foes.some((e) => within(e.view, camp, 10)),
    false,
  );
});

void test('a cleared storm stays quiet until it resets, and only its defender gets a cache', (t) => {
  const { world, a, id, m, step, weapon } = expedition();
  t.after(() => world.dispose());
  world.now = 2997328 * roadRules.eventSeconds * 1000;
  const storm = traveling(land.seed, field.spawn, world.now, 260).find((q) => q.kind === 'rift')!;
  const approach = { ...storm, z: storm.z - 9 };
  Object.assign(m.view, bodyAt(approach));
  world.load({ owner: 'witness', name: 'Witness', estate: emptyEstate() });
  world.join('other', 'witness', 'Witness', [basicHero()], []);
  const visitor = a.members.get('witness')!;
  Object.assign(visitor.view, bodyAt(approach));
  const portal = () => world.frame('witness', fieldConfig).frontier!.sites.find((q) => q.id === storm.id);
  const attackers = () => a.foes.filter((e) => within(e.view, storm, 7) && e.view.hp > 0);
  step(12);
  assert.ok(portal() && !portal()?.cleared);
  assert.equal(attackers().length, 4);
  for (const foe of attackers()) hit(a, weapon(), foe, 1e7);
  step(12);
  assert.equal(portal()?.cleared, true);
  assert.equal(world.privateState(id).frontier!.caches?.[0]?.name, 'Stormglass cache');
  assert.equal(world.privateState('witness').frontier!.caches, undefined);
  assert.ok(!JSON.stringify(portal()).includes('Stormglass'));
  const leave = () => {
    const p = { ...field.spawn, y: a.nav.height(field.spawn.x, field.spawn.z) };
    Object.assign(m.view, bodyAt(p));
    Object.assign(visitor.view, bodyAt(p));
    step(12);
  };
  leave();
  Object.assign(visitor.view, bodyAt(approach));
  step(12);
  assert.ok(portal()?.cleared);
  assert.equal(attackers().length, 0);
  leave();
  // Everyone left. Run an ordinary reset outside the interest area.
  world.connect(id, false);
  world.connect('witness', false);
  step((excursions.reset + 1) * HZ);
  world.connect('witness', true);
  Object.assign(visitor.view, bodyAt(approach));
  step(12);
  assert.equal(portal()?.cleared, undefined);
  assert.equal(attackers().length, 4);
  assert.ok(!world.privateState(id).frontier!.caches?.length);
});
