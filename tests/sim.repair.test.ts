import assert from 'node:assert/strict';
import test from 'node:test';
import { initPhysics, Mission, repairCost } from '../packages/sim';
import type { Arena } from '../packages/sim/arena';
import { repairQueue } from '../packages/sim/build';
import { commands, config, construct, driver } from './sim.fixture';

await initPhysics();

function defended() {
  const game = new Mission(config());
  const pilot = driver(0, 'build');
  game.join(pilot.id, 'Builder', pilot.deck);
  const { world: w } = (game as unknown as { a: Arena }).a;
  const send = commands(game);
  const player = w.players[0];
  player.mana = 100_000;
  construct(w, pilot, 0, send);
  assert.ok(w.towers.length >= 4);
  return { game, w, player, repair: () => send(pilot.id, { type: 'repairAll' }) };
}

void test('one command repairs every damaged defense for the sum of the single prices', () => {
  const { game, w, player, repair } = defended();
  try {
    assert.match(repair()!, /full health/);
    w.towers.forEach((t, i) => (t.hp = Math.ceil(t.maxHp * (0.2 + 0.1 * (i % 4)))));
    const price = w.towers.reduce((sum, t) => sum + repairCost(t, player), 0);
    const before = player.mana;
    assert.equal(repair(), null);
    assert.equal(before - player.mana, price);
    assert.ok(w.towers.every((t) => t.hp === t.maxHp));
  } finally {
    game.dispose();
  }
});

void test('limited mana goes to the worst damage first and never goes negative', () => {
  const { game, w, player, repair } = defended();
  try {
    w.towers.forEach((t, i) => (t.hp = i === 2 ? 1 : Math.ceil(t.maxHp * 0.6)));
    const worst = w.towers[2];
    assert.equal(repairQueue(w, player)[0], worst);
    player.mana = repairCost(worst, player);
    assert.equal(repair(), null);
    assert.equal(worst.hp, worst.maxHp);
    assert.equal(player.mana, 0);
    assert.equal(w.towers.filter((t) => t.hp < t.maxHp).length, w.towers.length - 1);
    assert.match(repair()!, /mana/);
    assert.equal(player.mana, 0);
  } finally {
    game.dispose();
  }
});

void test('during a wave only defenses within reach are repaired', () => {
  const { game, w, player, repair } = defended();
  try {
    const [near, far] = w.towers;
    w.phase = 'combat';
    Object.assign(player, { x: near.x, y: near.y, z: near.z });
    Object.assign(far, { x: near.x + 30 });
    near.hp = far.hp = 1;
    assert.equal(repair(), null);
    assert.equal(near.hp, near.maxHp);
    assert.equal(far.hp, 1);
    assert.match(repair()!, /within 10 m/);
  } finally {
    game.dispose();
  }
});
