import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { initPhysics } from '../packages/sim';
import { emptyEstate } from '../packages/content/frontier/estate';
import { siteAt, field } from '../packages/content/frontier/land';
import { roadRules, traveling, mounts } from '../packages/content/frontier/roads';
import { supplies } from '../packages/content/frontier/services';
import { bodyAt, bodyOf, move } from '../packages/sim/move';
import { frontierSchema } from '../packages/sim/frontier/schema';
import type { FrontierIntent } from '../packages/sim/types';
import { applyDelta, delta } from '../packages/contracts/patch';
import { fieldConfig, homestead, land, found, piece } from './frontier.fixture';
import { basicHero } from './sim.fixture';

await initPhysics();

function journey() {
  const h = homestead(2);
  const { world, id, estate } = h;
  const go = (action: FrontierIntent, request = randomUUID(), revision = estate().revision) =>
    world.travel(fieldConfig.runId, id, frontierSchema.parse({ action, request, revision }));
  function run(ticks: number) {
    for (let i = 0; i < ticks; i++) world.step(world.now + 1000 / 30);
  }
  return { ...h, go, run };
}

void test('the mounted rider matches prediction and crosses a chunk in view of a second party', () => {
  const { world, id, go, player, run, action } = journey();
  try {
    world.load({ owner: 'peer', name: 'Fellow', estate: emptyEstate() });
    world.join('second', 'peer', 'Fellow', [basicHero()], []);
    const before = world.frame('peer', fieldConfig);
    const peer = world.explorers.get('peer')!.member.view;
    assert.ok(Math.hypot(peer.x - player.x, peer.z - player.z) >= 1.9);
    const request = randomUUID();
    assert.throws(() => go({ type: 'ride', mount: mounts.length }));
    assert.throws(() => go({ type: 'ride', mount: 1 }, request, 5), /Refresh/);
    assert.equal(go({ type: 'ride', mount: 1 }, request), mounts[1].name);
    assert.throws(() => go({ type: 'ride', mount: null }, request), /Already/);
    assert.throws(() => action(found), /foot/);
    const predicted = bodyOf(player);
    const runner = bodyOf(player);
    delete runner.riding;
    for (let seq = 1; seq <= 120; seq++) {
      const frame = { seq, x: 1, z: 0, pitch: 0, yaw: 0, dodge: seq === 30, slide: seq === 40, fire: true };
      assert.ok(world.input(id, frame));
      move(predicted, frame, world.field.scene);
      move(runner, frame, world.field.scene);
      run(1);
    }
    assert.equal(predicted.dodges, 2);
    assert.equal(predicted.slideTicks, 0);
    assert.ok(player.x > field.chunk && player.x > runner.x * 1.7);
    assert.ok(Math.abs(predicted.x - player.x) < 0.001);
    const after = world.frame('peer', fieldConfig, before);
    assert.equal(after.players.find((q) => q.id === id)?.riding, 1);
    assert.deepEqual(applyDelta(before, delta(before, after)), after);
    go({ type: 'ride', mount: null });
    const off = world.frame('peer', fieldConfig, after);
    assert.equal(off.players.find((q) => q.id === id)?.riding, undefined);
    assert.deepEqual(applyDelta(after, delta(after, off)), off);
    assert.throws(() => go({ type: 'ride', mount: 0 }), /Wait/);
  } finally {
    world.dispose();
  }
});

void test('travel requires a discovered station or an owned castle and cannot skip a siege or combat', () => {
  const { world, id, go, player, run, action, estate, p } = journey();
  const stop = siteAt(land.seed, { x: 4, z: 1 })!;
  const travel = { type: 'travel', to: stop.id } as const;
  try {
    assert.throws(() => go(travel), /Discover/);
    assert.throws(() => go({ type: 'travel', to: 'home' }), /Discover/);
    action(found);
    assert.throws(() => action({ type: 'discover', site: stop.id }), /closer/);
    Object.assign(player, bodyAt(stop));
    action({ type: 'discover', site: stop.id });
    assert.deepEqual(estate().waypoints, [stop]);
    assert.throws(() => action({ type: 'discover', site: stop.id }), /Already/);
    const budget = p.money.gold;
    go({ type: 'travel', to: 'home' });
    assert.ok(Math.hypot(player.x, player.z) < 6);
    assert.equal(p.money.gold, budget);
    assert.throws(() => go(travel), /Wait/);
    run(roadRules.travelDelay);
    go(travel);
    assert.ok(Math.hypot(player.x - stop.x, player.z - stop.z) <= roadRules.reach);
    action({ type: 'forget', site: stop.id, confirm: true });
    run(roadRules.travelDelay);
    assert.throws(() => go(travel), /Discover/);
    world.explorers.get(id)!.combatUntil = world.tick + 1;
    assert.throws(() => go({ type: 'travel', to: 'home' }), /combat/);
    assert.throws(() => go({ type: 'ride', mount: 1 }), /combat/);
    run(1);
    go({ type: 'travel', to: 'home' });
    action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
    assert.throws(() => go({ type: 'travel', to: 'outskirts' }), /siege/);
    assert.throws(() => go({ type: 'ride', mount: 2 }), /siege/);
  } finally {
    world.dispose();
  }
});

