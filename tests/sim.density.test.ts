import { killChance, waveGold } from '../packages/progression/economy';
import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode } from '@msgpack/msgpack';
import { EnemyId, maps, ModeId, modes } from '../packages/content';
import { delta, applyDelta, privateDelta, applyPrivateDelta, type Patch } from '../packages/contracts/patch';
import { HZ, initPhysics, Mission } from '../packages/sim';
import type { Arena, Attack } from '../packages/sim/arena';
import { assault, horde, hordeWave, rank, wavePlan } from '../packages/content/assault';
import { creditKill, rollLoot, settle } from '../packages/sim/rewards';
import { spawn } from '../packages/sim/spawn';
import { prepare, spawnWave } from '../packages/sim/waves';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

function battle(map = 0, difficulty = 0, size = 1) {
  const mode = size > 4 ? ModeId.Raid : ModeId.Campaign;
  const game = new Mission(config({ map, difficulty, mode }));
  for (let i = 0; i < size; i++) game.join('p' + i, 'Pilot ' + i, [basicHero()]);
  const arena = (game as unknown as { a: Arena }).a;
  return { game, arena };
}

void test('opening packs rotate across every outdoor gate and preserve seeded forecasts', () => {
  for (const [map, scene] of maps.entries()) {
    const { arena, game } = battle(map);
    try {
      const first = structuredClone(arena.queue);
      prepare(arena);
      assert.deepEqual(arena.queue, first);
      assert.equal(new Set(first.map((e) => e.lane)).size, scene.gates);
      assert.equal(first[0].due, assault.opening);
      assert.equal(first[0].kind, EnemyId.Grunt);
      assert.equal(first[1].kind, EnemyId.Grunt);
      assert.ok(first[3].due - first[0].due <= HZ, 'first four enemies arrive within a second');
      assert.ok(first.every((e, i) => !i || e.due - first[i - 1].due <= HZ * 6));
      assert.ok(new Set(first.map((e) => e.kind)).size >= 2);
      assert.equal(
        arena.world.forecast.reduce((a, b) => a + b),
        first.length,
      );
    } finally {
      game.dispose();
    }
  }
});

void test('difficulty and party growth scale troop counts while preserving the original number of bosses', () => {
  for (const [difficulty, factor] of [3, 3.55, 4.2, 4.9, 5.75, 6.5, 7.5].entries()) {
    for (const size of [1, 4, 8]) {
      const { arena, game } = battle(0, difficulty, size);
      try {
        const { rules } = modes[arena.mode];
        const expected = Math.round(
          rules.duration(1, maps[0].waves) * rules.pace(1, 0) * (1 + (size - 1) * 0.23),
        );
        assert.equal(arena.queue.length, Math.round(expected * factor));
        assert.equal(rank(difficulty).count, factor);
        assert.equal(wavePlan(arena.mode, 0, 1, difficulty, size).count, arena.queue.length);
        arena.world.wave = arena.world.waves;
        prepare(arena);
        assert.equal(arena.queue.filter((e) => e.boss >= 0).length, arena.world.bossCount);
        assert.ok(arena.queue.some((e) => e.boss >= 0));
        if (difficulty > 0) assert.ok(arena.queue.some((e) => e.elite));
      } finally {
        game.dispose();
      }
    }
  }
  assert.equal(rank(36).count, 7.5);
});

void test('higher ranks increase numbers, strength and multi-gate pressure in actual opening packs', () => {
  let count = 0,
    health = 0,
    attack = 0;
  for (let d = 0; d <= 6; d++) {
    const { arena, game } = battle(0, d);
    try {
      const pack = assault.pack + rank(d).packBonus;
      const queue = arena.queue;
      assert.ok(queue.length > count);
      count = queue.length;
      if (d >= 2) {
        const gates = queue.slice(0, 5 * pack).map((e) => e.lane);
        assert.ok([0, 1, 2, 3, 4].some((i) => new Set(gates.slice(i * pack, (i + 1) * pack)).size >= 3));
      }
      queue[0].elite = false;
      arena.waveTime = assault.opening - 1;
      spawnWave(arena);
      const grunt = arena.foes[0];
      assert.equal(grunt.view.kind, EnemyId.Grunt);
      assert.ok(grunt.view.hp > health && grunt.attack > attack);
      health = grunt.view.hp;
      attack = grunt.attack;
    } finally {
      game.dispose();
    }
  }
});

