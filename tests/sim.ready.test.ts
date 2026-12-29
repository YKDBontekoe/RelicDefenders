import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics, HZ, Mission } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { readySecondsSchema } from '../packages/sim/types';
import { finish, resolveWave } from '../packages/sim/waves';
import { rollLoot } from '../packages/sim/rewards';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

function party(size: number, mode = 0) {
  const game = new Mission(config({ mode }), undefined, 2);
  for (let i = 0; i < size; i++) game.join('p' + i, 'Player ' + i, [basicHero()]);
  const arena = (game as unknown as { a: Arena }).a;
  const w = arena.world;
  const send = commands(game);
  const vote = (i: number, choice = true) =>
    send('p' + i, {
      type: 'ready',
      wave: w.wave,
      choice,
      phase: w.phase === 'postmatch' ? 'postmatch' : 'prep',
    });
  const steps = (n: number) => {
    for (let i = 0; i < n; i++) game.step();
  };
  const clear = (final = false) => {
    w.phase = 'combat';
    if (final) w.wave = w.waves;
    arena.queue.length = 0;
    w.toSpawn = 0;
    resolveWave(arena);
  };
  return { game, w, vote, arena, send, steps, clear };
}

void test('the configurable preparation and victory clock has a bounded, whole-second duration', () => {
  assert.equal(readySecondsSchema.parse(undefined), 45);
  for (const n of [1, 300]) assert.equal(readySecondsSchema.parse(n), n);
  for (const n of [-1, 0, 0.5, 2.5, 301, Infinity, NaN])
    assert.equal(readySecondsSchema.safeParse(n).success, false);
});

void test('a Raid cannot start after a disconnect puts the party below its minimum', () => {
  const { game, w, vote, steps } = party(4, 4);
  try {
    assert.equal(vote(0), null);
    game.step();
    assert.equal(w.remaining, 2 * HZ - 1);
    game.disconnect('p3');
    assert.equal(w.remaining, -1);
    assert.match(vote(1)!, /four defenders/);
    steps(3 * HZ);
    assert.equal(w.phase, 'prep');
    game.reconnect('p3');
    assert.equal(w.remaining, 2 * HZ);
    for (const i of [1, 2, 3]) assert.equal(vote(i), null);
    game.step();
    assert.equal(w.phase, 'combat');
  } finally {
    game.dispose();
  }
});

void test('unlimited preparation starts and resets the countdown on demand, even after a wave', () => {
  const { game, w, vote, steps, clear } = party(3);
  try {
    clear();
    assert.equal(w.phase, 'prep');
    assert.equal(w.wave, 2);
    assert.equal(w.remaining, -1);
    steps(46 * HZ);
    assert.equal(w.phase, 'prep');
    assert.equal(vote(0), null);
    assert.equal(w.remaining, 2 * HZ);
    steps(4);
    assert.equal(vote(1), null);
    steps(8);
    assert.equal(w.remaining, 2 * HZ - 12);
    assert.equal(w.phase, 'prep', 'a majority cannot start a wave early');
    assert.equal(vote(0, false), null);
    assert.equal(vote(1, false), null);
    assert.equal(w.remaining, -1);
    steps(70);
    assert.equal(w.phase, 'prep');
    assert.equal(vote(2), null);
    steps(2 * HZ - 1);
    assert.equal(w.remaining, 1);
    assert.equal(w.phase, 'prep');
    game.step();
    assert.equal(w.phase, 'combat');
    assert.ok(w.players.every((p) => !p.ready));
    assert.match(vote(0)!, /expired/);
  } finally {
    game.dispose();
  }
});

void test('disconnect clears votes, reconnect stays unready, remaining unanimous players advance next tick', () => {
  const { game, w, vote } = party(2);
  try {
    assert.equal(vote(0), null);
    game.step();
    game.disconnect('p0');
    assert.equal(w.remaining, -1);
    game.reconnect('p0');
    assert.equal(w.players[0].ready, false);
    assert.equal(vote(1), null);
    game.step();
    assert.equal(w.phase, 'prep');
    game.disconnect('p0');
    game.step();
    assert.equal(w.phase, 'combat');
    assert.ok(w.players.every((p) => !p.ready));
  } finally {
    game.dispose();
  }
});

