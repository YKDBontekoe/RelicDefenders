import test from 'node:test';
import assert from 'node:assert/strict';
import { initPhysics } from '../packages/sim';
import { spawn } from '../packages/sim/spawn';
import { EnemyId } from '../packages/content';
import { hostileArea } from '../packages/sim/damage';
import { bodyAt, move } from '../packages/sim/move';
import { type Layout } from '../packages/content/layout';
import { parts } from '../packages/content/frontier/rules';
import { found, homestead, piece } from './frontier.fixture';

await initPhysics();

function approach(yaw: number) {
  const x = Math.round(Math.sin(yaw)),
    z = Math.round(Math.cos(yaw));
  const point = (forward: number, up = 0, right = 0) => ({
    x: 11 + x * forward + z * right,
    y: 3 + up,
    z: 10 + z * forward - x * right,
  });
  const walk = (scene: Layout, from: number, sign: number, mounted = false) => {
    const b = bodyAt(point(from));
    if (mounted) b.riding = 0;
    let high = b.y;
    for (let seq = 1; seq <= 90; seq++) {
      move(b, { seq, x: x * sign, z: z * sign, yaw: 0, pitch: 0 }, scene);
      high = Math.max(high, b.y);
      if (((b.x - 11) * x + (b.z - 10) * z) * sign > 5.2) break;
    }
    return { at: (b.x - 11) * x + (b.z - 10) * z, high: high - 3 };
  };
  return { point, walk };
}

function site(kind: 'gatehouse' | 'gate' | 'door' | 'drawbridge', yaw: number) {
  const home = homestead();
  home.action(found);
  home.p.money.gold = 12000;
  home.castle().level = home.estate().knowledge = 3;
  Object.assign(home.player, approach(yaw).point(-6));
  home.order(piece(kind, 11, 10, 0, yaw));
  home.seconds(70);
  const id = home.castle().parts[0].id;
  return { ...home, ...approach(yaw), id, toggle: () => home.action({ type: 'gate', id }) };
}
const rotations = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

void test('the closed wooden leaf blocks the centre, leaving both recesses of the gatehouse walkable', (t) => {
  for (const kind of ['gatehouse', 'gate', 'door'] as const)
    for (const angle of rotations) {
      const { world, walk, point, toggle } = site(kind, angle);
      t.after(() => world.dispose());
      const { scene, physics } = world.field;
      for (const dir of [-1, 1]) {
        const stop = walk(scene, -3.2 * dir, dir).at;
        assert.ok(Math.abs(stop + 0.535 * dir) < 0.02, kind + ' stopped at ' + stop);
        assert.ok(physics.clear(point(-3 * dir, 1), point(-0.2 * dir, 1)));
      }
      assert.equal(physics.clear(point(-3, 1), point(3, 1)), false);
      toggle();
      assert.ok(physics.clear(point(-3, 1), point(3, 1)));
      for (const dir of [-1, 1])
        for (const mounted of [false, true]) assert.ok(walk(scene, -3.2 * dir, dir, mounted).at * dir > 3);
      if (kind !== 'door') assert.equal(physics.clear(point(-3, 1, 1.8), point(3, 1, 1.8)), false);
      toggle();
      assert.equal(physics.clear(point(-3, 1), point(3, 1)), false);
    }
});

void test('a drawbridge becomes a solid shield over its hinge in every direction and lowers to a usable deck', (t) => {
  const { h, d } = parts.drawbridge;
  for (const angle of rotations) {
    const { world, walk, point, toggle } = site('drawbridge', angle);
    t.after(() => world.dispose());
    const { scene, nav, physics } = world.field;
    const foot = -(d - h) / 2;
    const pivot = point(foot);
    assert.ok(physics.clear(point(-5, 1), point(5, 1)));
    toggle();
    assert.equal(nav.blocked(pivot.x, pivot.z), true, 'raised shield must block troops');
    assert.equal(physics.clear(point(-5, 7.9), point(5, 7.9)), false);
    assert.equal(physics.clear(point(-5, 8.1), point(5, 8.1)), true);
    assert.equal(physics.clear(point(-2, 1), point(5, 1)), true);
    for (const dir of [-1, 1]) {
      const stop = walk(scene, foot - 2 * dir, dir).at;
      assert.ok(Math.abs(stop - (foot - dir * (h / 2 + 0.41))) < 0.02, 'raised bridge stopped at ' + stop);
    }
    toggle();
    assert.equal(nav.blocked(pivot.x, pivot.z), false);
    for (const dir of [-1, 1])
      for (const mounted of [false, true]) {
        const result = walk(scene, -5 * dir, dir, mounted);
        assert.ok(result.at * dir > 4.5);
        assert.ok(
          Math.abs(result.high - h) < 0.01,
          'angle ' +
            angle +
            ' direction ' +
            dir +
            ' mounted ' +
            mounted +
            ' reached ' +
            result.at +
            ' at ' +
            result.high,
        );
      }
  }
});

