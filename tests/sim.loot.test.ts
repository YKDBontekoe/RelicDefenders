import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics, Mission, type Drop } from '../packages/sim';
import { at, type Arena } from '../packages/sim/arena';
import { claim, creditKill, reachableDrop, rollLoot, spread } from '../packages/sim/rewards';
import { interactions } from '../packages/sim/interactions';
import { originAttack } from '../packages/sim/damage';
import { spawn } from '../packages/sim/spawn';
import { EnemyId, ModeId, RegionId } from '../packages/content/ids';
import {
  applyReward,
  bagSpace,
  missionLoot,
  previewLoot,
  receive,
  SlotId,
  toLoadout,
} from '../packages/progression';
import { fixture } from './progress.fixture';
import { basicHero, commands, config } from './sim.fixture';
import { chosenLoot, cycleLoot, selectedLoot, visibleGear } from '../apps/client/play/lootMap';
import { focusDrop, pickupPreview } from '../apps/client/play/pickups';

await initPhysics();

void test('one explicit press collects the selected private item once, including overlap and stale input', () => {
  const game = new Mission(config());
  try {
    game.join('a', 'Mira', [basicHero()]);
    game.join('b', 'Rune', [basicHero(1)]);
    const a = (game as unknown as { a: Arena }).a;
    const m = a.members.get('a')!;
    const p = m.view;
    const make = (x: number, z: number): Drop => ({ x: p.x + x, y: p.y, z: p.z + z, loot: rollLoot(a, m) });
    const near = make(0, 1.9),
      side = make(0.7, 0),
      stack = make(0, 2.1);
    m.data.drops.push(side, stack, near);
    const input = (seq: number, interact = false, pickupId?: string, yaw = 0) => ({
      seq,
      x: 0,
      z: 0,
      pitch: 0,
      yaw,
      interact,
      pickupId,
    });
    const step = (...args: Parameters<typeof input>) => {
      assert.equal(game.input('a', input(...args)), true);
      game.step();
    };
    step(1);
    const pocket = game.privateState('a');
    assert.equal(pocket.promptKind, 'loot');
    assert.deepEqual(pocket.pickupIds, [near.loot.id, stack.loot.id, side.loot.id]);
    assert.deepEqual(game.privateState('b').drops, []);
    assert.equal(game.privateState('b').pickupIds, undefined);
    assert.ok(!JSON.stringify(game.snapshot()).includes(near.loot.id));
    step(2, false, undefined, Math.PI / 2);
    assert.equal(game.privateState('a').pickupIds![0], side.loot.id);
    assert.deepEqual(game.drainRewards(), []);
    cycleLoot(pocket);
    assert.equal(selectedLoot(pocket), stack.loot.id);
    cycleLoot(pocket, -1);
    assert.equal(selectedLoot(pocket), near.loot.id);
    cycleLoot(pocket, -1);
    assert.equal(selectedLoot(pocket), side.loot.id);
    step(3, true, side.loot.id);
    assert.equal(game.input('a', input(3, true, side.loot.id)), false);
    step(4, true, near.loot.id);
    step(5);
    step(6, true, side.loot.id);
    assert.deepEqual(
      game.drainRewards().flatMap((g) => g.loot),
      [side.loot],
    );
    assert.equal(m.data.drops.length, 2);
    const send = commands(game);
    assert.ok(send('b', { type: 'claim', id: stack.loot.id }));
    assert.equal(send('a', { type: 'claim', id: stack.loot.id }), null);
    assert.ok(send('a', { type: 'claim', id: stack.loot.id }));
    assert.deepEqual(
      game.drainRewards().flatMap((g) => g.loot),
      [stack.loot],
    );
    assert.deepEqual(m.data.drops, [near]);
  } finally {
    chosenLoot.value = undefined;
    game.dispose();
  }
});

void test('a haul lands in separate reachable spots on every map and never floats', () => {
  for (const map of Object.values(RegionId).filter((id) => id !== RegionId.Headquarters)) {
    const game = new Mission(config({ map }));
    try {
      game.join('a', 'Mira', [basicHero()]);
      const a = (game as unknown as { a: Arena }).a;
      const m = a.members.get('a')!;
      const center = at(m.view);
      const points = Array.from({ length: 12 }, (_, i) => spread(a, center, i));
      assert.deepEqual(points[0], center);
      assert.deepEqual(spread(a, center, 12), center);
      for (const p of points) assert.equal(reachableDrop(a, m, { ...p, loot: rollLoot(a, m) }), true);
      const moved = points.filter((p) => p.x !== center.x || p.z !== center.z);
      assert.ok(moved.length >= 6, map + ' spread only ' + moved.length);
      for (const [i, p] of moved.entries())
        for (const q of moved.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.7);
      // Nothing holds a piece up here, so it keeps to the landing point.
      const raised = { ...center, y: center.y + 4 };
      assert.deepEqual(spread(a, raised, 3), raised);
    } finally {
      game.dispose();
    }
  }
});

