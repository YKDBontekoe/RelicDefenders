import test from 'node:test';
import ids from './golden.ids.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { initPhysics, Mission, actionSchema, inputSchema, type Input } from '../packages/sim';
import { bodyAt, move, dist2, HZ } from '../packages/sim/move';
import { layout, point, beneath, groundAt, floorAt } from '../packages/content/layout';
import {
  classes,
  maps,
  modes,
  defenses,
  abilities,
  weapons,
  enemies,
  pets,
  daily,
  validateContent,
} from '../packages/content';
import { basicHero, commands, config } from './sim.fixture';
import { Arena, active } from '../packages/sim/arena';
import { addPlayer, clockMember, changeHero, hurt, processRecovery, charge } from '../packages/sim/party';
import { spawn } from '../packages/sim/spawn';
import { hit, originAttack } from '../packages/sim/damage';
import { rollLoot, settle, claim, protect, closeWave } from '../packages/sim/rewards';
import { runEnemies } from '../packages/sim/ai';
import { build } from '../packages/sim/defenses';
import { direction } from '../packages/sim/move';
import { shoot } from '../packages/sim/weapons';

await initPhysics();
const idle: Input = { seq: 1, x: 0, z: 0, pitch: 0, yaw: 0 };
const frame = (seq: number, patch: Partial<Input> = {}): Input => ({ ...idle, seq, ...patch });

void test('catalog sizes, references, lane geometry and seeded mission rotation', () => {
  validateContent();
  assert.deepEqual(
    [classes, weapons, defenses, abilities, pets, enemies, maps, modes].map((t) => t.length),
    [6, 15, 24, 30, 15, ids.enemies.length, 10, 10],
  );
  const seen = new Set<number>();
  for (const [id, map] of maps.entries()) {
    for (const kind of map.roster) seen.add(kind);
    for (const seed of [0, 127, 0xffffffff])
      for (const state of id === 9 ? [0, 1, 2, 3] : [0, 1]) {
        const scene = layout(id, seed, state);
        assert.equal(scene.lanes.length, map.gates);
        assert.equal(scene.objectives.length, map.objectives);
        assert.deepEqual(scene, layout(id, seed, state));
        for (const location of [...scene.pads, ...scene.switches, ...scene.objectives, scene.spawn]) {
          // Arrivals can stand on a dock, and a switch can sit under a skywalk.
          assert.equal(
            groundAt(scene, location.x, location.z, location.y + 0.01),
            location.y,
            map.name + ' floor',
          );
          assert.ok(
            !scene.solids.some(
              (q) =>
                beneath(q, location.x, location.z, 0.41) &&
                q.y < location.y + 1.77 &&
                floorAt(q, location.x, location.z) > location.y + 0.01,
            ),
            map.name + ' clearance',
          );
        }
        // The pad has a 1.126 m rim and the canal cap extends 0.22 m onto land.
        for (const pad of scene.pads)
          for (const w of scene.water) {
            const dx = Math.max(0, Math.abs(w.x - pad.x) - w.w * 0.5 - 0.22);
            const dz = Math.max(0, Math.abs(w.z - pad.z) - w.d * 0.5 - 0.22);
            assert.ok(Math.hypot(dx, dz) > 1.126, map.name + ' launch plate overlaps the canal edge');
          }
        for (const [i, lane] of scene.lanes.entries()) {
          assert.equal(Math.max(Math.abs(lane[0].x), Math.abs(lane[0].z)), scene.bounds);
          assert.deepEqual(lane.at(-1), scene.objectives[scene.routes[i]]);
          for (let q = 1; q < lane.length; q++) {
            const u = lane[q - 1],
              v = lane[q];
            for (let s = 0; s < 21; s++) {
              const t = s / 20,
                x = u.x * (1 - t) + v.x * t,
                z = u.z * (1 - t) + v.z * t;
              assert.ok(
                !scene.solids.some((o) => !o.approach && o.y < 2 && beneath(o, x, z, 0.85)),
                map.name + ' clear lane ' + i,
              );
            }
          }
        }
      }
  }
  assert.deepEqual(seen, new Set(enemies.map((enemy) => enemy.kind)));
  assert.equal(layout(10).facilities.length, 14);
  assert.deepEqual(daily(21550), daily(21550));
  assert.equal(new Set(daily(21550).modifiers).size, 2);
  assert.notDeepEqual(daily(21550), daily(21551));
});