void test('a saturated field defers due packs while reserving space for encounter summons', () => {
  const { arena, game } = battle();
  try {
    const cap = assault.maxActive - assault.reserves;
    for (let i = 0; i < cap; i++) spawn(arena, EnemyId.Grunt);
    const queued = arena.queue.length;
    arena.waveTime = 60 * HZ;
    spawnWave(arena);
    assert.equal(arena.queue.length, queued);
    arena.foes[0].view.hp = 0;
    arena.sweep();
    spawnWave(arena);
    assert.equal(arena.foes.length, cap);
    assert.equal(arena.queue.length, queued - 1);
    assert.equal(arena.world.toSpawn, queued - 1);
  } finally {
    game.dispose();
  }
});

void test('the private stream reuses only detached, unchanged receipts for that seat', () => {
  const { arena, game } = battle(0, 0, 4);
  try {
    const member = arena.members.get('p0')!;
    const { drops, banked, risk } = member.data;
    for (let i = 0; i < 50; i++) {
      const loot = rollLoot(arena, member);
      loot.roll = { level: 1, target: i, pity: 3 };
      drops.push({ x: i, y: 1, z: 2, loot });
      risk.push(rollLoot(arena, member));
      banked.push(rollLoot(arena, member));
    }
    const before = game.privateState('p0');
    const same = game.privateState('p0', before);
    assert.equal(game.dropCount, 50);
    game.disconnect('p0');
    assert.equal(game.dropCount, 50);
    game.reconnect('p0');
    for (const key of ['drops', 'risk', 'banked'] as const) {
      assert.equal(same[key], before[key]);
      assert.notEqual(same[key], member.data[key]);
      assert.notEqual(game.privateState('p0')[key], same[key]);
      assert.equal(game.privateState('p1')[key].length, 0);
    }
    assert.equal(privateDelta(before, same), null);
    assert.notEqual(before.drops[0].loot.party, drops[0].loot.party);
    assert.notEqual(before.drops[0].loot.roll, drops[0].loot.roll);
    const copy = structuredClone(before);
    drops[1].y += 4;
    drops[2].loot.roll!.pity++;
    risk[0].party.pop();
    banked.splice(2, 1);
    const moved = game.privateState('p0', before);
    assert.deepEqual(moved, game.privateState('p0'));
    assert.equal(moved.drops[0], before.drops[0]);
    assert.equal(moved.drops[1].loot, before.drops[1].loot);
    assert.notEqual(moved.drops[2].loot, before.drops[2].loot);
    assert.deepEqual(applyPrivateDelta(before, privateDelta(before, moved)!), moved);
    assert.deepEqual(before, copy);
  } finally {
    game.dispose();
  }
});

void test('a larger Normal column dilutes per-kill XP, gold and mana without diluting the boss', () => {
  const { arena, game } = battle();
  try {
    const owner = arena.members.get('p0')!;
    const attack: Attack = {
      owner,
      source: 'weapon',
      hero: 0,
      weapon: 0,
      origin: owner.view,
      stats: {},
      element: 0,
      budget: { left: 1 },
    };
    const regular = spawn(arena, EnemyId.Grunt);
    const troop = spawn(arena, EnemyId.Grunt, 0, -1, false, undefined, false, false, rank(0));
    const boss = spawn(arena, -1, 0, 0);
    assert.ok(troop.view.hp < regular.view.hp);
    assert.ok(troop.attack < regular.attack);
    const mana = owner.view.mana;
    for (let i = 0; i < 300; i++) creditKill(arena, troop, attack);
    const pay = waveGold(arena.mode, arena.world.map, 0, 1, arena.world.waves, arena.rewardBonus);
    assert.ok(Math.abs(owner.earn.gold - pay.kill * 100) < 1e-8);
    assert.ok(Math.abs(owner.earn.xp - 100) < 1e-8);
    assert.equal(owner.view.mana - mana, 400);
    assert.equal(boss.credit, 1);
    creditKill(arena, boss, attack);
    assert.ok(Math.abs(owner.earn.gold - pay.kill * 100) < 1e-8, 'boss gold is paid on wave completion');
    assert.equal(owner.earn.crystals, 1);
    assert.equal(owner.data.drops.filter((d) => d.loot.boss === 0).length, 1);
    assert.equal(owner.data.drops.filter((d) => d.loot.source === 'boss').length, 3);
  } finally {
    game.dispose();
  }
});