void test('true 3D range and an actual solid block both the prompt and a direct claim through the wall', () => {
  const game = new Mission(config({ map: RegionId.Headquarters, mode: ModeId.Headquarters }));
  try {
    game.join('a', 'Scout', [basicHero()]);
    const a = (game as unknown as { a: Arena }).a;
    const m = a.members.get('a')!;
    const post = a.scene.solids.find((s) => s.alcove && s.h > 3 && s.w < 1)!;
    Object.assign(m.view, { x: post.x - 1.1, z: post.z, y: 0 });
    const behind = { ...at(m.view), x: post.x + 1.1, loot: rollLoot(a, m) };
    const above = { ...at(m.view), y: 3.51, loot: rollLoot(a, m) };
    m.data.drops.push(behind, above);
    interactions(a, m, false);
    assert.notEqual(m.data.promptKind, 'loot');
    for (const d of [behind, above]) {
      assert.equal(reachableDrop(a, m, d), false);
      assert.match(claim(a, m, d.loot.id)!, /clear path/);
    }
    const blocked = focusDrop({ ...m.view, yaw: Math.PI / 2 }, [behind], undefined, undefined, (from, to) =>
      a.physics.clear(from, to),
    );
    assert.equal(blocked, undefined);
    assert.equal(m.data.drops.length, 2);
    m.view.x = post.x + 1.1;
    assert.equal(reachableDrop(a, m, behind), true);
  } finally {
    game.dispose();
  }
});

void test('a boss roll retains its preview after a level, target and pity change and lands in overflow', () => {
  const { p, h, ctx } = fixture();
  const game = new Mission(config());
  try {
    game.join(p.id, p.name, toLoadout(p));
    const a = (game as unknown as { a: Arena }).a;
    const m = a.members.get(p.id)!;
    p.pity[0] = 14;
    p.target = SlotId.Helm;
    game.setLootContext(
      p.id,
      missionLoot(() => p),
    );
    spawn(a, EnemyId.Grunt, 0, 0, false, at(m.view));
    const foe = a.foes[0];
    creditKill(a, foe, originAttack(m, 'weapon', { id: 0 }, 0, m.view));
    assert.ok(m.earn.essence > 0 && m.earn.crystals > 0 && m.view.mana > 0);
    const ground = m.data.drops;
    assert.equal(ground.length, 4);
    assert.equal(ground.filter((d) => d.loot.boss === 0).length, 1);
    assert.ok(ground.slice(1).every((d) => previewLoot(p, d.loot, 0).tier >= 2));
    const d = ground[0],
      preview = pickupPreview(p, { id: h.id, weapon: 0 }, d, 0)!;
    assert.equal(preview.gear.unique, 0);
    const last = visibleGear(p, ground, 0);
    assert.equal(visibleGear(p, ground, 0), last);
    const target = visibleGear(p, ground, 0, d.loot.id);
    assert.equal(target[0].targeted, true);
    assert.equal(last[0].targeted, false);
    assert.equal(target[0].slot, preview.gear.slot);
    h.level = 84;
    p.target = SlotId.Boots;
    p.pity[0] = 0;
    assert.deepEqual(previewLoot(p, d.loot, 0), preview.gear);
    while (bagSpace(p) > 0) receive(p, { ...preview.gear, id: ctx.uuid() });
    const gold = p.money.gold;
    assert.equal(claim(a, m, d.loot.id), null);
    const [reward] = game.drainRewards();
    applyReward(p, reward, ctx);
    const stored = p.items.find((i) => i.sourceDrop === d.loot.id)!;
    assert.deepEqual(stored, { ...preview.gear, sourceDrop: d.loot.id, id: stored.id, location: 'overflow' });
    assert.equal(bagSpace(p), 0);
    assert.equal(p.money.gold, gold, 'checkpoint earnings are not paid twice on pickup');
  } finally {
    game.dispose();
  }
});

void test('a held boss drop cannot reuse a guaranteed signature after reconnect', () => {
  const { p } = fixture();
  const game = new Mission(config());
  try {
    p.pity[0] = p.pity[1] = 14;
    game.join(p.id, p.name, toLoadout(p));
    game.setLootContext(
      p.id,
      missionLoot(() => p),
    );
    const a = (game as unknown as { a: Arena }).a;
    const m = a.members.get(p.id)!;
    const kill = (boss: number) => {
      spawn(a, EnemyId.Grunt, 0, boss, false, at(m.view));
      creditKill(a, a.foes.at(-1)!, originAttack(m, 'weapon', { id: 0 }, 0, m.view));
      return m.data.drops.findLast((d) => d.loot.boss === boss)!.loot;
    };
    const first = kill(0);
    assert.equal(previewLoot(p, first, 0).unique, 0);
    game.disconnect(p.id);
    game.reconnect(p.id);
    assert.equal(kill(0).roll?.pity, 0);
    assert.equal(kill(1).roll?.pity, 14);
    assert.equal(p.pity[0], 14);
    assert.equal(m.data.drops.filter((d) => d.loot.boss >= 0).length, 3);
    assert.equal(m.data.drops.filter((d) => previewLoot(p, d.loot, 0).unique < 0).length, 9);
    assert.equal(previewLoot(p, first, 0).unique, 0);
  } finally {
    game.dispose();
  }
});