void test('local prediction and authoritative movement match for jumps, slide, dodge and collision', () => {
  const game = new Mission(config());
  try {
    game.join('p', 'Engineer', [basicHero()]);
    const scene = layout(0, 256);
    const b = bodyAt(scene.spawn);
    let top = 0;
    for (let i = 1; i <= 360; i++) {
      const f = frame(i, {
        z: i < 160 ? 1 : -1,
        x: i > 200 ? 0.9 : 0,
        sprint: true,
        dodge: i === 10 || i === 20 || i === 25,
        slide: i === 35,
        jump: i === 62 || i === 76 || i === 82,
      });
      assert.ok(game.input('p', f));
      move(b, f, scene);
      game.step();
      const p = game.snapshot().players[0];
      assert.equal(p.ack, i);
      assert.ok(dist2(p, b) < 1e-10);
      assert.equal(p.vy, b.vy);
      assert.equal(p.dodges, b.dodges);
      assert.ok(p.jumps <= 2);
      if (i === 26) assert.equal(p.dodges, 0);
      top = Math.max(top, p.y);
    }
    assert.equal(top, 3.8, 'mantle stops at the battlement top');
    assert.ok(Math.max(Math.abs(b.x), Math.abs(b.z)) < scene.bounds);
    assert.equal(b.dodges, 2);
  } finally {
    game.dispose();
  }
});

void test('unlockable traversal changes real movement, including a reachable ramp and a launch pad', () => {
  const scene = layout(0);
  const b = bodyAt(point(6, -6));
  move(b, frame(1, { moveSkill: 'teleport' }), scene);
  assert.equal(b.z, -6);
  move(b, frame(2, { moveSkill: 'teleport' }), scene, {}, ['teleport']);
  assert.ok(b.z > 2.95);
  move(b, frame(3, { moveSkill: 'teleport' }), scene, {}, ['teleport']);
  assert.ok(b.z < 3.1);
  const pad = bodyAt(scene.pads[0]);
  move(pad, idle, scene);
  assert.ok(pad.vy > 18);
  for (let n = 0; n < 25; n++) move(pad, idle, scene);
  assert.ok(pad.y > 7);
  const ramp = bodyAt(point(16, -4));
  for (let n = 0; n < 42; n++) move(ramp, frame(n, { z: 1 }), scene);
  assert.ok(ramp.y > 4.5 && ramp.grounded, 'the ramp can be walked');
  const glide = bodyAt(point(7, -7, 9));
  glide.grounded = false;
  glide.vy = -15;
  move(glide, frame(1, { moveSkill: 'glide' }), scene, {}, ['glide']);
  assert.equal(glide.vy, -1.9);
  move(glide, frame(2), scene);
  move(glide, frame(3, { moveSkill: 'airDash' }), scene, {}, ['airDash']);
  assert.ok(glide.dodgeTicks > 0 && glide.vz > 21);
  const slam = bodyAt(point(8, 3, 7));
  slam.grounded = false;
  move(slam, frame(1, { moveSkill: 'slam' }), scene, {}, ['slam']);
  assert.ok(slam.vy < -25);
  const grapple = bodyAt(point(0, 3));
  move(grapple, frame(1, { moveSkill: 'grapple', pitch: 0.22 }), scene, {}, ['grapple']);
  assert.ok(grapple.skillTicks > 0 && grapple.vy > 0);
  const wall = bodyAt(point(3.05, 13, 1));
  wall.grounded = false;
  wall.vy = -4;
  move(wall, frame(1, { moveSkill: 'wallRun', z: 1 }), scene, {}, ['wallRun']);
  assert.ok(wall.vy >= -0.1 && wall.vz > 7);
});