void test('every density rank preserves expected drops, essence and kill income for normal and elite packs', (t) => {
  for (let difficulty = 0; difficulty <= 6; difficulty++) {
    const { arena, game } = battle(0, difficulty);
    try {
      const owner = arena.members.get('p0')!;
      const attack: Attack = {
        owner,
        source: 'weapon',
        hero: 0,
        weapon: 0,
        origin: owner.view,
        stats: {},
        element: 0,
        budget: { left: 1 },
      };
      const tuning = rank(difficulty);
      const count = Math.round(500 * tuning.count);
      const pay = waveGold(arena.mode, arena.world.map, difficulty, 1, arena.world.waves, arena.rewardBonus);
      // Sweep equally spaced probability midpoints. Each threshold sees
      // the full uniform interval, independent of how many gear rolls fire.
      let probability = 0;
      for (const stream of ['equipment', 'secondary'] as const)
        t.mock.method(arena.streams, stream, () => Math.floor(probability * 2 ** 32));
      for (const elite of [false, true]) {
        const foe = spawn(arena, EnemyId.Grunt, 0, -1, elite, undefined, false, false, tuning);
        const { gold, essence, xp } = owner.earn;
        const mana = owner.view.mana;
        const before = owner.data.drops.length;
        for (let i = 0; i < count; i++) {
          probability = (i + 0.5) / count;
          creditKill(arena, foe, attack);
        }
        const worth = elite ? 2500 : 500;
        assert.ok(Math.abs(owner.earn.gold - gold - pay.kill * 500) < 1e-8);
        assert.equal(Math.round(owner.earn.xp - xp), Math.round(worth * (1 + difficulty * 0.22)));
        assert.equal(owner.earn.essence - essence, 40);
        assert.equal(owner.data.drops.length - before, Math.round(count * killChance(difficulty, elite, 1)));
        assert.equal(owner.view.mana - mana, (elite ? 11 : 4) * 500, 'mana budget at rank ' + difficulty);
      }
      settle(arena, owner, 'checkpoint');
      assert.equal(game.drainRewards()[0].gold, Math.round(pay.kill * 1000));
    } finally {
      game.dispose();
    }
  }
});

void test('sampling AI and navigation never changes gameplay or an earlier snapshot', () => {
  const a = battle(),
    b = battle();
  try {
    for (const { game } of [a, b]) commands(game)('p0', { type: 'ready', wave: 1, choice: true });
    let stamp = 0;
    const timing = { now: () => ++stamp, spawn: 0, path: 0, ai: 0, towers: 0, projectiles: 0 };
    for (let i = 0; i < 60; i++) {
      a.game.step(false, timing);
      b.game.step();
    }
    const before = a.game.snapshot();
    assert.ok(timing.ai > 0 && timing.path > 0 && timing.spawn > 0);
    assert.deepEqual(before, b.game.snapshot());
    const held = structuredClone(before);
    for (let i = 0; i < 60; i++) a.game.step();
    assert.deepEqual(before, held);
  } finally {
    a.game.dispose();
    b.game.dispose();
  }
});

void test('hordes come every third wave, a wave early when a boss is due, and never in short sieges or hunts', () => {
  const waves = (mode: number, total: number) =>
    Array.from({ length: total || 15 }, (_, i) => i + 1).filter((n) => hordeWave(mode, n, total));
  assert.deepEqual(waves(ModeId.Campaign, 5), [3]);
  assert.deepEqual(waves(ModeId.Campaign, 15), [3, 6, 9, 12, 14]);
  assert.deepEqual(waves(ModeId.Expedition, 9), [2, 5, 8]);
  assert.deepEqual(waves(ModeId.Raid, 15), [3, 6, 9, 12, 14]);
  assert.deepEqual(waves(ModeId.EndlessRift, 0), [3, 6, 9, 12, 14]);
  for (const mode of [ModeId.BossHunt, ModeId.IndoorSiege, ModeId.Frontier])
    assert.deepEqual(waves(mode, 4), []);
});

