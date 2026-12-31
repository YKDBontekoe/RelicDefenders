import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { MasteryRank, WeaponId } from '../packages/content';
import { HZ, initPhysics } from '../packages/sim';
import { active } from '../packages/sim/arena';
import type { Travel } from '../packages/sim/frontier/roads';
import { FrontierWorld } from '../packages/sim/frontier/world';
import { fieldConfig, found, homestead, land } from './frontier.fixture';
import { basicHero } from './sim.fixture';

await initPhysics();

function step(world: FrontierWorld, id: string, count: number, technique = false) {
  const member = world.explorers.get(id)!.member;
  for (let i = 0; i < count; i++) {
    const seq = member.seq + 1;
    assert.ok(world.input(id, { seq, x: 0, z: 0, yaw: 0, pitch: 0, technique }));
    world.step(world.now + 1000 / HZ);
  }
}

function traveler(t: TestContext, weapon: number) {
  const { world, id, action, estate } = homestead();
  t.after(() => world.dispose());
  const deck = [basicHero()];
  deck[0].weapons[0] = { id: weapon, technique: MasteryRank.Evolved };
  world.leave(fieldConfig.runId, id);
  world.join(fieldConfig.runId, id, 'Alder', deck, []);
  const member = world.explorers.get(id)!.member;
  const go = (action: Travel) =>
    world.travel(fieldConfig.runId, id, { action, request: randomUUID(), revision: estate().revision });
  return { world, id, member, deck, go, action };
}

void test('releasing Wallbreaker in the saddle never fires it on dismount', (t) => {
  const { world, id, member, go } = traveler(t, WeaponId.SniperRifle);
  step(world, id, 10, true);
  assert.equal(active(member).draw, 10);
  go({ type: 'ride', mount: 0 });
  step(world, id, 1);
  go({ type: 'ride', mount: null });
  step(world, id, 3);
  assert.equal(member.view.lastShot, undefined);
  assert.equal(active(member).draw, 0);
  step(world, id, 10, true);
  step(world, id, 1);
  assert.ok(world.explorers.get(id)!.member.view.lastShot?.technique);
});

void test('travel clears a staff swap only on arrival and keeps its cooldown', (t) => {
  const { world, id, member, go } = traveler(t, WeaponId.Staff);
  step(world, id, 1, true);
  step(world, id, 1);
  const h = active(member);
  const rest = h.rest![0];
  assert.ok(rest > 0);
  assert.throws(() => go({ type: 'travel', to: 'home' }), /Discover/);
  assert.ok(h.again);
  go({ type: 'travel', to: 'outskirts' });
  assert.equal(h.rest![0], rest);
  assert.equal(h.again, undefined);
  const { x, z } = member.view;
  step(world, id, 1, true);
  assert.deepEqual([member.view.x, member.view.z], [x, z]);
});

void test('restoring a siege discards the half-drawn rifle without discharging it', (t) => {
  const { world, id, action, deck } = traveler(t, WeaponId.SniperRifle);
  action(found);
  action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
  step(world, id, 10, true);
  const siege = world.sieges.owners.get(id)!;
  const saved = siege.capture();
  assert.equal(saved.battle!.defenders[0].hero.deck[0].draw, 10);
  const next = new FrontierWorld(land, randomUUID());
  t.after(() => next.dispose());
  next.load(saved);
  next.join(fieldConfig.runId, id, 'Alder', deck, []);
  step(next, id, 3);
  const defender = next.explorers.get(id)!.member;
  assert.equal(defender.view.lastShot, undefined);
  assert.equal(active(defender).draw, 0);
  step(world, id, 1);
  assert.ok(world.explorers.get(id)!.member.view.lastShot?.technique);
});