void test('fresh input only, bounded replay, explicit disconnect grace and no forged hits', () => {
  const game = new Mission(config());
  try {
    game.join('p', 'Player', [basicHero()]);
    game.join('q', 'Ally', [basicHero()]);
    const send = commands(game);
    assert.ok(game.input('p', frame(2, { z: 1 })));
    assert.equal(game.input('p', frame(2, { z: -1 })), false);
    assert.equal(game.input('p', frame(1)), false);
    assert.equal(game.input('p', frame(3, { x: 2 })), false);
    assert.equal(inputSchema.safeParse({ ...frame(4), damage: 10000, target: 44 }).success, false);
    assert.equal(
      actionSchema.safeParse({ requestId: 'a', type: 'hit', amount: 1e6, target: 9 }).success,
      false,
    );
    for (let n = 3; n <= 100; n++) game.input('p', frame(n, { z: 1 }));
    game.step();
    assert.ok(game.snapshot().players[0].z < -7.5);
    assert.equal(send('p', { type: 'ready', wave: 1, choice: true }), null);
    game.step();
    assert.equal(game.snapshot().phase, 'prep');
    assert.match(send('q', { type: 'ready', wave: 2, choice: true })!, /expired/);
    assert.equal(send('q', { type: 'ready', wave: 1, choice: true }), null);
    game.step();
    assert.equal(game.snapshot().phase, 'combat');
    game.disconnect('p');
    const after = game.snapshot().players[0];
    assert.equal(after.connected, false);
    assert.equal(game.input('p', frame(101)), false);
    for (let n = 0; n < 30; n++) game.step();
    assert.ok(game.snapshot().enemies.length > 0);
    game.reconnect('p');
    assert.ok(game.input('p', frame(1)));
    game.step();
    assert.equal(game.snapshot().players[0].ack, 1);
    assert.equal(game.snapshot().players[0].mana, after.mana);
    const stale = game.snapshot();
    stale.players[0].mana = 99999;
    stale.players[0].deck[0].hp = 0;
    assert.notEqual(game.snapshot().players[0].mana, 99999);
    assert.equal(game.snapshot().players[0].state, 'alive');
    game.leave('p');
    assert.throws(() => game.join('p', 'Player', [basicHero()]), /already entered/);
  } finally {
    game.dispose();
  }
});

void test('Rapier cover rejects a clean-looking ray through a stone wall, unobstructed shot lands', () => {
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'm', 'Hero', [basicHero()]);
    // The path behind the clock is now a return incline. Set both
    // endpoints above the real floor or the second shot starts in stone.
    const floor = groundAt(a.scene, 0, 18);
    const e = spawn(a, 0, 0, -1, false, point(0, 18, floor));
    const attack = originAttack(m, 'weapon', { id: 0 }, 0, point(0, 0, floor + 1.3));
    const d = direction(0);
    shoot(a, attack, d, 40, 30);
    assert.equal(e.view.hp, e.view.maxHp);
    attack.origin.z = 15;
    assert.equal(groundAt(a.scene, 0, 15), floor);
    shoot(a, attack, d, 40, 30);
    assert.ok(e.view.hp < e.view.maxHp);
  } finally {
    a.dispose();
  }
});