void test('time, proximity and private cache receipts govern rewards and merchant trades', () => {
  const { world, player, p, action, estate, seconds } = journey();
  try {
    const chest = siteAt(land.seed, { x: -1, z: 0 })!;
    const search = { type: 'search', site: chest.id } as const;
    assert.throws(() => action(search), /closer/);
    Object.assign(player, bodyAt(chest));
    const start = p.money.gold;
    action(search);
    assert.ok(p.money.gold >= start + 10);
    assert.throws(() => action(search), /already/);
    seconds(roadRules.searchDelay / 1000);
    action(search);
    assert.ok(estate().searched[chest.id] > world.now);
    const shop = siteAt(land.seed, { x: 0, z: -4 })!;
    Object.assign(player, bodyAt(shop));
    const cash = p.money.gold;
    action({ type: 'supplies', site: shop.id, buy: true });
    action({ type: 'supplies', site: shop.id, buy: false });
    assert.equal(p.money.gold, cash - supplies.buy + supplies.sell);
    action({ type: 'discover', site: shop.id });
    // Catch the moving caravan, outside its raid stop.
    let cart = traveling(land.seed, field.spawn, world.now, 280).find((q) => q.kind === 'caravan')!;
    if (cart.signal) {
      seconds(roadRules.stopSeconds);
      cart = traveling(land.seed, field.spawn, world.now, 280).find((q) => q.kind === 'caravan')!;
    }
    assert.equal(cart.signal, undefined);
    Object.assign(player, bodyAt(cart));
    action({ type: 'supplies', site: cart.id, buy: true });
    seconds(roadRules.caravanSeconds / 2);
    assert.throws(() => action({ type: 'supplies', site: cart.id, buy: true }), /closer/);
    assert.equal(p.money.gold, cash - supplies.buy + supplies.sell - supplies.caravanPrice);
  } finally {
    world.dispose();
  }
});

void test('moonmoths give a local clue, while the chest, search cooldown and learned lantern stay private', (t) => {
  const { world, player, id, p, estate, action, seconds, order } = journey();
  t.after(() => world.dispose());
  const glade = siteAt(land.seed, { x: -4, z: 0 })!;
  assert.equal(glade.kind, 'hollow');
  const search = { type: 'search', site: glade.id } as const;
  action(found);
  assert.throws(() => order(piece('moth', 4, 0)), /Unlock/);
  world.load({ owner: 'peer', name: 'Guest', estate: emptyEstate() });
  world.join('second', 'peer', 'Guest', [basicHero()], []);
  const other = world.explorers.get('peer')!.member.view;
  const clue = () => world.frame(id, fieldConfig).frontier!.sites.find((q) => q.id === glade.id);
  Object.assign(player, bodyAt(glade), { x: glade.x + field.moths + 0.1 });
  assert.equal(clue(), undefined);
  player.x = glade.x + field.moths - 0.1;
  assert.ok(clue());
  assert.throws(() => action(search), /closer/);
  Object.assign(other, bodyAt(glade));
  Object.assign(player, bodyAt(glade));
  const budget = p.money.gold;
  assert.match(action(search), /Moonmoth lantern/);
  assert.ok(p.money.gold >= budget + 16);
  assert.deepEqual(estate().rewards, ['moth']);
  assert.ok(world.privateState(id).frontier!.estate.searched[glade.id] > world.now);
  const peer = world.privateState('peer').frontier!.estate;
  assert.deepEqual(peer.rewards, []);
  assert.equal(peer.searched[glade.id], undefined);
  assert.ok(!JSON.stringify(world.frame('peer', fieldConfig)).includes('searched'));
  assert.throws(() => action(search), /already/);
  seconds(roadRules.searchDelay / 1000);
  assert.doesNotMatch(action(search), /Moonmoth/);
  assert.deepEqual(estate().rewards, ['moth']);
  Object.assign(player, bodyAt({ x: 0, y: 3, z: -5 }));
  order(piece('moth', 4, 0));
  seconds(4);
  assert.equal(estate().castle!.parts.at(-1)?.kind, 'moth');
});