void test('a horde puts over 300 weaker troops on the field and shares the rewards of an ordinary wave', () => {
  for (const [difficulty, size] of [
    [0, 1],
    [3, 4],
    [5, 8],
  ]) {
    const { arena, game } = battle(0, difficulty, size);
    try {
      arena.world.wave = horde.every;
      prepare(arena);
      const plan = wavePlan(arena.mode, 0, horde.every, difficulty, size);
      const { count } = arena.queue.reduce((sum, e) => ({ count: sum.count + Number(e.boss < 0) }), {
        count: 0,
      });
      assert.equal(count, plan.count);
      assert.ok(count >= horde.troops);
      assert.ok(arena.queue.filter((e) => e.due < arena.surge).length <= count * horde.vanguard + 1);
      arena.waveTime = arena.surge + horde.dispatch * HZ;
      spawnWave(arena);
      assert.ok(arena.foes.length > 300 && arena.foes.length <= horde.maxActive);
      const troop = arena.foes.find((e) => e.view.kind === EnemyId.Grunt && !e.view.elite)!;
      const usual = spawn(arena, EnemyId.Grunt, 0, -1, false, undefined, false, false, rank(difficulty));
      assert.ok(troop.view.maxHp < usual.view.maxHp && troop.attack < usual.attack);
      // The kill credit of the whole horde equals that of the ordinary wave it replaces.
      const regular = Math.round(plan.count * plan.worth);
      assert.ok(Math.abs(count * troop.credit - regular * usual.credit) < 1e-6);
      const owner = arena.members.get('p0')!;
      const attack: Attack = {
        owner,
        source: 'weapon',
        hero: 0,
        weapon: 0,
        origin: owner.view,
        stats: {},
        element: 0,
        budget: { left: 1 },
      };
      const paid = () => {
        const { xp } = owner.earn;
        creditKill(arena, troop, attack);
        return owner.earn.xp - xp;
      };
      const reward = paid();
      arena.surge = 0;
      assert.ok(Math.abs(reward - horde.xp * paid()) < 1e-9, 'every horde kill adds extra XP');
      arena.world.wave++;
      prepare(arena);
      assert.equal(arena.maxActive, assault.maxActive);
    } finally {
      game.dispose();
    }
  }
});

void test('packed enemy fields survive exact wire roundtrips, reorder and removals, rejecting malformed rows', () => {
  const { arena, game } = battle();
  try {
    for (let i = 0; i < 100; i++) spawn(arena, EnemyId.Grunt);
    const before = game.snapshot(),
      after = structuredClone(before);
    after.tick++;
    for (const e of after.enemies) {
      e.x += 0.125;
      e.z -= 1 / 17;
      e.yaw += Math.PI / 7;
      e.hp--;
    }
    const packed = delta(before, after);
    const expanded = Object.fromEntries(
      after.enemies.map(({ x, z, yaw, hp }, i) => [i, { set: { x, z, yaw, hp } }]),
    );
    assert.ok(encode(packed).length < encode(expanded).length * 0.82);
    const target = after.enemies[20];
    for (const [key, value] of Object.entries(target)) {
      if (key !== 'id') Object.assign(target, { [key]: typeof value === 'boolean' ? !value : value + 1 });
    }
    after.enemies.shift();
    after.enemies.reverse();
    after.enemies.push({ ...target, id: 888888 });
    const patch = decode(encode(delta(before, after))) as Patch;
    assert.deepEqual(applyDelta(before, patch), after);
    for (const rows of [
      [100, 1, 2],
      [-101, 1, 1],
      [0, 0],
      [0, 1],
      [0, 1, true],
      [0, 2 ** 21, 1],
    ]) {
      const malformed = { from: before.tick, fields: { sub: { enemies: { rows } } } };
      assert.throws(() => applyDelta(before, malformed), /Invalid enemy/);
    }
  } finally {
    game.dispose();
  }
});