void test('atomic build, dual surface validation, overlap, ownership, stale upgrades and on-site reach', () => {
  const game = new Mission(config());
  try {
    game.join('p', 'Engineer', [basicHero(), basicHero(3)]);
    game.join('q', 'Ally', [basicHero()]);
    const send = commands(game);
    const place = { type: 'place' as const, x: 5, y: 0, z: 19, yaw: 0, slot: 0, requestId: 'placement' };
    assert.equal(game.action('p', place), null);
    assert.equal(game.action('p', place), null);
    const first = game.snapshot();
    assert.equal(first.towers.length, 1);
    const t = first.towers[0];
    const before = first.players[0];
    assert.equal(first.du, 37);
    assert.equal(before.mana, 330);
    assert.match(send('q', { ...place, requestId: 'contest' } as typeof place)!, /overlap/i);
    assert.match(send('q', { type: 'sell', id: t.id })!, /builder/);
    assert.equal(send('p', { type: 'upgrade', id: t.id, tier: 1 }), null);
    assert.match(send('p', { type: 'upgrade', id: t.id, tier: 1 })!, /tier changed/);
    assert.match(send('p', { type: 'upgrade', id: t.id, tier: 2 })!, /specialization/);
    assert.equal(send('p', { type: 'upgrade', id: t.id, tier: 2, branch: 1 }), null);
    assert.equal(game.snapshot().du, first.du);
    const x = { type: 'place' as const, x: 0, y: 0, z: 0, yaw: 0, slot: 0 };
    assert.match(send('p', { ...x, y: 9, z: 8 })!, /surface/);
    assert.match(send('p', { ...x, z: -14 })!, /Heartstone/);
    const north = layout(0).lanes[1][0];
    assert.match(send('p', { ...x, ...north, z: north.z - 1.5 })!, /gate/);
    assert.match(send('p', { ...x, x: 50 })!, /outside/i);
    assert.equal(send('p', { ...x, y: 1.55, z: 11.5, surface: 'wall', yaw: Math.PI }), null);
    assert.equal(send('p', { type: 'switch', slot: 1 }), null);
    assert.match(send('p', { ...x, slot: 2 })!, /bridge/);
    assert.equal(send('p', { ...x, slot: 2, z: 6, y: 4, surface: 'ceiling' }), null);
    send('p', { type: 'ready', wave: 1, choice: true });
    send('q', { type: 'ready', wave: 1, choice: true });
    game.step();
    assert.match(send('p', { type: 'sell', id: t.id })!, /within/);
    assert.match(send('p', { ...x, x: 10, z: 9, slot: 1 })!, /within/);
    assert.equal(game.snapshot().towers[0].hero, 'hero-2');
    assert.equal(game.snapshot().towers[0].tier, 3);
  } finally {
    game.dispose();
  }
});

void test('builders share the full DU budget and cannot double-spend the last units', () => {
  const game = new Mission(config());
  try {
    for (const id of ['one', 'two']) game.join(id, id, [basicHero(), basicHero(0)]);
    const send = commands(game);
    const place = { type: 'place' as const, y: 0, yaw: 0, slot: 0 };
    assert.equal(game.snapshot().du, 42);
    // One builder can spend more than half the budget using only their own mana.
    for (const x of [-5, -2, 1, 4, 7]) assert.equal(send('one', { ...place, x, z: 5 }), null);
    const built = game.snapshot();
    assert.equal(built.du, 17);
    assert.deepEqual(
      built.players.map((p) => p.mana),
      [90, 390],
    );
    for (const x of [-5, -2, 1]) assert.equal(send('two', { ...place, x, z: 9 }), null);
    assert.equal(game.snapshot().du, 2);
    for (const id of ['one', 'two']) assert.equal(send(id, { type: 'switch', slot: 1 }), null);
    const spikes = { ...place, x: 12, z: 10, slot: 1 };
    assert.equal(send('one', { ...spikes, x: 10 }), null);
    assert.match(send('two', spikes)!, /Units/);
    const full = game.snapshot();
    assert.equal(full.du, 0);
    assert.equal(full.players[1].mana, 210);
    assert.equal(
      full.towers.reduce((n, t) => n + defenses[t.kind].du, 0),
      42,
    );
    const id = full.towers.at(-1)!.id;
    assert.equal(send('one', { type: 'move', id, x: 10, z: 8, y: 0, yaw: 0 }), null);
    assert.equal(game.snapshot().du, 0);
    assert.equal(send('one', { type: 'sell', id }), null);
    assert.equal(game.snapshot().du, 2);
    assert.equal(send('two', spikes), null);
    assert.equal(game.snapshot().du, 0);
  } finally {
    game.dispose();
  }
});

void test('a deployed defense keeps its DU through party changes', () => {
  const game = new Mission(config());
  try {
    game.join('one', 'Builder', [basicHero()]);
    const send = commands(game);
    assert.equal(send('one', { type: 'place', x: 3, z: 5, y: 0, yaw: 0, slot: 0 }), null);
    assert.equal(game.snapshot().du, 37);
    game.join('two', 'Ally', [basicHero()]);
    game.disconnect('one');
    assert.equal(game.snapshot().du, 37);
    game.reconnect('one');
    assert.equal(game.snapshot().du, 37);
    game.leave('one');
    assert.equal(game.snapshot().du, 37);
    assert.equal(game.snapshot().towers.length, 1);
    assert.equal(send('two', { type: 'place', x: 6, z: 5, y: 0, yaw: 0, slot: 0 }), null);
    assert.equal(game.snapshot().du, 32);
  } finally {
    game.dispose();
  }
});

