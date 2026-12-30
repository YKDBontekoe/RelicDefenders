import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics, HZ, Mission } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { ModeId } from '../packages/content/ids';
import { spawn } from '../packages/sim/spawn';
import { pauseRequest } from '../apps/client/play/pauseRequest';
import { basicHero, commands, config } from './sim.fixture';

await initPhysics();

function battle(size = 1, mode = 0) {
  const game = new Mission(config({ mode }));
  for (let i = 0; i < size; i++) game.join('p' + i, 'Player ' + i, [basicHero()]);
  const arena = (game as unknown as { a: Arena }).a;
  const send = commands(game);
  for (let i = 0; i < size; i++)
    assert.equal(send('p' + i, { type: 'ready', phase: 'prep', wave: 1, choice: true }), null);
  const steps = (n: number) => {
    for (let i = 0; i < n; i++) game.step();
  };
  steps(HZ);
  assert.equal(arena.world.phase, 'combat');
  return { game, arena, w: arena.world, send, steps };
}

void test('a held solo wave changes nothing until it resumes, then continues from the same tick', () => {
  const { game, arena, w, send, steps } = battle();
  try {
    const foe = spawn(arena, 0, 0, -1, false);
    steps(5);
    assert.equal(send('p0', { type: 'pause', paused: true }), null);
    const held = game.snapshot();
    assert.equal(held.paused, true);
    steps(60 * HZ);
    assert.deepEqual(game.snapshot(), held);
    assert.equal(send('p0', { type: 'pause', paused: false }), null);
    assert.ok(!('paused' in game.snapshot()));
    steps(HZ);
    assert.equal(w.tick, held.tick + HZ);
    const before = held.enemies.find((e) => e.id === foe.view.id)!;
    assert.notDeepEqual([foe.view.x, foe.view.z], [before.x, before.z]);
  } finally {
    game.dispose();
  }
});

void test('input sent around a pause is acknowledged without moving the hero later', () => {
  const { game, w, send, steps } = battle();
  try {
    const input = (seq: number) => game.input('p0', { seq, x: 0, z: 1, yaw: 0, pitch: 0, fire: true });
    for (let seq = 1; seq <= 3; seq++) assert.ok(input(seq));
    const { x, z } = w.players[0];
    send('p0', { type: 'pause', paused: true });
    for (let seq = 4; seq <= 30; seq++) assert.ok(input(seq));
    assert.equal(w.players[0].ack, 30);
    send('p0', { type: 'pause', paused: false });
    steps(10);
    assert.deepEqual([w.players[0].x, w.players[0].z], [x, z]);
    assert.ok(game.input('p0', { seq: 31, x: 0, z: 1, yaw: 0, pitch: 0 }));
    steps(1);
    assert.notEqual(w.players[0].z, z);
  } finally {
    game.dispose();
  }
});

void test('parties, Daily runs and preparation cannot be held', () => {
  const party = battle(2);
  const daily = battle(1, ModeId.DailyChallenge);
  const waiting = new Mission(config());
  try {
    assert.match(party.send('p0', { type: 'pause', paused: true })!, /solo/);
    assert.match(daily.send('p0', { type: 'pause', paused: true })!, /solo/);
    waiting.join('p0', 'Player', [basicHero()]);
    assert.match(commands(waiting)('p0', { type: 'pause', paused: true })!, /solo/);
    for (const { w, steps } of [party, daily]) {
      const { tick } = w;
      steps(3);
      assert.equal(w.tick, tick + 3);
    }
  } finally {
    for (const { game } of [party, daily]) game.dispose();
    waiting.dispose();
  }
});

void test('a new arrival or any other command resumes the wave', () => {
  const { game, w, send, steps } = battle();
  try {
    send('p0', { type: 'pause', paused: true });
    send('p0', { type: 'ping', x: 0, z: 0 });
    assert.equal(w.paused, undefined);
    send('p0', { type: 'pause', paused: true });
    const { tick } = w;
    steps(5);
    assert.equal(w.tick, tick);
    game.join('friend', 'Friend', [basicHero(3)]);
    steps(5);
    assert.equal(w.paused, undefined);
    assert.equal(w.tick, tick + 5);
  } finally {
    game.dispose();
  }
});

void test('the browser asks only when the room differs from what the screen needs', () => {
  const { game, send } = battle();
  try {
    const live = game.snapshot();
    assert.equal(pauseRequest(undefined, true), undefined);
    assert.equal(pauseRequest(live, false), undefined);
    assert.equal(pauseRequest(live, true), true);
    send('p0', { type: 'pause', paused: true });
    const held = game.snapshot();
    assert.equal(pauseRequest(held, true), undefined);
    assert.equal(pauseRequest(held, false), false);
    assert.equal(pauseRequest({ ...live, phase: 'prep' }, true), undefined);
  } finally {
    game.dispose();
  }
});