void test('the bridge needs room to rise and cannot serve as a floating foundation', (t) => {
  const { world, order, p, player, point, toggle, castle } = site('drawbridge', 0);
  t.after(() => world.dispose());
  const balance = p.money.gold;
  assert.throws(() => order(piece('wall', 11, 10, parts.drawbridge.h)), /drawbridge/);
  assert.throws(() => order(piece('platform', 11, 6.7, 3.2)), /drawbridge/);
  assert.equal(p.money.gold, balance);
  Object.assign(player, point(0, parts.drawbridge.h));
  assert.throws(toggle, /Step off/);
  assert.ok(!castle().parts[0].open);
  Object.assign(player, point(-6));
  assert.match(toggle(), /raised/);
  assert.match(toggle(), /lowered/);
});

void test('a drawbridge raised during combat shields the pass and takes damage on its upper face', (t) => {
  const { world, point, player, action, toggle, castle } = site('drawbridge', Math.PI / 2);
  t.after(() => world.dispose());
  Object.assign(player, { x: 0, z: -2.3 });
  action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
  const siege = world.sieges.owners.get(player.id)!;
  const line = () => [world.field, siege.a].map((a) => a.physics.clear(point(-6, 4), point(1, 4)));
  assert.deepEqual(line(), [true, true]);
  toggle();
  assert.deepEqual(line(), [false, false]);
  const hp = castle().parts[0].hp;
  hostileArea(siege.a, point(-3.8, 5), 0.2, 174);
  world.step(world.now + 34);
  assert.ok(castle().parts[0].hp < hp);
  const damaged = castle().parts[0].hp;
  toggle();
  assert.deepEqual(line(), [true, true]);
  hostileArea(siege.a, point(-3.8, 5), 0.2, 174);
  world.step(world.now + 34);
  assert.equal(castle().parts[0].hp, damaged);
  toggle();
  hostileArea(siege.a, point(-3.8, 5), 0.2, 5000);
  world.step(world.now + 34);
  assert.deepEqual(line(), [true, true]);
  assert.equal(castle().parts.length, 0);
  assert.equal(castle().lost[0].kind, 'drawbridge');
});

void test('the outer approach of the furnished keep is clear through a lowered bridge and the open gate', async (t) => {
  const { keepBattle } = await import('./frontier.fort');
  for (const bridge of ['lowered', 'raised'] as const) {
    const { world, battle: s } = keepBattle(47213, false, bridge);
    t.after(() => world.dispose());
    const from = { x: 0, y: s.c.y + 1.6, z: s.c.z - 25.5 };
    const to = { ...from, z: s.c.z - 12 };
    for (const a of [s.a, world.field]) {
      assert.equal(a.physics.clear(from, to), bridge === 'lowered');
    }
  }
});

void test('the front rank changes course immediately when the keeper lowers the bridge', (t) => {
  for (const extended of [false, true]) {
    const { world, player, p, castle, estate, action, order, seconds } = homestead();
    t.after(() => world.dispose());
    action(found);
    p.money.gold = 10000;
    castle().level = estate().knowledge = 3;
    player.z = 4;
    order(piece('gatehouse', 0, 10), piece('drawbridge', 0, 16), piece('wall', -6, 10), piece('wall', 6, 10));
    if (extended) order(piece('wall', -10, 10), piece('wall', 10, 10));
    seconds(240);
    const gate = { type: 'gate', id: castle().parts[0].id } as const;
    const deck = { type: 'gate', id: castle().parts[1].id } as const;
    action(gate);
    action(deck);
    Object.assign(player, { x: -3, z: 0 });
    action({ type: 'siege', confirm: true, difficulty: 0, risks: [] });
    const siege = world.sieges.owners.get(player.id)!;
    const front = spawn(siege.a, EnemyId.Shieldbearer, 0, -1, false, { x: 0, y: 3, z: 13.6 });
    const aim = () => siege.walls.breach.target(front);
    const closed = aim();
    if (extended) {
      assert.equal(closed.attack, 'core');
      assert.ok(Math.abs(closed.at.z - 12.4) < 0.06, 'attack the raised planks');
    } else {
      assert.equal(closed.attack, undefined);
      assert.ok(Math.abs(closed.at.x) > 1, 'prefer a short detour around the wall');
    }
    action(deck);
    assert.equal(aim().attack, undefined, 'dropping the bridge clears stale strikes');
    for (let i = 0; i < 140 && front.view.z > 6; i++) world.step(world.now + 34);
    assert.ok(front.view.z <= 6, 'crossed the open passage, stopped at ' + front.view.z);
    assert.ok(
      castle()
        .parts.slice(0, 2)
        .every((p) => p.hp === p.maxHp),
    );
  }
});