void test('hero cooldowns, inactive healing, synergy de-duplication, switch lock and source caps', () => {
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'one', 'Name', [basicHero(), basicHero(1), basicHero(1, 'copy'), basicHero(4)]);
    assert.equal(m.data.bonuses.length, 2);
    assert.equal(changeHero(a, m, 1), null);
    const h = active(m);
    h.hp = 50;
    h.cooldowns[0] = 100;
    h.resource = 18;
    a.world.phase = 'combat';
    assert.equal(changeHero(a, m, 3), null);
    assert.match(changeHero(a, m, 0)!, /recharging/);
    for (let n = 0; n < 60; n++) {
      a.world.tick++;
      clockMember(a, m);
    }
    assert.equal(h.cooldowns[0], 40);
    assert.ok(h.hp > 50 && h.resource > 18);
    for (let i = 0; i < 20; i++) charge(a, m, 1, 50);
    assert.equal(active(m).charge, 4);
    charge(a, m, 0, 100);
    charge(a, m, 2, 100);
    assert.equal(active(m).charge, 14.3);
    assert.equal(h.charge, 0);
  } finally {
    a.dispose();
  }
});

void test('downed timing, channel interruption, kill revive, solo recovery and hardcore', () => {
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'm', 'Solo', [basicHero()]);
    a.world.phase = 'combat';
    hurt(a, m, 1000, point(0, 0));
    assert.equal(m.view.state, 'down');
    assert.equal(m.view.timer, 600);
    assert.match(changeHero(a, m, 0)!, /Recover/);
    for (let n = 0; n < 120; n++) processRecovery(a, m);
    assert.equal(m.view.state, 'alive');
    assert.equal(m.recovery, false);
    m.invuln = 0;
    hurt(a, m, 1000, point(0, 0));
    const f = addPlayer(a, 'f', 'Friend', [basicHero()]);
    f.frame.interact = true;
    for (let n = 0; n < 60; n++) processRecovery(a, m);
    assert.equal(m.view.revive, 60);
    f.frame.interact = false;
    processRecovery(a, m);
    assert.equal(m.view.revive, 0);
    f.frame.interact = true;
    for (let n = 0; n < 120; n++) processRecovery(a, m);
    assert.equal(m.view.state, 'alive');
    assert.equal(f.data.report.revives, 1);
    m.invuln = 0;
    hurt(a, m, 1000, point(0, 0));
    const foe = spawn(a, 0);
    hit(a, originAttack(m, 'weapon', { id: 0 }, 0, m.view), foe, 150);
    assert.equal(m.view.state, 'alive');
    m.invuln = 0;
    hurt(a, m, 1000, point(0, 0));
    f.frame.interact = false;
    for (let n = 0; n < 600; n++) processRecovery(a, m);
    assert.equal(m.view.state, 'dead');
    assert.equal(m.view.timer, 30 * HZ);
    for (let n = 0; n < 900; n++) processRecovery(a, m);
    assert.equal(m.view.state, 'alive');
    a.config.modifiers.push(4);
    m.invuln = 0;
    hurt(a, m, 1000, point(0, 0));
    for (let n = 0; n < 1200; n++) processRecovery(a, m);
    assert.equal(m.view.state, 'dead');
    assert.equal(m.view.timer, -1);
  } finally {
    a.dispose();
  }
});