void test('the last kill secures rewards once, cancels combat and leaves a playable victory interval', () => {
  const { game, w, arena, send, vote, steps, clear } = party(2);
  try {
    const member = arena.members.get('p0')!;
    const { x, y, z } = member.view;
    const loot = rollLoot(arena, member, 0);
    member.data.drops.push({ x, y, z, loot }, { x, y, z, loot: rollLoot(arena, member) });
    const lateShot = { fired: false };
    arena.after(1, () => {
      lateShot.fired = true;
    });
    clear(true);
    assert.equal(w.phase, 'postmatch');
    assert.equal(w.remaining, -1);
    assert.ok(w.players.every((p) => !p.ready));
    assert.equal(game.privateState('p0').drops.length, 2);
    assert.equal(game.privateState('p1').drops.length, 0);
    assert.throws(() => game.join('late', 'Late', [basicHero()]), /complete/);
    assert.deepEqual(
      game.drainRewards().map((r) => r.result),
      ['victory', 'victory'],
    );
    finish(arena, true);
    finish(arena, false);
    assert.match(send('p0', { type: 'ready', wave: w.wave, phase: 'prep', choice: true })!, /expired/);
    assert.match(send('p0', { type: 'ready', wave: w.wave, choice: true })!, /expired/);
    assert.ok(send('p0', { type: 'cast', slot: 0 }));
    assert.ok(send('p0', { type: 'place', x: 5, y: 0, z: 19, yaw: 0, slot: 0 }));
    const battle = arena.battleTime;
    const ammo = [...member.view.deck[0].ammo];
    assert.ok(game.input('p0', { seq: 1, x: 0, z: 1, yaw: 0, pitch: 0, fire: true }));
    game.step();
    assert.notEqual(member.view.z, z);
    assert.equal(lateShot.fired, false);
    assert.deepEqual(member.view.deck[0].ammo, ammo);
    assert.equal(w.projectiles.length, 0);
    assert.equal(w.enemies.length, 0);
    assert.equal(arena.battleTime, battle);
    assert.equal(send('p0', { type: 'claim', id: loot.id }), null);
    assert.ok(send('p0', { type: 'claim', id: loot.id }));
    const [pickup] = game.drainRewards();
    assert.deepEqual(pickup.loot, [loot]);
    assert.equal(pickup.result, 'pickup');
    const loadout = basicHero();
    loadout.weapons[0] = basicHero(1).weapons[0];
    game.updateDeck('p0', [loadout]);
    assert.equal(member.view.deck[0].weapons[0], loadout.weapons[0].id);
    steps(70);
    assert.equal(w.phase, 'postmatch');
    assert.equal(vote(1), null);
    game.step();
    assert.equal(w.remaining, 2 * HZ - 1);
    assert.equal(vote(1, false), null);
    assert.equal(w.remaining, -1);
    game.disconnect('p1');
    game.reconnect('p1');
    assert.equal(w.players[1].ready, false);
    assert.equal(vote(0), null);
    game.disconnect('p1');
    game.step();
    assert.equal(w.phase, 'victory');
    assert.equal(game.privateState('p0').drops.length, 0);
    assert.ok(w.players.every((p) => !p.ready));
    game.leave('p0');
    game.leave('p1');
    assert.deepEqual(game.drainRewards(), []);
  } finally {
    game.dispose();
  }
});

void test('solo advances immediately and postmatch timeouts need only one vote', () => {
  const solo = party(1);
  try {
    assert.equal(solo.vote(0), null);
    solo.game.step();
    assert.equal(solo.w.phase, 'combat');
    finish(solo.arena, true);
    assert.equal(solo.w.phase, 'postmatch');
    assert.equal(solo.vote(0), null);
    solo.game.step();
    assert.equal(solo.w.phase, 'victory');
    assert.equal(solo.game.drainRewards().length, 1);
  } finally {
    solo.game.dispose();
  }
  const { game, w, vote, steps, clear } = party(2);
  try {
    clear(true);
    assert.equal(vote(0), null);
    steps(2 * HZ - 1);
    assert.equal(w.phase, 'postmatch');
    game.step();
    assert.equal(w.phase, 'victory');
    assert.equal(game.drainRewards().length, 2);
  } finally {
    game.dispose();
  }
});