void test('private claims, invalid distance, one protected reward and checkpoint ownership', () => {
  const a = new Arena(config({ mode: 6 }));
  try {
    const m = addPlayer(a, 'm', 'Player', [basicHero()]);
    const other = addPlayer(a, 'other', 'Other', [basicHero()]);
    const first = rollLoot(a, m),
      second = rollLoot(a, m);
    m.data.drops.push({ ...point(15, 15), loot: first }, { ...point(0, -8), loot: second });
    assert.match(claim(a, other, first.id)!, /unavailable/);
    assert.match(claim(a, m, first.id)!, /closer/);
    m.data.drops[0].x = 0;
    m.data.drops[0].z = -8;
    assert.equal(claim(a, m, first.id), null);
    assert.match(claim(a, m, first.id)!, /unavailable/);
    assert.equal(claim(a, m, second.id), null);
    assert.equal(protect(a, m, first.id), null);
    assert.equal(protect(a, m, second.id), null);
    m.earn.gold = 350;
    settle(a, m, 'defeat');
    assert.deepEqual(a.rewards[0].loot, [second]);
    assert.equal(a.rewards[0].protectedId, second.id);
    assert.equal(m.data.protectedId, '');
    assert.equal(m.data.secured?.lost, 1);
    assert.equal(a.rewards[0].gold, 0);
    assert.equal(JSON.stringify(a.world).includes(first.id), false);
    other.data.risk.push(rollLoot(a, other));
    const retained = other.data.risk[0].id;
    assert.equal(protect(a, other, retained), null);
    a.world.wave = 5;
    closeWave(a, other);
    assert.equal(a.rewards[1].result, 'checkpoint');
    assert.deepEqual(
      a.rewards[1].loot.filter((l) => l.source !== 'wave').map((l) => l.id),
      [retained],
    );
    assert.equal(a.rewards[1].loot.filter((l) => l.source === 'wave').length, 4);
    assert.equal(a.rewards[1].protectedId, retained);
    assert.equal(other.data.protectedId, '');
    assert.equal(other.data.risk.length, 0);
    assert.deepEqual(other.data.banked, a.rewards[1].loot);
  } finally {
    a.dispose();
  }
});

void test('four-to-eight raid admission, mid-wave reservations and eight-player training', () => {
  const game = new Mission(config({ mode: 4 }));
  const home = new Mission(config({ mode: 7, map: 10 }));
  try {
    const send = commands(game);
    for (let n = 0; n < 3; n++) game.join('p' + n, 'Name', [basicHero()]);
    assert.match(send('p0', { type: 'ready', wave: 1, choice: true })!, /four/);
    game.join('p3', 'Fourth', [basicHero(1)]);
    for (let n = 0; n < 4; n++) send('p' + n, { type: 'ready', wave: 1, choice: true });
    game.step();
    assert.equal(game.snapshot().phase, 'combat');
    for (let n = 4; n < 8; n++) game.join('p' + n, 'Name', [basicHero(2)]);
    assert.throws(() => game.join('p8', 'Excess', [basicHero()]), /full/);
    assert.equal(game.snapshot().players.length, 8);
    assert.equal(game.snapshot().du, 96);
    for (let n = 0; n < 8; n++) home.join('p' + n, 'Name', [basicHero(n % 6)]);
    assert.equal(home.snapshot().phase, 'fortress');
    assert.equal(home.snapshot().du, 480);
    assert.equal(home.snapshot().enemies.length, 4);
    home.updateDeck('p0', [basicHero(5)]);
    assert.equal(home.snapshot().players[0].deck[0].classId, 5);
    const train = commands(home);
    assert.equal(train('p0', { type: 'train', kind: 1 }), null);
    assert.ok(home.snapshot().enemies.every((e) => e.kind === 1));
    for (let n = 0; n < 180; n++) home.step();
    assert.deepEqual(home.drainRewards(), []);
  } finally {
    game.dispose();
    home.dispose();
  }
});

void test('a barricade closing a lane is attacked and navigation recovers', () => {
  const a = new Arena(config());
  try {
    const m = addPlayer(a, 'p', 'Builder', [basicHero(0)]);
    m.view.x = 19;
    assert.equal(
      build(a, m, { type: 'place', requestId: 'wall', slot: 0, ...point(-7, 1.35, 0.42), yaw: 0 }),
      null,
    );
    const t = a.structures[0];
    t.view.hp = 60;
    const enemy = spawn(a, 1, 0, -1, false, point(-7, 8));
    // Start halfway down the west approach, headed for the bridge.
    assert.equal(a.scene.lanes[0][enemy.waypoint].z, 4.4);
    a.world.phase = 'combat';
    for (let i = 0; i < 900; i++) {
      a.world.tick++;
      runEnemies(a);
      a.sweep();
    }
    assert.equal(t.view.hp, 0);
    assert.ok(a.world.objectives[0].hp < a.world.objectives[0].maxHp);
    assert.equal(a.world.du, 42);
  } finally {
    a.dispose();
  }
});
